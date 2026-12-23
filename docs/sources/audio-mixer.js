// SPDX-License-Identifier: GPL-2.0-only
const rate=22050;
function wave(file,read) {
    if(!file || file.size<44 || file.size>32*1024*1024)throw Error('missing or oversized WAV');
    const v=new DataView(read(file)), tag=p=>v.getUint32(p,false);
    if(tag(0)!==0x52494646 || v.getUint32(4,true)+8!==v.byteLength || tag(8)!==0x57415645)throw Error('invalid RIFF');
    let hz=0, offset=0,size=0;
    for(let p=12;p+8<=v.byteLength;) {
        const id=tag(p),n=v.getUint32(p+4,true),start=p+8;
        if(start+n>v.byteLength)throw Error('invalid WAV chunk');
        if(id===0x666d7420) {
            if(hz || n<16 || v.getUint16(start,true)!==1 || v.getUint16(start+2,true)!==2 ||
                v.getUint16(start+12,true)!==4 || v.getUint16(start+14,true)!==16)throw Error('expected stereo PCM16');
            hz=v.getUint32(start+4,true);
            if(hz<8000 || hz>96000 || v.getUint32(start+8,true)!==hz*4)throw Error('invalid WAV rate');
        }
        if(id===0x64617461){if(offset)throw Error('duplicate WAV data');offset=start;size=n;}
        p=start+n+(n%2);
    }
    if(!hz || !offset || !size || size%4)throw Error('missing WAV frames');
    return {pcm:new Int16Array(v.buffer,offset,size/2),hz};
}
export class AudioMixer {
    constructor(assets,read,emit) {
        this.assets=assets;this.read=read;this.emit=emit;
        this.serial=0;this.mode=0;this.track=0;this.wav=new Map();this.voices=[];this.samples=new Map();
    }
    note(event,extra={}) {
        this.emit({name:'izren-audio-state',event,mode:this.mode,track:this.track,...extra});
    }
    asset(key) {
        if(!this.wav.has(key)){
            let sample=null;
            try{sample=wave(this.assets()[key],this.read);}catch(e){this.note('unavailable',{reason:String(e),key});}
            this.wav.set(key,sample);
        }
        return this.wav.get(key);
    }
    select(mode,track) {
        if(this.started && this.mode===mode && this.track===track)return;
        this.started=true;this.mode=mode;this.track=track;this.music=null;this.replaced=false;this.serial++;
        this.note('selection');
        if(mode===1 && track && this.assets().oggs?.[track]) {
            this.replaced=true;
            this.emit({name:'izren-decode',serial:this.serial,track});
        } else if(mode===3) {
            const s=this.asset('boss'),pos=this.assets().loop;
            if(!s || !pos || pos.size!==8)return;
            const v=new DataView(this.read(pos)),from=v.getUint32(0,true),end=v.getUint32(4,true);
            if(from<end && end<=s.pcm.length/2)this.music={...s,index:0,from,end};
        } else if(mode===1 && track)this.note('missing-ogg');
    }
    decoded({serial,track,pcm,intro,error}) {
        if(serial!==this.serial || track!==this.track || this.mode!==1)return;
        if(error || !(pcm instanceof Int16Array) || !pcm.length || pcm.length%2) {
            this.replaced=false;
            this.note('decode-failed',{reason:String(error??'invalid PCM')});return;
        }
        this.music={pcm,hz:rate,index:0,from:0,end:pcm.length/2};
        this.replaced=true;
        this.music.once=track===2 || track===54;
        if(track===47 && intro instanceof Int16Array && intro.length>=2)
            this.music={pcm:intro,hz:rate,index:0,end:Math.min(intro.length>>1,Math.floor(rate*26.730)),from:0,next:this.music};
        this.note('decoded',{frames:pcm.length/2});
    }
    filter(path,buffer,offset,length,position) {
        
        if(!/(?:^|\/)ED4-[0-5][0-9]\.RAW$/i.test(path))return;
        const suppress=this.mode===2 || this.replaced || (this.mode===3 && this.music);
        if(this.rawReported!==this.serial || this.lastSuppress!==!!suppress){
            this.rawReported=this.serial;this.lastSuppress=!!suppress;
            this.note('raw-read',{suppressed:!!suppress});
        }
        if(!suppress)return;
        const skip=Math.max(0,8-position);
        if(skip<length)buffer.fill(0,offset+skip,offset+length);
    }
    magic(id,volume) {
        if(!Number.isInteger(id) || id<=0 || id>117 || ![20,100].includes(volume))return 0;
        const bank=this.assets().bank;
        if(!bank || bank.size<16 || bank.size>16*1024*1024 || this.invalidBank)return 0;
        try {
            if(!this.directory) {
                const h=new DataView(this.read(bank.slice(0,16)));
                const count=h.getUint32(8,true), base=16+12*count;
                if(h.getUint32(0)!==0x45345346 || h.getUint32(4)!==0x58313333 ||
                    h.getUint32(12,true)!==rate || count<1 || count>118 || base>bank.size)throw Error('invalid E4SFX133 header');
                const v=new DataView(this.read(bank.slice(16,base))), directory=new Map();
                let offset=0;
                for(let i=0;i<count;i++){
                    const key=v.getUint32(12*i,true), relative=v.getUint32(12*i+4,true), frames=v.getUint32(12*i+8,true);
                    if(key>117 || directory.has(key) || relative!==offset || !frames || frames>0xa17fc ||
                        base+offset+frames*4>bank.size)throw Error('invalid E4SFX133 extent');
                    directory.set(key,{start:base+offset,frames});offset+=frames*4;
                }
                if(base+offset!==bank.size)throw Error('invalid bank length');
                this.directory=directory;
            }
            const item=this.directory.get(id);
            if(!item)return 0;
            let pcm=this.samples.get(id);
            if(!pcm) {
                pcm=new Int16Array(this.read(bank.slice(item.start,item.start+item.frames*4)));
                if(pcm.length!==item.frames*2)throw Error('incomplete PCM');
                if(this.samples.size===4)this.samples.delete(this.samples.keys().next().value);
                this.samples.set(id,pcm);
            }
            if(this.voices.length===4){
                this.tail=this.voices.shift();
                this.tail.remaining=110;
            }
            this.voices.push({pcm,index:0,gain:volume/100});
            this.note('magic',{id,frames:item.frames});
            return 1;
        } catch(e){this.invalidBank=true;this.note('unavailable',{key:'bank',reason:String(e)});return 0;}
    }
    reset() {
        this.select(0,0);this.effect=null;this.voices.length=0;this.tail=null;
    }
    endBoss() {this.effect=null;}
    attack() {
        const s=this.asset('attack');
        if(s){this.effect={...s,index:0,end:s.pcm.length/2};this.note('attack');}
    }
    mix(heap,start,n) {
        if(!this.music && !this.effect && !this.voices.length && !this.tail && !this.resident?.current)return 0;
        let peak=0;
        for(let i=0;i<n;i++){
            const mono=this.resident?.next()??0;
            let left=mono,right=mono;
            if(this.tail){
                const v=this.tail;
                const gain=v.gain*Math.min(v.remaining,v.index/2,(v.pcm.length-v.index)/2)/110;
                left+=v.pcm[v.index++]*gain;right+=v.pcm[v.index++]*gain;
                if(--v.remaining===0 || v.index===v.pcm.length)this.tail=null;
            }
            for(let layer=0;layer<2;layer++){
                const voice=layer?this.effect:this.music;
                if(!voice)continue;
                const a=Math.floor(voice.index),frac=voice.index-a;
                const b=a+1<voice.end?a+1:layer?a:voice.from;
                left+=voice.pcm[a*2]+frac*(voice.pcm[b*2]-voice.pcm[a*2]);
                right+=voice.pcm[a*2+1]+frac*(voice.pcm[b*2+1]-voice.pcm[a*2+1]);
                voice.index+=voice.hz/rate;
                if(voice.index>=voice.end) {
                    if(layer)this.effect=null;
                    else if(voice.next)this.music=voice.next;
                    else if(voice.once)this.music=null;
                    else voice.index=voice.from+(voice.index-voice.end)%(voice.end-voice.from);
                }
            }
            for(let j=this.voices.length-1;j>=0;j--){
                const voice=this.voices[j];
                const gain=voice.gain*Math.min(110,voice.index/2,(voice.pcm.length-voice.index)/2)/110;
                left+=voice.pcm[voice.index++]*gain;right+=voice.pcm[voice.index++]*gain;
                if(voice.index===voice.pcm.length)this.voices.splice(j,1);
            }
            heap[start++]=Math.max(-32768,Math.min(32767,left));
            heap[start++]=Math.max(-32768,Math.min(32767,right));
            peak=Math.max(peak,Math.abs(left),Math.abs(right));
        }
        if(peak && this.reported!==this.serial){this.reported=this.serial;this.note('mixed',{peak:Math.round(peak)});}
        return 1;
    }
}

