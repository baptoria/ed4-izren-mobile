// SPDX-License-Identifier: GPL-2.0-only
import {unzlibSync} from 'fflate';

const W=512,H=256,frameBytes=W*H*4;
function directory(file,read,type){
    const ord=type==='ord',header=ord?40:24;
    if(!file || file.size<header || file.size>(ord?32:128)*1024*1024)throw Error('invalid '+type+' resource size');
    const get=(pos,len)=>new Uint8Array(read(file.slice(pos,pos+len)));
    const words=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
    const head=get(0,header),h=words(head),u=i=>h.getUint32(i,true);
    if(String.fromCharCode(...head.subarray(0,8))!==(ord?'E4ORD115':'E4FX087\0') ||
       u(8)!==W || u(12)!==H)throw Error('invalid '+type+' header');
    const rows=u(16),stride=u(20),parts=ord?u(24):0;
    if(!rows || rows>(ord?8192:64) || stride!==(ord?48:24) ||
       (ord && (!parts || parts>2048 || u(28)!==32)))throw Error('invalid directory');
    const length=rows*stride+parts*32,base=header+length;
    if(base>file.size)throw Error('directory exceeds file');
    const table=words(get(header,length)),record=(p,n)=>Array.from({length:n},(_,i)=>table.getUint32(p+4*i,true));
    const chunks=[],matches=new Map(),cache=new Map();
    function chunk(id,x,y,right,bottom,offset,compressed,size) {
        if(!compressed || base+offset+compressed>file.size || compressed>32*1024*1024)throw Error('invalid payload');
        chunks[id]={x,y,right,bottom,offset,compressed,size};
    }
    if(ord){
        for(let i=0;i<parts;i++) {
            const [x,y,r,b,o,c,n]=record(rows*stride+32*i,8);
            if(x>r || y>b || r>W || b>H || n!==(r-x)*(b-y)*4)throw Error('invalid crop');
            chunk(i,x,y,r,b,o,c,n);
        }
        for(let i=0;i<rows;i++) {
            const [spell,action,offset,kind,variant,layer,piece,opcode]=record(i*stride,12);
            if(piece>=parts)throw Error('invalid crop index');
            const key=[spell,action,kind,variant,layer,...kind?[]:[offset,opcode]].join('/');
            if(!matches.has(key))matches.set(key,piece);
        }
    }else{
        for(let i=0;i<rows;i++){
            const [id,,,frames,o,c]=record(i*stride,6);
            if(id!==i+1 || !frames || frames>256)throw Error('invalid effect');
            chunk(id,0,0,W,H,o,c,frames*frameBytes);
        }
    }
    return {rows,parts,matches,load(id){
        if(cache.has(id))return cache.get(id);
        const item=chunks[id];
        // Only the two mode-2 effects are decoded; retain at most two effect sequences.
        if(!item || (!ord && (![6,28].includes(id) || item.size>32*1024*1024)))return null;
        if(cache.size>=(ord?6:2))cache.delete(cache.keys().next().value);
        const pixels=unzlibSync(get(base+item.offset,item.compressed),{out:new Uint8Array(item.size+1)});
        if(pixels.length!==item.size)throw Error('incomplete '+type+' image');
        const result={...item,pixels};cache.set(id,result);return result;
    }};
}
export {directory};

export class BattleLayers {
    constructor(assets,read,emit){this.assets=assets;this.read=read;this.emit=emit;this.pages=[[],[]];}
    reset(){
        this.clear();this.pages=[[],[]];
        for(const type of ['fx','ord']){
            try{this[type]=directory(this.assets()[type],this.read,type);}
            catch{this[type]=null;}
        }
        try{return this.fx?.load(6)?1:0;}catch{this.fx=null;return 0;}
    }
    beginPage(index){this.pages[index]=[];}
    select(page,spell,action,offset,variant,layer,opcode){
        const id=this.ord?.matches.get([spell,action,0,variant,layer,offset,opcode].join('/'));
        if(id!==undefined)this.pages[page].push(id);
    }
    clear(){if(this.visible)this.emit(null);this.visible=false;this.key='';}
    present(mode,page,red,id1,f1,b1,id2,f2,b2,bg){
        const pieces=mode===1 && bg?this.pages[page]:[];
        const effects=[[id1,f1,b1],[id2,f2,b2]].filter(([id,,flags])=>
            (id===6 || id===28) && (mode===2?!(flags&1):bg && (flags&1)));
        if(!pieces.length && !effects.length){this.clear();return;}
        const key=[mode,page,red,...pieces,'fx',...effects.flat()].join('/');
        if(key===this.key)return;
        try {
            const image=new Uint8ClampedArray(frameBytes),light=Math.min(red,238);
            let visible=false;
            function blend(pos,src,at){
                const a=src[at+3];if(!a)return;
                const old=image[pos+3]*(255-a)/255,total=a+old;
                for(let i=0;i<3;i++){
                    const channel=Math.floor((src[at+i]*light+119)/238);
                    image[pos+i]=(channel*a+image[pos+i]*old)/total;
                }
                image[pos+3]=total;visible=true;
            }
            for(const id of pieces){
                const crop=this.ord.load(id);
                let at=0;
                for(let y=crop.y;y<crop.bottom;y++)for(let x=crop.x;x<crop.right;x++,at+=4)
                    blend((y*W+x)*4,crop.pixels,at);
            }
            for(const [id,frame,flags] of effects){
                const effect=this.fx?.load(id);
                if(!effect || (frame+1)*frameBytes>effect.size)continue;
                const offset=(flags<<16>>24)*16;
                for(let y=mode===2?160:0;y<H;y++)for(let x=0;x<W;x++){
                    const sx=((flags&2)?511-x:x)-offset;
                    if(sx>=0 && sx<W)blend((y*W+x)*4,effect.pixels,frame*frameBytes+(y*W+sx)*4);
                }
            }
            if(visible){this.visible=true;this.emit(image,{mode,page,pieces,effects});}else this.clear();
            this.key=key;
        }catch(e){this.clear();this.key=key;console.warn('IZREN battle frame unavailable',String(e));}
    }
}

