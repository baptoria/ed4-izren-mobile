// SPDX-License-Identifier: GPL-2.0-only
import {BattleLayers as Previous} from '../izren-r82/battle-worker.js';

export class BattleLayers extends Previous {
    reset(){
        this.mask=new Uint8Array(6144);
        this.mask.fill(0);
        return super.reset();
    }
    has28(){
        try{return this.fx?.load(28)?.size===32*512*256*4?1:0;}
        catch{return 0;}
    }
    // Capture the first effect's page mask at presentation, as the PC does.
    captureMask(bytes){
        for(let i=0;i<bytes.length;i++)if(bytes[i]!==this.mask[i]){
            this.mask.set(bytes);this.key='';return;
        }
    }
    present(mode,page,red,id1,f1,b1,id2,f2,b2,bg){
        if(mode!==2 || !((id1===28 && (b1&1)) || (id2===28 && (b2&1))))
            return super.present(mode,page,red,id1,f1,b1,id2,f2,b2,bg);
        const effects=[[id1,f1,b1],[id2,f2,b2]].filter(([id,,flags])=>id===28 || (id===6 && !(flags&1)));
        const key=['m',page,red,...effects.flat()].join('/');
        if(key===this.key)return;
        try {
            const image=new Uint8ClampedArray(512*256*4);
            let visible=false;
            for(const [id,frame,flags] of effects){
                const src=this.fx.load(id);
                if(!src || (frame+1)*512*256*4>src.size)continue;
                const offset=(flags<<16>>24)*16;
                for(let y=160;y<256;y++)for(let x=0;x<512;x++){
                    if((flags&1) && (this.mask[(y-160)*64+(x>>>3)]&(128>>(x&7))))continue;
                    const sx=((flags&2)?511-x:x)-offset;
                    if(sx<0 || sx>=512)continue;
                    const pos=4*(512*y+x),at=4*((frame*256+y)*512+sx),alpha=src.pixels[at+3];
                    if(!alpha)continue;
                    const old=image[pos+3]*(255-alpha)/255,total=alpha+old;
                    for(let k=0;k<3;k++){
                        const lit=Math.floor((src.pixels[at+k]*Math.min(red,238)+119)/238);
                        image[pos+k]=(lit*alpha+image[pos+k]*old)/total;
                    }
                    image[pos+3]=total;visible=true;
                }
            }
            if(visible){this.visible=true;this.emit(image,{mode,page,pieces:[],effects});}
            else this.clear();
            this.key=key;
        }catch(error){this.clear();console.warn('Izren FX28',String(error));}
    }
}
