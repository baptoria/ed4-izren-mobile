// SPDX-License-Identifier: GPL-2.0-only
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {hostHooks as base} from '../izren-r85/build-hooks.mjs';
export function hostHooks(){
    return {name:'izren-r86-host',setup(build){
        build.onLoad({filter:/izren-r85[\\/]glyph-worker\.js$/},async a=>{
            const src=await readFile(a.path,'utf8');
            const from='return index?selectGlyphCue(index,scene,name,line):0;';
            if(src.split(from).length!==2)throw Error('unexpected glyph selector');
            return {contents:src.replace(from,'return index?(selectGlyphCue(index,scene,name,line)||globalThis.izrenAdditionalSpeaker(index,scene,name,line)):0;'),loader:'js',resolveDir:resolve('native/izren-r85')};
        });
        base().setup({
            onResolve(options,callback){build.onResolve(options,async args=>{
                const result=await callback(args);
                if(result?.path===resolve('native/izren-r85/battle-worker.js'))return {path:resolve('native/izren-r86/battle-worker.js')};
                return result;
            });},
            onLoad(options,callback){build.onLoad(options,async args=>{
                const result=await callback(args);
                if(!args.path.replaceAll('\\','/').endsWith('/izren-r5/graphics-worker.js'))return result;
                result.contents=result.contents.replaceAll("\r\n","\n");
                const marker="            return true;\n        }catch(e){this.clear();console.warn('IZREN R5 RGB'";
                if(result.contents.split(marker).length!==2)throw Error('Unexpected RGB presentation');
                result.contents=result.contents.replace(marker,'            globalThis.IzrenBattle.rgbKey(previous,aperture);\n'+marker)
                    .replace("clear(){if(previous)send('rgb',null,0);previous=null;}","clear(){if(previous)send('rgb',null,0);previous=null;globalThis.IzrenBattle?.rgbKey(null,0);}");
                return result;
            });}
        });
    }};
}
