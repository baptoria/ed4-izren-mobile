// SPDX-License-Identifier: GPL-2.0-only
import {AudioMixer as R7Mixer} from '../izren-r7/audio-mixer.js';

const rate=22050;
// Silent E133 commands must validate the bank without starting a voice.
export class AudioMixer extends R7Mixer {
    bankReady() {
        const bank=this.assets().bank;
        if(!bank || bank.size<16 || bank.size>16*1024*1024 || this.invalidBank)return false;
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
            return true;
        } catch(e){this.invalidBank=true;this.note('unavailable',{key:'bank',reason:String(e)});return false;}
    }
}
