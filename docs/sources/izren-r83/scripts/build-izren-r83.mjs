import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import {build} from 'esbuild';

const root=process.cwd(), base=resolve('artifacts/izren-r82/launcher');
const task=resolve('artifacts/izren-r83'), app=join(task,'launcher');
const previous=JSON.parse(await readFile(join(base,'src/build-info.json')));
if(previous.revision!=='izren-play-r8.2')throw Error('R8.2 launcher required');
await mkdir(app,{recursive:true});
for(const f of ['src','public','scripts','tsconfig.json','vite.config.ts','index.html','update.html'])
    await cp(join(base,f),join(app,f),{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const wasm=await readFile(join(task,'engine/wdosbox.wasm'));
const folder=join(app,'public/vendor/experimental/izren-r7');
const old=sha(await readFile(join(folder,'wdosbox.wasm')));
if(old!=='bb7c4ac99efbf1f699928da10e0a2dd4b14860ddbb73c259462bb9663916275a')throw Error('baseline hash mismatch');
const js=await build({entryPoints:['native/izren-r82/worker.js'],bundle:true,format:'iife',write:false,
    plugins:[{name:'r83-battle',setup(b){
        b.onResolve({filter:/^\.\/battle-worker\.js$/},a=>a.importer.replaceAll('\\','/').endsWith('/izren-r82/worker.js')?
            {path:resolve('native/izren-r83/battle-worker.js')}:undefined);
    }}]});
const tail='emulators/src/dos/dosbox/ts/worker-server.js';
const archive=await readFile('public/sources/emulators-0.73.8-phase9-8k-source.zip');
await writeFile(join(folder,'wdosbox.js'),Buffer.concat([js.outputFiles[0].contents,await readFile(join(task,'engine/wdosbox.js')),unzipSync(archive,{filter:f=>f.name===tail})[tail]]));
await writeFile(join(folder,'wdosbox.wasm'),wasm);
const source=join(app,'public/sources/izren-r83');
await cp('native/izren-r83',join(source,'native/izren-r83'),{recursive:true});
await mkdir(join(source,'scripts'),{recursive:true});
for(const f of ['patch-izren-r83.py','build-izren-r83.sh','build-izren-r83.mjs'])await cp(join('scripts',f),join(source,'scripts',f));
await writeFile(join(folder,'SOURCE.txt'),'R8.3 additions in sources/izren-r83/ on top of R8.2 and the included GPL emulator archive. Run bash scripts/build-izren-r83.sh and node scripts/build-izren-r83.mjs.\n');
await cp('native/izren-r83/speaker-settings.ts',join(app,'src/speaker-settings.ts'));
for(const [file,from,to] of [
    ['src/generated/phase9-8k-engine.ts',old,sha(wasm)],
    ['src/launcher-layout.ts','이즈렌 R8.2','이즈렌 R8.3'],
    ['src/model.ts','izrenAssets?: {fx?', 'izrenAssets?: {speakerCues?:boolean;fx?'],
    ['src/izren-probe.ts','import type { FolderScan }',"import {validSpeakerTable} from './speaker-settings';\nimport type { FolderScan }"],
    ['src/izren-probe.ts','izrenAssets:{oggs,','izrenAssets:{speakerCues:await validSpeakerTable(gfx("E4GLY149.DAT")),oggs,'],
    ['src/main.ts','import {storageKey,APP_STORAGE}',"import {previouslyChecked,installSpeakerCheck} from './speaker-settings';\nimport {storageKey,APP_STORAGE}"],
    ['src/main.ts','engine.izrenAssets=input.find(a=>a.id===p.baseId)?.izrenAssets;',`const base=input.find(a=>a.id===p.baseId);
    engine.izrenAssets=base?.izrenAssets?{...base.izrenAssets,speakerCues:base.izrenAssets.speakerCues || previouslyChecked(base)}:undefined;`],
    ['src/main.ts','installLauncherLayout();',`installLauncherLayout();
installSpeakerCheck(()=>{idle();const base=archives.find(a=>a.id===current().baseId);
    if(!base)throw Error('게임 프로필을 먼저 선택해 주세요.');return base;},task,status);`],
]){
    const dest=join(app,file),s=await readFile(dest,'utf8');
    if(s.split(from).length!==2)throw Error('unexpected '+file);
    await writeFile(dest,s.replace(from,to));
}
const info={...previous,id:'izren-play-r8-3-'+Date.now(),revision:'izren-play-r8.3',builtAt:new Date().toISOString()};
await writeFile(join(app,'src/build-info.json'),JSON.stringify(info));
for(const cmd of [[join(root,'node_modules/typescript/bin/tsc'),'--noEmit'],[join(root,'node_modules/vite/bin/vite.js'),'build'],['scripts/sw.mjs']])
    execFileSync(process.execPath,cmd,{cwd:app,stdio:'inherit',env:{...process.env,ED4_DEVELOPER_BUILD:'1'}});
console.log(info.id,sha(wasm));
