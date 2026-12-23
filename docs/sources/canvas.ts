/** Layers occupy only the game's 512x256 viewport of a 640x400 guest frame. */
export class IzrenGraphics {
  private layers=new Map<string, HTMLCanvasElement>();
  private light=1;
  private alpha=1;
  accept(m:{name:string;layer?:string;pixels?:Uint8ClampedArray|null;light?:number;alpha?:number}){
    if(m.name==='izren-cut-fade'){
      if(Number.isFinite(m.light)&&Number.isFinite(m.alpha)){
        this.light=Math.min(1,Math.max(0,m.light!));this.alpha=Math.min(1,Math.max(0,m.alpha!));
      }
      return true;
    }
    if(m.name!=='izren-graphics'||(m.layer!=='rgb'&&m.layer!=='cut'))return false;
    if(m.pixels===null){this.layers.delete(m.layer);return true;}
    if(!(m.pixels instanceof Uint8ClampedArray)||m.pixels.length!==512*256*4)return true;
    let layer=this.layers.get(m.layer);
    if(!layer){
      layer=document.createElement('canvas');layer.width=512;layer.height=256;
      this.layers.set(m.layer,layer);
    }
    layer.getContext('2d')!.putImageData(new ImageData(m.pixels as Uint8ClampedArray<ArrayBuffer>,512,256),0,0);
    return true;
  }
  draw(ctx:CanvasRenderingContext2D){
    const rgb=this.layers.get('rgb'),cut=this.layers.get('cut');
    if(rgb)ctx.drawImage(rgb,64,8);
    if(cut){
      ctx.save();ctx.globalAlpha=this.alpha;
      ctx.filter=this.light===1?'none':`brightness(${this.light})`;
      ctx.drawImage(cut,64,8);ctx.restore();
    }
  }
}
