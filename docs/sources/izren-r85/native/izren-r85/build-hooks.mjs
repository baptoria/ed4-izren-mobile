// SPDX-License-Identifier: GPL-2.0-only
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
export function hostHooks(){
    function replace(source,from,to){
        if(source.split(from).length!==2)throw Error('unexpected host source: '+from);
        return source.replace(from,to);
    }
    return {name:'izren-r85-host',setup(b){
        b.onResolve({filter:/^\.\/battle-worker\.js$/},a=>a.importer.replaceAll('\\','/').endsWith('/izren-r82/worker.js')?
            {path:resolve('native/izren-r85/battle-worker.js')}:undefined);
        b.onLoad({filter:/izren-r84[\\/]battle-worker\.js$/},async a=>{
            const s=replace(await readFile(a.path,'utf8'),'flags=s.flags[tile]','flags=this.latchedFlags(page,slot,s.flags[tile])');
            return {contents:s,loader:'js',resolveDir:resolve('native/izren-r84')};
        });
        b.onLoad({filter:/izren-r7[\\/]battle-worker\.js$/},async a=>{
            let s=await readFile(a.path,'utf8');
            s=replace(s,'for(const id of pieces){','for(const [index,id] of pieces.entries()){');
            s=replace(s,'function blend(pos,src,at){','function blend(pos,src,at,tint=0){');
            s=replace(s,'src[at+i]*light','(tint?(tint===7?238:0):src[at+i])*light');
            s=replace(s,'blend((y*W+x)*4,crop.pixels,at);','if(!this.hideActor(page,index,x,y))blend((y*W+x)*4,crop.pixels,at,this.tints[page][index]);');
            // Mode 1 draws flagged effects before ORD slots 0 through 3.
            const actors=s.indexOf('            for(const [index,id] of pieces.entries())');
            const fx=s.indexOf('            for(const [id,frame,flags] of effects)',actors);
            const emit=s.indexOf('            if(visible)',fx);
            if(actors<0 || fx<=actors || emit<=fx)throw Error('unexpected battle layer order');
            s=s.slice(0,actors)+s.slice(fx,emit)+s.slice(actors,fx)+s.slice(emit);
            return {contents:s,loader:'js',resolveDir:resolve('native/izren-r7')};
        });
        b.onLoad({filter:/izren-r5[\\/]graphics-worker\.js$/},async a=>{
            let s=await readFile(a.path,'utf8');
            s=replace(s,'if(release&&active){','if(release && release===active){');
            s=replace(s,'if(active?.id===r.clip)release=true;', 'if(active?.id===r.clip)release=active;');
            s=replace(s,'active={id,clip,','release=false;active={id,clip,');
            return {contents:s,loader:'js',resolveDir:resolve('native/izren-r5')};
        });
    }};
}
