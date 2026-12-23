// SPDX-License-Identifier: GPL-2.0-only
import {BattleLayers as R7Layers} from '../izren-r7/battle-worker.js';

export class BattleLayers extends R7Layers {
    select(page,spell,action,offset,variant,layer,opcode) {
        const id=this.ord?.matches.get([spell,action,0,variant,layer,offset,opcode].join('/'));
        if(id===undefined)return 0;
        try {
            if(!this.ord.load(id))return 0;
            this.pages[page].push(id);
            return 1;
        } catch {
            // A corrupt replacement must leave this actor's DOS tiles visible.
            return 0;
        }
    }
}
