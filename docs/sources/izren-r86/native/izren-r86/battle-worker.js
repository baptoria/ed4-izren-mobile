// SPDX-License-Identifier: GPL-2.0-only
import {BattleLayers as Prior} from '../izren-r85/battle-worker.js';
import {SceneFrames} from './scene-frame.js';
import './speaker.js';
const W=512,H=256;
export class BattleLayers extends Prior {
    reset(){
        this.scene=null;this.keyPixels=null;this.aperture=0;
        const response=super.reset();
        try{this.scene=new SceneFrames(this.assets().fx,this.read);}catch{}
        return response;
    }
    rgbKey(pixels,aperture){
        if(this.keyPixels!==pixels || this.aperture!==aperture)this.key='';
        this.keyPixels=pixels;this.aperture=aperture;
    }
    present(mode,page,red,id0,f0,b0,id1,f1,b1,bg){
        if(mode!==1 || !bg || !this.keyPixels || !this.scene || !this.ord)
            return super.present(...arguments);
        const pieces=this.pages[page],slots=this.slots?.[page]??[];
        if(slots.length!==pieces.length)return super.present(...arguments);
        const effects=[[id0,f0,b0],[id1,f1,b1]].filter(([id])=>id===28 || id===6);
        if(!pieces.length && !effects.length){this.clear();return;}
        const key=['composite',bg,page,red,...pieces,'fx',...effects.flat()].join('/');
        if(this.key===key)return;
        const back=this.aperture>=128 && bg<=this.scene.count &&
            (slots.includes(0)||effects.some(([,f,b])=>(b&1) && f>=0 && f<32));
        const scene=back?this.scene.frame(bg):null;
        if(back && !scene)return super.present(...arguments);
        const image=new Uint8ClampedArray(W*H*4),gain=Math.min(238,red);
        let visible=false;
        function over(p,src,i,tint=0){
            const a=src[i+3];if(!a)return;
            const old=image[p+3]*(255-a)/255,total=a+old;
            for(let c=0;c<3;c++){
                const value=Math.floor(((tint?(tint===7?238:0):src[i+c])*gain+119)/238);
                image[p+c]=(value*a+image[p+c]*old)/total;
            }
            image[p+3]=total;visible=true;
        }
        const keyed=p=>this.keyPixels[p]>>>24;
        const actor=slot=>{
            const index=slots.indexOf(slot);if(index<0)return;
            const crop=this.ord.load(pieces[index]);if(!crop)return;
            let at=0;
            for(let y=crop.y;y<crop.bottom;y++)for(let x=crop.x;x<crop.right;x++,at+=4){
                const p=y*W+x;
                if((slot!==0 || keyed(p)) && !this.hideActor(page,index,x,y))over(4*p,crop.pixels,at,this.tints[page][index]);
            }
        };
        const drawEffects=behind=>{
            for(const [id,frame,flags] of effects){
                if(Boolean(flags&1)!==behind || (behind && !back))continue;
                const bank=this.fx?.load(id);if(!bank || (frame+1)*W*H*4>bank.size)continue;
                const shift=(flags<<16>>24)*16;
                for(let y=0;y<H;y++)for(let x=0;x<W;x++){
                    const p=y*W+x,sx=((flags&2)?W-1-x:x)-shift;
                    if(sx>=0 && sx<W && (!behind || keyed(p)))over(4*p,bank.pixels,4*((frame*H+y)*W+sx));
                }
            }
        };
        try{
            drawEffects(true);
            actor(0);
            if(scene)for(let p=0;p<W*H;p++)if(keyed(p))over(4*p,scene,4*p);
            actor(1);actor(2);
            drawEffects(false);actor(3);
            if(visible){this.visible=true;this.emit(image,{mode,page,pieces,effects});}else this.clear();
            this.key=key;
        }catch(error){this.clear();console.warn('Izren combat composition unavailable',String(error));}
    }
}
