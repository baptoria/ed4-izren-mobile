// SPDX-License-Identifier: GPL-2.0-only
import {Unzlib} from 'fflate';
const frameBytes=512*256*4;
// FX record 5 is a sequence of RGBA scene foregrounds in one deflate stream.
// Keep a small decoded window; the game selects a one-based frame per VGA page.
export class SceneFrames {
    constructor(file,read) {
        this.file=file;this.read=read;this.cache=new Map();
        const view=(offset,length)=>new DataView(read(file.slice(offset,offset+length)));
        const h=view(0,24);
        const n=h.getUint32(16,true);
        if(h.getUint32(0)!==0x45344658 || h.getUint32(4)!==0x30383700 || h.getUint32(8,true)!==512 ||
            h.getUint32(12,true)!==256 || h.getUint32(20,true)!==24 || n<5 || n>64)throw Error('FX directory');
        const row=view(24+4*24,24);
        this.count=row.getUint32(12,true);
        this.start=24+n*24+row.getUint32(16,true);this.length=row.getUint32(20,true);
        if(row.getUint32(0,true)!==5 || !this.count || this.count>256 || !this.length ||
            this.length>32*1024*1024 || this.start+this.length>file.size)throw Error('FX scene extent');
    }
    frame(number) {
        if(number<1 || number>this.count || this.failed)return null;
        if(this.cache.has(number)){
            const pixels=this.cache.get(number);
            this.cache.delete(number);this.cache.set(number,pixels);
            return pixels;
        }
        try{
            if(!this.stream || number<=this.decoded){
                this.input=null;this.offset=0;this.decoded=0;this.used=0;this.partial=new Uint8Array(frameBytes);
                this.stream=new Unzlib(bytes=>{
                    let i=0;
                    while(i<bytes.length){
                        if(this.decoded>=this.count)throw Error('FX decoded size');
                        const size=Math.min(frameBytes-this.used,bytes.length-i);
                        this.partial.set(bytes.subarray(i,i+size),this.used);i+=size;this.used+=size;
                        if(this.used===frameBytes){
                            this.decoded++;
                            if(this.decoded>=this.wanted-2){
                                this.cache.delete(this.decoded);
                                this.cache.set(this.decoded,this.partial);
                                if(this.cache.size>3)this.cache.delete(this.cache.keys().next().value);
                                this.partial=new Uint8Array(frameBytes);
                            }
                            this.used=0;
                        }
                    }
                });
            }
            this.wanted=number;
            while(this.decoded<number && this.offset<this.length){
                const n=Math.min(1024,this.length-this.offset);
                // Amortize synchronous Blob reads, keeping inflater output bursts small.
                if(!this.input || this.offset>=this.inputStart+this.input.length){
                    this.inputStart=this.offset;
                    const length=Math.min(65536,this.length-this.offset);
                    this.input=new Uint8Array(this.read(this.file.slice(this.start+this.offset,this.start+this.offset+length)));
                    if(this.input.length!==length)throw Error('FX short read');
                }
                const local=this.offset-this.inputStart;
                const bytes=this.input.subarray(local,local+n);
                if(bytes.length!==n)throw Error('FX short read');
                this.offset+=n;this.stream.push(bytes,this.offset===this.length);
            }
            if(!this.cache.has(number) || (this.offset===this.length && (this.decoded!==this.count || this.used)))throw Error('FX incomplete');
            return this.cache.get(number);
        }catch(error){this.failed=true;this.stream=null;this.cache.clear();console.warn('Izren FX scene unavailable',String(error));return null;}
    }
}
