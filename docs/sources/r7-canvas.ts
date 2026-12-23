/** Layers occupy only the game's 512x256 viewport of a 640x400 guest frame. */
export class IzrenGraphics {
  private layers=new Map<string, HTMLCanvasElement>();
  private light=1;
  private alpha=1;
  accept(m:{name:string;layer?:string;pixels?:Uint8ClampedArray|null;width?:number;height?:number;light?:number;alpha?:number}){
    if(m.name==='izren-cut-fade'){
      if(Number.isFinite(m.light)&&Number.isFinite(m.alpha)){
        this.light=Math.min(1,Math.max(0,m.light!));this.alpha=Math.min(1,Math.max(0,m.alpha!));
      }
      return true;
    }
    if(m.name!=='izren-graphics'||(m.layer!=='rgb'&&m.layer!=='cut'&&m.layer!=='battle'&&m.layer!=='portrait'))return false;
    if(m.pixels===null){this.layers.delete(m.layer);return true;}
    const w=m.layer==='portrait'?m.width:512,h=m.layer==='portrait'?m.height:256;
    if(!w || !h || !Number.isInteger(w) || !Number.isInteger(h) || w<1 || h<1 || w>1024 || h>1024)return true;
    if(!(m.pixels instanceof Uint8ClampedArray)||m.pixels.length!==w*h*4)return true;
    let layer=this.layers.get(m.layer);
    if(!layer){
      layer=document.createElement('canvas');
      this.layers.set(m.layer,layer);
    }
    if(layer.width!==w || layer.height!==h){layer.width=w;layer.height=h;}
    layer.getContext('2d')!.putImageData(new ImageData(m.pixels as Uint8ClampedArray<ArrayBuffer>,w,h),0,0);
    return true;
  }
  draw(ctx:CanvasRenderingContext2D){
    const rgb=this.layers.get('rgb'),cut=this.layers.get('cut');
    if(rgb)ctx.drawImage(rgb,64,8);
    const battle=this.layers.get('battle');
    if(battle)ctx.drawImage(battle,64,8);
    const portrait=this.layers.get('portrait');
    if(portrait && !cut)ctx.drawImage(portrait,320,36,256,228);
    if(cut){
      ctx.save();ctx.globalAlpha=this.alpha;
      ctx.filter=this.light===1?'none':`brightness(${this.light})`;
      ctx.drawImage(cut,64,8);ctx.restore();
    }
  }
}
