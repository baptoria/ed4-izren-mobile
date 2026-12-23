// SPDX-License-Identifier: GPL-2.0-only
import '../izren-r4/map-worker.js';
import {unzlibSync} from 'fflate';

const W=512, H=256, RGB=W*H*3;
function bytes(file,offset,length) {
    if(!file || !Number.isSafeInteger(offset) || offset<0 || length<1 || length>2*RGB || offset+length>file.size)
        throw Error('invalid graphics extent');
    return new Uint8Array(new FileReaderSync().readAsArrayBuffer(file.slice(offset,offset+length)));
}
function fields(data){return new DataView(data.buffer,data.byteOffset,data.byteLength);}
function signature(data){return String.fromCharCode(...data.subarray(0,8));}
function send(layer,pixels,frame,clip=0){
    postMessage({name:'izren-graphics',layer,pixels,frame,clip},pixels?[pixels.buffer]:[]);
}
let frames=0;
const cache=new Map();
function rgbFrame(id){
    if(id>=frames)throw Error('RGB frame index');
    if(!cache.has(id)){
        if(cache.size>=3)cache.delete(cache.keys().next().value);
        cache.set(id,bytes(globalThis.izrenAssets.rgb,24+id*RGB,RGB));
    }
    return cache.get(id);
}
let previous;
globalThis.IzrenRGB={
    ready(){
        if(frames)return true;
        try{
            const blob=globalThis.izrenAssets.rgb,b=bytes(blob,0,24),h=fields(b),u=i=>h.getUint32(i,true);
            if(signature(b)!=='E4RGB081'||u(8)!==W||u(12)!==H||u(20)!==3||!u(16)||24+u(16)*RGB!==blob.size)return false;
            frames=u(16);return true;
        }catch{return false;}
    },
    clear(){if(previous)send('rgb',null,0);previous=null;},
    present(heap,base,frame,second,aperture,red){
        try{
            const a=rgbFrame(frame),b=rgbFrame(second<frames?second:0),zero=aperture<128?rgbFrame(0):null;
            const next=new Uint32Array(W*H);
            const gain=Math.min(238,red);
            for(let y=0;y<H;y++){
                const src=aperture>128?a:(y>=128-aperture&&y<128+aperture?b:zero);
                for(let j=0;j<W/8;j++){
                    const v=base+(y*80+j)*4;
                    const mask=heap[v+2]&heap[v+3]&~(heap[v]^heap[v+1]);
                    for(let k=0;k<8;k++){
                        if(!(mask&(128>>k)))continue;
                        const i=y*W+j*8+k, at=i*3;
                        const channel=n=>Math.floor((src[at+n]*gain+119)/238);
                        next[i]=0xff000000|(channel(2)<<16)|(channel(1)<<8)|channel(0);
                    }
                }
            }
            if(!previous||next.some((v,i)=>v!==previous[i])){
                previous=next;
                send('rgb',new Uint8ClampedArray(next.buffer.slice(0)),frame);
            }
            return true;
        }catch(e){this.clear();console.warn('IZREN R5 RGB',String(e));return false;}
    }
};

let directory;
function cutDirectory(){
    const blob=globalThis.izrenAssets.cut, head=bytes(blob,0,16), h=fields(head);
    const rows=h.getUint32(8,true),count=h.getUint32(12,true);
    if(signature(head)!=='E4CUT152'||rows>128||count!==17)throw Error('CUT header');
    const size=16+56*rows+16*count, data=bytes(blob,0,size), table=fields(data);
    const records=[],clips=[null];
    for(let i=0;i<rows;i++){
        const p=16+56*i,u=n=>table.getUint16(p+n,true);
        const action=u(6)&255,clip=u(4);
        if(clip<1||clip>count||action<1||action>7)throw Error('CUT event record');
        records.push({scene:u(0),ip:u(2),clip,action,pauseFrame:(u(6)>>8)+1,pattern:data.subarray(p+8,p+56)});
    }
    for(let i=1;i<=count;i++){
        const p=16+56*rows+16*(i-1),u=n=>table.getUint32(p+n,true);
        if(u(0)!==i||!u(4)||u(4)>512||u(8)<size||!u(12)||u(8)+u(12)>blob.size)throw Error('CUT clip extent');
        clips.push({frames:u(4),offset:u(8),end:u(8)+u(12),pause:records.find(r=>r.clip===i&&r.action===7)?.pauseFrame});
    }
    return {records,clips,blob};
}
let active=null,pending=0,deferred=0,release=false;
function readFrame(s){
    const declared=fields(bytes(directory.blob,s.cursor,4)).getUint32(0,true);
    if(s.cursor+4+declared>s.clip.end)throw Error('CUT frame crosses clip boundary');
    const compressed=bytes(directory.blob,s.cursor+4,declared);
    // An extra byte distinguishes overlong decompression from an exact frame.
    const rgb=unzlibSync(compressed,{out:new Uint8Array(RGB+1)});
    if(rgb.length!==RGB)throw Error('CUT decompressed size');
    s.cursor+=4+declared;s.index++;
    if(s.index===s.clip.frames-1 && s.cursor!==s.clip.end)throw Error('CUT trailing data');
    const rgba=new Uint8ClampedArray(W*H*4);
    for(let j=0,i=0;i<RGB;i+=3,j+=4){
        rgba[j]=rgb[i];rgba[j+1]=rgb[i+1];rgba[j+2]=rgb[i+2];rgba[j+3]=255;
    }
    send('cut',rgba,s.index,s.id);
}
function start(id,time){
    const clip=directory.clips[id];
    active={id,clip,cursor:clip.offset,index:-1,due:time+71,begin:time,fade:-1,auto:id===16,released:false};
    readFrame(active);return 1;
}
function fade(s,t){s.fade=t;return 4;}
globalThis.IzrenCut={
    ready(){try{directory??=cutDirectory();return true;}catch{return false;}},
    reset(){if(active)send('cut',null,0);active=null;pending=deferred=0;release=false;},
    beginDeferred(){
        try{if(!deferred)return 0;const id=deferred;deferred=0;return start(id,performance.now());}
        catch(e){console.warn('IZREN R5 deferred CG',String(e));this.reset();return 0;}
    },
    command(text,scene,ip,state,context){
        const t=performance.now();
        try{
            if(!text){
                if(release&&active){active.released=true;active.due=t+71;release=false;return state;}
                if(pending){const id=pending;pending=0;if(id>256){deferred=id-256;return 5;}return start(id,t);}
                if(active&&state===3)return fade(active,t);
                return state;
            }
            for(const r of directory.records){
                const n=r.scene===scene && r.ip===ip?20:48;
                if(!r.pattern.subarray(0,n).every((v,i)=>context[i]===v))continue;
                switch(r.action){
                    case 1: state=start(r.clip,t);break;
                    case 2: case 6:
                        if(active?.id===r.clip){active.auto=r.action===6;state=active.done?(active.auto?fade(active,t):3):2;}break;
                    case 3: pending=r.clip;break;
                    case 4: pending=256+r.clip;break;
                    case 5: if(deferred===r.clip){deferred=0;state=start(r.clip,t);}break;
                    case 7: if(active?.id===r.clip)release=true;break;
                }
            }
            return state;
        }catch(e){console.warn('IZREN R5 CUT command',String(e));this.reset();return 0;}
    },
    tick(state){
        const s=active;if(!s)return 0;
        try{
            const t=performance.now();
            if(s.fade>=0 && t-s.fade>=320){this.reset();return 0;}
            if(s.index+1<s.clip.frames && t>=s.due && (s.released||s.index+1!==s.clip.pause)){
                readFrame(s);s.due=t+71;
            }
            s.done=s.index===s.clip.frames-1 && t-s.begin>=284;
            if(s.done&&s.auto&&s.fade<0)state=fade(s,t);
            else if(s.done&&state===2)state=3;
            const light=Math.min(1,(t-s.begin)/284),alpha=s.fade<0?1:Math.max(0,1-(t-s.fade)/320);
            const key=Math.round(255*light)+','+Math.round(255*alpha);
            if(s.style!==key){s.style=key;postMessage({name:'izren-cut-fade',light,alpha});}
            return state;
        }catch(e){console.warn('IZREN R5 CUT frame',String(e));this.reset();return 0;}
    }
};

