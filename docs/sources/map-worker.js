// SPDX-License-Identifier: GPL-2.0-only
// Runs in the DOS Worker. Only the game's original MAP/MIP resources supply pixels.
import { unzlibSync } from 'fflate';
const W=512, H=256, scales=[1/12,1/9,1/6,1/4,1/3,1/2,1];
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
function source(fs,name) {
    const path=fs.readdir('.').find(p=>p.toUpperCase()===name);
    if(!path) throw Error(name+' missing from '+fs.cwd());
    const file=fs.open(path,'r'), size=fs.stat(path).size;
    return {read(at,n){
        if(!Number.isSafeInteger(at)||!Number.isSafeInteger(n)||at<0||n<0||at+n>size||n>2097152)throw Error(name+' invalid extent');
        const bytes=new Uint8Array(n);
        if(fs.read(file,bytes,0,n,at)!==n)throw Error(name+' short read');
        return bytes;
    },size,close(){fs.close(file)}};
}
function directory(file,base) {
    const header=file.read(0,base?44:32);
    if(String.fromCharCode(...header.slice(0,8))!==(base?'E4MAP117':'E4MIP119'))throw Error('map file signature');
    const first=new DataView(header.buffer), start=first.getUint32(base?36:24,true), data=file.read(0,start);
    const dv=new DataView(data.buffer), u=p=>dv.getUint32(p,true);
    const maps=u(12), levels=base?0:u(16);
    if(u(8)!==(base?2:1)||maps<1||maps>1024||start+u(base?40:28)!==file.size)throw Error('map header');
    const loc=44+1052*maps, chest=loc+24*u(16), exits=chest+32*u(20);
    const table=base?exits+12*u(24):32+maps*levels*20, count=u(base?28:20);
    const icons=table+count*8;
    if((base ? icons+16*u(32) : icons)!==start || (!base && (levels<1||levels>8)))throw Error('map table length');
    const cache=new Map();
    function block(offset,length,n) {
        if(n>262144 || length<6 || length>524288)throw Error('invalid map block');
        const src=file.read(start+offset,length);
        const dst=unzlibSync(src,{out:new Uint8Array(n+1)});
        if(dst.length!==n)throw Error('map decompression length');
        return dst;
    }
    function tile(id) {
        if(id<0||id>=count)throw Error('tile outside map');
        let found=cache.get(id);
        if(!found){
            found=block(u(table+8*id),u(table+8*id+4),65536*(base?1:3));
            if(cache.size>=32)cache.delete(cache.keys().next().value);
            cache.set(id,found);
        }
        return found;
    }
    const expression=(offset,length)=>{
        if(length>256)throw Error('chest expression too long');
        return file.read(start+offset,length);
    };
    const sprites=new Map();
    function sprite(id){
        if(!sprites.has(id)){
            const s=icons+16*id,w=u(s),h=u(s+4);
            if(id>=u(32)||!w||!h||w>128||h>128)throw Error('invalid map marker');
            sprites.set(id,{w,h,rgba:block(u(s+8),u(s+12),w*h*4)});
        }
        return sprites.get(id);
    }
    return {u,maps,levels,loc,chest,exits,expression,sprite,tile};
}
// Stack operators used by the current MAP file. Unknown predicates omit only their marker.
export function condition(code,fallback,query) {
    if(!code.length)return fallback;
    const stack=[];
    for(let i=0;i<code.length;){
        const op=code[i++];let result;
        if(op<0x60)result=op;
        else if(op===0x60)return stack.length===1?!!stack[0]:null;
        else if(op===0x61||op===0x66){
            if(!stack.length)return null;
            const v=stack.pop();result=op===0x61?query(op,v):(v?0:65535);
        }else if([0x62,0x63,0x67,0x69].includes(op)){
            if(stack.length<2)return null;
            const b=stack.pop(),a=stack.pop();
            if(op===0x62)result=a===b?65535:0;
            if(op===0x63)result=a!==b?65535:0;
            if(op===0x67)result=a&&b?65535:0;
            if(op===0x69)result=a|b;
        }else if(op===0x7b && i+2<=code.length){
            const kind=code[i++],id=code[i++];if(kind!==0x69&&kind!==0x3f)return null;
            result=query(kind,id);
        }else if(i<code.length && op>=0x80 && op<0xe0){
            const id=((op&31)<<8)|code[i++];
            if(op<0xa0)result=query(0x80,id);
            else if(op>=0xc0)result=id;
            else return null;
        }else return null;
        if(!Number.isInteger(result)||result<0||stack.length>=32)return null;
        stack.push(result);
    }
    return null;
}
let atlas,mips,resources=[],active=false,visible=false,dirty=false,location,zoom=2,cx=0,cy=0,last=0;
const held=new Set(),consumed=new Set();
let failed=false;
function closeMap(){
    if(visible)postMessage({name:'izren-map-frame',pixels:null});
    visible=false;active=false;held.clear();
}
function fail(err){
    console.warn('IZREN R4 map unavailable',String(err));
    closeMap();failed=true;for(const f of resources)f.close();resources=[];
}
function open(fs,scene,kind,key,query) {
    if(failed)return 0;
    try {
        if(!atlas){
            resources.push(source(fs,'ED4_MAP.DAT'));resources.push(source(fs,'ED4_MIP.DAT'));
            atlas=directory(resources[0],true);mips=directory(resources[1],false);
            if(atlas.maps!==mips.maps)throw Error('map/MIP region count');
        }
        const {u,loc,chest}=atlas;
        location=null;
        for(let p=loc;p<chest;p+=24)if(u(p)===scene&&u(p+4)===kind&&u(p+8)===key){
            location={region:u(p+12),x:u(p+16),y:u(p+20)};break;
        }
        if(location && location.region>=atlas.maps)throw Error('invalid region');
        active=true;visible=false;zoom=2;held.clear();
        if(location){
            cx=location.x;cy=location.y;location.chests=[];
            for(let p=chest;p<atlas.exits;p+=32){
                if(u(p)!==location.region)continue;
                if(!condition(atlas.expression(u(p+24),u(p+28)),true,query))continue;
                const opened=condition(atlas.expression(u(p+12),u(p+16)),!!u(p+20),query);
                if(opened!==null)location.chests.push([u(p+4),u(p+8),opened?2:1]);
            }
        }
        console.info('IZREN R4 map open',scene,kind,key,location?.region??-1);
        return location?1:2;
    }catch(e){fail(e);return 0}
}
function draw(){
    const {region,x,y}=location, scale=scales[zoom], {u}=atlas;
    const map=44+1052*region, level=clamp(Math.round(Math.log2(1/scale)),0,mips.levels);
    const a=level?mips:atlas, g=level?32+20*(region*mips.levels+level-1):map;
    const width=a.u(g),height=a.u(g+4),first=a.u(g+8),cols=a.u(g+12);
    if(!width||!height||cols!==Math.ceil(width/256)||a.u(g+16)!==Math.ceil(height/256))throw Error('invalid map tile grid');
    const out=new Uint8ClampedArray(W*H*4),factor=2**level;
    let tid=-1,t;
    for(let j=0;j<H;j++) {
        const sy=Math.floor((cy+(j-H/2)/scale)/factor);
        for(let i=0;i<W;i++) {
            const p=(j*W+i)*4,sx=Math.floor((cx+(i-W/2)/scale)/factor);
            out[p+3]=255;
            if(sx<0||sy<0||sx>=width||sy>=height)continue;
            const id=first+(sy>>>8)*cols+(sx>>>8),k=(sy&255)*256+(sx&255);
            if(id!==tid){t=a.tile(id);tid=id;}
            if(level){out[p]=t[3*k];out[p+1]=t[3*k+1];out[p+2]=t[3*k+2];}
            else {const c=u(map+28+4*t[k]);out[p]=c>>>16&255;out[p+1]=c>>>8&255;out[p+2]=c&255;}
        }
    }
    const screen=(px,py)=>[Math.round(W/2+(px-cx)*scale),Math.round(H/2+(py-cy)*scale)];
    const blend=(i,j,r,g,b,alpha)=>{
        if(i<0||j<0||i>=W||j>=H)return;
        const p=(j*W+i)*4;
        out[p]+=alpha*(r-out[p]);out[p+1]+=alpha*(g-out[p+1]);out[p+2]+=alpha*(b-out[p+2]);
    };
    // Sprite zero is the marker drawn by the original compositor at the location-table anchor.
    function marker(x,y,id){
        const {w,h,rgba}=atlas.sprite(id),[px,py]=screen(x,y);
        for(let j=0;j<h;j++)for(let i=0;i<w;i++){
            const p=4*(j*w+i);
            blend(px+i-(w>>1),py+j-(h>>1),rgba[p],rgba[p+1],rgba[p+2],rgba[p+3]/255);
        }
    }
    // Original overlay order is chests, entrances, then player.
    for(const [mx,my,id] of location.chests)marker(mx,my,id);
    for(let p=atlas.exits,n=0;n<u(24);n++,p+=12){
        if(u(p)!==region)continue;
        const [sx,sy]=screen(u(p+4),u(p+8));
        for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)if(i*i+j*j<=10)blend(sx+i,sy+j,255,48,32,1);
    }
    marker(x,y,0);
    postMessage({name:'izren-map-frame',pixels:out,region,zoom},[out.buffer]);
}
function poll(op) {
    if(!active)return 0;
    if(op===3&&location){visible=true;dirty=true;last=performance.now();}
    if(visible){
        const now=performance.now(), dt=Math.min(40,now-last);
        const dx=Number(held.has(262))-Number(held.has(263)),dy=Number(held.has(264))-Number(held.has(265));
        if((dx||dy)&&dt>=16){
            const m=44+location.region*1052;
            cx=clamp(cx+dx*.18*dt/scales[zoom],0,atlas.u(m));
            cy=clamp(cy+dy*.18*dt/scales[zoom],0,atlas.u(m+4));dirty=true;last=now;
        } else if(!dx&&!dy)last=now;
        if(dirty){try{draw();dirty=false;}catch(e){fail(e);return 0}}
    }
    return +active;
}
function input(k,pressed) {
    if(!pressed){held.delete(k);return +consumed.delete(k);}
    if(consumed.has(k))return 1;
    if(!active)return 0;
    if(k===77||k===256){consumed.add(k);closeMap();return 1;}
    if(!visible||(![49,50,51,52,262,263,264,265].includes(k)))return 0;
    consumed.add(k);held.add(k);
    if(k===49)zoom=Math.min(6,zoom+1);
    if(k===50)zoom=Math.max(0,zoom-1);
    if(k===51)zoom=2;
    if(k===52){cx=location.x;cy=location.y;}
    dirty=true;return 1;
}
globalThis.IzrenMap={open,poll,input};

