// Build a separate candidate from the pinned, locally prepared R8.1 launcher.
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import {build} from 'esbuild';
const root=process.cwd(),old=resolve('artifacts/izren-play/launcher'),task=resolve('artifacts/izren-r82'),app=join(task,'launcher');
const sha=b=>createHash('sha256').update(b).digest('hex');
const baseline=JSON.parse(await readFile(join(old,'src/build-info.json'),'utf8'));
if(baseline.revision!=='izren-play-r8.1')throw Error('Build requires the R8.1 reference launcher');
await mkdir(app,{recursive:true});
for(const f of ['src','public','scripts','tsconfig.json','vite.config.ts','index.html','update.html'])await cp(join(old,f),join(app,f),{recursive:true});
const engine=join(app,'public/vendor/experimental/izren-r7');
const wasm=await readFile(join(task,'engine/wdosbox.wasm'));
const tail='emulators/src/dos/dosbox/ts/worker-server.js';
const zip=await readFile('public/sources/emulators-0.73.8-phase9-8k-source.zip');
const js=await build({entryPoints:['native/izren-r82/worker.js'],bundle:true,format:'iife',write:false});
await writeFile(join(engine,'wdosbox.js'),Buffer.concat([js.outputFiles[0].contents,await readFile(join(task,'engine/wdosbox.js')),unzipSync(zip,{filter:f=>f.name===tail})[tail]]));
await writeFile(join(engine,'wdosbox.wasm'),wasm);
const sources=join(app,'public/sources/izren-r82');
await cp('native/izren-r82',join(sources,'native/izren-r82'),{recursive:true});
await mkdir(join(sources,'scripts'),{recursive:true});
for(const f of ['build-izren-r7.sh','patch-izren-r82.py','build-izren-r82.mjs'])await cp('scripts/'+f,join(sources,'scripts',f));
await writeFile(join(engine,'SOURCE.txt'),'R8.2 changes in sources/izren-r82/, on top of the included Izren R7 sources and pinned emulator archive. Build locally with scripts/build-izren-r7.sh --r82 then node scripts/build-izren-r82.mjs.\n');
await cp('native/izren-r82/canvas.ts',join(app,'src/izren-graphics.ts'));
async function edit(path,from,to,expected=1){
  const dest=join(app,path),s=await readFile(dest,'utf8');
  if(s.split(from).length!==expected+1)throw Error('Unexpected R8.1 source: '+path);
  await writeFile(dest,s.replaceAll(from,to));
}
await edit('src/generated/phase9-8k-engine.ts','372772bf700f2527fde0dc69af22608be907e0dea970cc996ee2f6e7ef88b3a7',sha(wasm));
await edit('src/engine.ts','ctx.putImageData(this.frame,0,0,64,8,512,256);graphics.draw(ctx);','ctx.putImageData(this.frame,0,0,64,8,512,256);graphics.restoreLower(ctx,this.frame);graphics.draw(ctx);',2);
await edit('src/launcher-layout.ts','이즈렌 R8.1','이즈렌 R8.2');
const info={...baseline,id:'izren-play-r8-2-'+Date.now(),revision:'izren-play-r8.2',builtAt:new Date().toISOString()};
await writeFile(join(app,'src/build-info.json'),JSON.stringify(info));
const opts={cwd:app,stdio:'inherit',env:{...process.env,ED4_DEVELOPER_BUILD:'1'}};
for(const cmd of [[join(root,'node_modules/typescript/bin/tsc'),'--noEmit'],[join(root,'node_modules/vite/bin/vite.js'),'build'],['scripts/sw.mjs']])execFileSync(process.execPath,cmd,opts);
console.log(info.id,sha(wasm));
