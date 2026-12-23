// SPDX-License-Identifier: GPL-2.0-only
// Current resident's AX=8 lookup consists of contiguous runs with gaps in the
// on-disk EFFECT numbering. Only a complete guest read makes a slot eligible.
function fileNumber(bx){
    if(bx<0 || bx>147)return -1;
    if(bx<=42)return bx;
    if(bx<=47)return bx+58;
    if(bx<=52)return bx+59;
    if(bx===53)return 118;
    return bx+(bx<=123?69:70);
}
export class ResidentEffects {
    constructor(onPlay){this.onPlay=onPlay;this.pending=new Map();this.bank=new Map();this.current=null;}
    read(id,pos,bytes){
        if(!Number.isInteger(id) || id<0 || id>255 || !bytes.length)return;
        if(!pos){
            this.pending.delete(id);
            if(bytes.length<4 || bytes[0]!==0x40 || bytes[1]!==0x1f)return;
            const size=4+bytes[2]+bytes[3]*256;
            if(size<=4 || bytes.length>size)return;
            this.pending.set(id,{data:new Uint8Array(size),used:0});
        }
        const s=this.pending.get(id);
        if(!s)return;
        if(pos!==s.used || pos+bytes.length>s.data.length){this.pending.delete(id);return;}
        s.data.set(bytes,pos);s.used+=bytes.length;
        if(s.used!==s.data.length)return;
        const n=s.used-4,pcm=new Int16Array(n+1);
        for(let i=0;i<n;i++)pcm[i]=(s.data[i+4]-128)*32*Math.min(4,i,n-1-i);
        this.bank.set(id,pcm);this.pending.delete(id);
    }
    play(bx){
        const id=fileNumber(bx),pcm=this.bank.get(id);
        if(!pcm)return 0;
        this.current={id,pcm,phase:0};this.onPlay?.(id);return 1;
    }
    playing41(){return this.current?.id===41;}
    next(){
        const voice=this.current;if(!voice)return 0;
        const i=Math.floor(voice.phase/22050),part=(voice.phase%22050)/22050;
        const a=voice.pcm[i],value=a+((voice.pcm[i+1]??0)-a)*part;
        voice.phase+=8278;
        if(voice.phase>=voice.pcm.length*22050)this.current=null;
        return value;
    }
}

