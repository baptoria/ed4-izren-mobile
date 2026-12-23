// SPDX-License-Identifier: GPL-2.0-only
import {resolve} from 'node:path';
import {hostHooks as baseline} from '../izren-r86/build-hooks.mjs';
export function hostHooks(){
    return {name:'izren-r87-host',setup(build){
        build.onResolve({filter:/^\.\/(scene-frame|speaker)\.js$/},args=>{
            if(args.importer===resolve('native/izren-r86/battle-worker.js'))
                return {path:resolve('native/izren-r87',args.path)};
        });
        baseline().setup({
            onResolve:build.onResolve.bind(build),
            onLoad(options,callback){build.onLoad(options,async args=>{
                const result=await callback(args);
                if(result && args.path===resolve('native/izren-r5/graphics-worker.js')){
                    result.contents+="\nimport {observeCut} from '../izren-r87/cut-trace.js';\nobserveCut(globalThis.IzrenCut,()=>active);\n";
                }
                return result;
            });}
        });
    }};
}
