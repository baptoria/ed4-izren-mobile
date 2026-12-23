// SPDX-License-Identifier: GPL-2.0-only
import {BattleLayers as Previous} from '../izren-r83/battle-worker.js';

export class BattleLayers extends Previous {
    beginPage(page){
        super.beginPage(page);
        (this.slots??=[[],[]])[page]=[];
        (this.tints??=[[],[]])[page]=[];
    }
    selectSlot(page,slot,...args){
        if(!super.select(page,...args))return 0;
        this.slots[page].push(slot);this.tints[page].push(0);
        return 1;
    }
    selectAlternate(page,slot,action,variant,kind,tint){
        const id=this.ord?.matches.get([action,action,kind,variant,0].join('/'));
        if(id===undefined)return 0;
        try{if(!this.ord.load(id))return 0;}catch{return 0;}
        this.pages[page].push(id);
        this.slots[page].push(slot);this.tints[page].push(tint);
        return 1;
    }
    commitMasks(page,heap,flags,stencils,covers,active){
        const slots=this.slots[page].join('/')+';'+this.tints[page].join('/');
        const states=this.priority??=[null,null];
        let s=states[page];
        if(!s || s.slots!==slots || s.active!==active)this.key='';
        if(!s)s=states[page]={flags:new Uint8Array(192),stencils:new Uint8Array(512),cover:[]};
        s.slots=slots;s.active=active;
        const copy=(target,at)=>{
            const incoming=heap.subarray(at,at+target.length);
            for(let i=0;i<target.length;i++)if(target[i]!==incoming[i]){
                target.set(incoming);this.key='';break;
            }
        };
        copy(s.flags,flags);copy(s.stencils,stencils);
        for(let slot=2;slot<=3;slot++)if(active&(1<<slot))
            copy(s.cover[slot]??=new Uint8Array(6144),covers+6144*slot);
    }
    hideActor(page,index,x,y){
        const slot=this.slots?.[page]?.[index],s=this.priority?.[page];
        if(slot===undefined || !s)return false;
        const bit=128>>(x&7);
        if(slot===1 || slot===2){
            const at=(y-144)*64+(x>>3);
            if(y>=144 && y<240)for(let other=slot+1;other<=3;other++)
                if((s.active&(1<<other)) && (s.cover[other][at]&bit))return true;
        }
        const tile=Math.max(0,Math.min(5,(y>>4)-9))*32+(x>>4),flags=s.flags[tile];
        return !!((flags&(16<<slot)) && (s.stencils[(flags&15)*32+(y&15)*2+((x>>3)&1)]&bit));
    }
    // The legacy path can reuse a crop ID immediately after the masked path.
    select(page,...args){
        if(this.priority?.[page]){this.priority[page]=null;this.key='';}
        return super.select(page,...args);
    }
}
