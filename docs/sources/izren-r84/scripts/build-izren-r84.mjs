import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import {hostHooks} from '../native/izren-r84/build-hooks.mjs';
import {build} from 'esbuild';

const root=process.cwd(), base=resolve('artifacts/izren-r83/launcher');
const task=resolve('artifacts/izren-r84'), app=join(task,'launcher');
const previous=JSON.parse(await readFile(join(base,'src/build-info.json')));
if(previous.revision!=='izren-play-r8.3')throw Error('R8.3 launcher required');
await mkdir(app,{recursive:true});
for(const f of ['src','public','scripts','tsconfig.json','vite.config.ts','index.html','update.html'])
    await cp(join(base,f),join(app,f),{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const wasm=await readFile(join(task,'engine/wdosbox.wasm'));
const folder=join(app,'public/vendor/experimental/izren-r7');
const old=sha(await readFile(join(folder,'wdosbox.wasm')));
if(old!=='5114d6cc3263832cad11259826176f6721d25a9552c7b8b908762401b59ee92d')throw Error('baseline hash mismatch');
const js=await build({entryPoints:['native/izren-r82/worker.js'],bundle:true,format:'iife',write:false,
    plugins:[hostHooks()]});
const tail='emulators/src/dos/dosbox/ts/worker-server.js';
const archive=await readFile('public/sources/emulators-0.73.8-phase9-8k-source.zip');
await writeFile(join(folder,'wdosbox.js'),Buffer.concat([js.outputFiles[0].contents,await readFile(join(task,'engine/wdosbox.js')),unzipSync(archive,{filter:f=>f.name===tail})[tail]]));
await writeFile(join(folder,'wdosbox.wasm'),wasm);
const source=join(app,'public/sources/izren-r84');
await cp('native/izren-r84',join(source,'native/izren-r84'),{recursive:true});
await mkdir(join(source,'scripts'),{recursive:true});
for(const f of ['patch-izren-r84.py','build-izren-r84.sh','build-izren-r84.mjs'])await cp(join('scripts',f),join(source,'scripts',f));
await writeFile(join(folder,'SOURCE.txt'),'R8.4 additions in sources/izren-r84/ on top of R8.3 and the included GPL emulator archive. Run bash scripts/build-izren-r84.sh and node scripts/build-izren-r84.mjs.\n');
for(const [file,from,to] of [
    ['src/generated/phase9-8k-engine.ts',old,sha(wasm)],
    ['src/launcher-layout.ts','이즈렌 R8.3','이즈렌 R8.4'],
]){
    const dest=join(app,file),s=await readFile(dest,'utf8');
    if(s.split(from).length!==2)throw Error('unexpected '+file);
    await writeFile(dest,s.replace(from,to));
}
const info={...previous,id:'izren-play-r8-4-'+Date.now(),revision:'izren-play-r8.4',builtAt:new Date().toISOString()};
await writeFile(join(app,'src/build-info.json'),JSON.stringify(info));
for(const cmd of [[join(root,'node_modules/typescript/bin/tsc'),'--noEmit'],[join(root,'node_modules/vite/bin/vite.js'),'build'],['scripts/sw.mjs']])
    execFileSync(process.execPath,cmd,{cwd:app,stdio:'inherit',env:{...process.env,ED4_DEVELOPER_BUILD:'1'}});
console.log(info.id,sha(wasm));
