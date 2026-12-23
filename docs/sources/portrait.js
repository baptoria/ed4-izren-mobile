// SPDX-License-Identifier: GPL-2.0-only
import {unzlibSync} from 'fflate';

export class Portrait {
    constructor(file,read,emit){this.file=file;this.read=read;this.emit=emit;this.cache=new Map();}
    show(id){
        if(!id){this.emit(null,0,0,0);return;}
        try{
            if(!this.cache.has(id)){
                const file=this.file();
                if(!file || file.size>16*1024*1024)throw Error('missing POR');
                const get=(offset,n)=>new Uint8Array(this.read(file.slice(offset,offset+n)));
                const header=get(0,12),h=new DataView(header.buffer,header.byteOffset,12);
                const count=h.getUint32(8,true);
                if(String.fromCharCode(...header.subarray(0,8))!=='E4POR104' || (count!==120 && count!==121) || id>count)
                    throw Error('invalid POR header');
                const row=get(12+(id-1)*16,16),v=new DataView(row.buffer,row.byteOffset,16);
                const width=v.getUint32(0,true),height=v.getUint32(4,true);
                const start=12+16*count+v.getUint32(8,true),size=v.getUint32(12,true);
                if(!width || width>1024 || !height || height>1024 || !size || start+size>file.size)throw Error('invalid POR record');
                const n=width*height*4, pixels=unzlibSync(get(start,size),{out:new Uint8Array(n+1)});
                if(pixels.length!==n)throw Error('invalid POR image');
                if(this.cache.size>=2)this.cache.delete(this.cache.keys().next().value);
                this.cache.set(id,{pixels,width,height});
            }
            const {pixels,width,height}=this.cache.get(id);
            this.emit(new Uint8ClampedArray(pixels),id,width,height);
        }catch(e){this.emit(null,0,0,0);console.warn('IZREN portrait unavailable',String(e));}
    }
}

