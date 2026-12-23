// SPDX-License-Identifier: GPL-2.0-only
import {signature} from '../izren-r85/glyph-worker.js';
import lookup from './scene-choices.json' with {type:'json'};
// These are predicates on the first 18 rendered speaker bytes. The PC
// compares these columns only; different script characters may share them.
const prefixes=[[0x75,0xdd,0x7f,0xdd],[0x77,0x5d,0x75,0xdd],[0x7f,0xfd,0x75,0x5d,0x57,0x75]];
const excluded=new Set([4,33,78,80,90,114,121]);
function resolveChoice(id,line,memo){
    if(id<256)return id;
    if(memo.has(id))return memo.get(id);
    const [op,a,b,c]=lookup.nodes[id-256];
    let value;
    if(op==='line')value=line[a];
    else{
        const x=resolveChoice(a,line,memo);
        if(op==='if')value=x<0?-1:resolveChoice(x?b:c,line,memo);
        else{
            const y=resolveChoice(b,line,memo);
            value=x<0||y<0?-1:op==='eq'?Number(x===y):op==='and'?x&y:op==='or'?x|y:x^y;
        }
    }
    memo.set(id,value);return value;
}
export function additionalSpeaker(index,scene,name,line){
    const group=lookup.banks[lookup.hi[(scene>>>8)&255]][scene&255];
    if(excluded.has(group))return 0;
    const bytes=signature(index,name,true);
    const family=prefixes.findIndex(prefix=>{
        for(let i=0;i<18;i++)if(bytes[i]!== (prefix[i]??0x55))return false;
        return true;
    });
    let id;
    if(family>=0){
        const {start,choices,other}=lookup.families[family];
        const at=group-start;
        id=at>=0 && at<choices.length?choices[at]:other;
    }else{
        let key='';
        for(const byte of bytes.subarray(0,18))key+=byte.toString(16).padStart(2,'0');
        id=lookup.extra.find(row=>row.key===key)?.groups[group]??-1;
    }
    if(id<256)return Math.max(0,id);
    return Math.max(0,resolveChoice(id,signature(index,line,false),new Map()));
}
globalThis.izrenAdditionalSpeaker=additionalSpeaker;
