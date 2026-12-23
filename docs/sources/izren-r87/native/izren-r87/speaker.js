// SPDX-License-Identifier: GPL-2.0-only
import graph from './portrait-choices.json' with {type:'json'};
import {signature} from '../izren-r85/glyph-worker.js';

const excluded=new Set([4,33,78,80,90,114,121]);
export const sceneGroup=scene=>graph.banks[graph.hi[(scene>>>8)&255]][scene&255];

// Expressions in one scene decision see the same incoming state. Commit its
// live outputs together, including when two outgoing values exchange places.
function evaluate(group,speaker,line,entryByte){
    if(excluded.has(group))return 0;
    const values=new Float64Array(158),buffers=[null,speaker,line];
    values[61]=entryByte;values[0]=group;values[2]=2;values[3]=1;
    let block=0;
    for(let step=0;step<graph.limit;step++){
        const [writes,kind,condition,next]=graph.steps[block];
        const cached=new Map();
        function read(id){
            if(id<0)return -1-id;
            if(cached.has(id))return cached.get(id);
            const [op,first,second]=graph.nodes[id];
            const a=read(first);
            let v;
            if(op==='in')v=values[a];
            else {
                const b=read(second);
                if(Number.isNaN(a)||Number.isNaN(b))v=op==='and'&&(a===0||b===0)?0:NaN;
                else switch(op){
                    case 'byte':{
                        const buffer=buffers[a];
                        if(!buffer || b>=buffer.length)throw Error('Invalid portrait glyph extent');
                        v=buffer[b];break;
                    }
                    case 'eq':v=Number(a===b);break;
                    case 'lt':v=Number(a<b);break;
                    case 'ltSigned':v=Number((a|0)<(b|0));break;
                    case 'and':v=a&b;break;
                    case 'or':v=a|b;break;
                    case 'xor':v=a^b;break;
                    case 'sub':v=a-b;break;
                    case 'add':v=a+b;break;
                    case 'shl':v=a<<b;break;
                    case 'shr':v=a>>>b;break;
                    default:throw Error('Unknown portrait predicate');
                }
            }
            if(!Number.isNaN(v))v=v>>>0;cached.set(id,v);return v;
        }
        const decision=read(condition);
        if(Number.isNaN(decision))return NaN;
        if(kind==='return')return decision;
        const pending=writes.map(([,id])=>read(id));
        for(let i=0;i<writes.length;i++)values[writes[i][0]]=pending[i];
        block=next[kind==='jump'?0:kind==='if'?Number(Boolean(decision)):decision];
        if(block===undefined)throw Error('Invalid portrait scene choice');
    }
    throw Error('Portrait decision exceeded validated route length');
}
export function portraitChoice(group,speaker,line){
    const result=evaluate(group,speaker,line,NaN);
    if(Number.isFinite(result))return result;
    // Only one incoming scratch byte survives conservative static liveness.
    // Resolve it only when every possible initial byte gives the same choice.
    const first=evaluate(group,speaker,line,0);
    for(let byte=1;byte<256;byte++)if(evaluate(group,speaker,line,byte)!==first)return 0;
    return first;
}
export function additionalSpeaker(index,scene,name,text){
    return portraitChoice(sceneGroup(scene),signature(index,name,true),signature(index,text,false));
}
globalThis.izrenAdditionalSpeaker=additionalSpeaker;
