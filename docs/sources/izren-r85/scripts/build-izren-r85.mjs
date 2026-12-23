import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import {hostHooks} from '../native/izren-r85/build-hooks.mjs';
import {build} from 'esbuild';

const root=process.cwd(), base=resolve('artifacts/izren-r84/launcher');
const task=resolve('artifacts/izren-r85'), app=join(task,'launcher');
const previous=JSON.parse(await readFile(join(base,'src/build-info.json')));
if(previous.revision!=='izren-play-r8.4')throw Error('R8.4 launcher required');
await mkdir(app,{recursive:true});
for(const f of ['src','public','scripts','tsconfig.json','vite.config.ts','index.html','update.html'])
    await cp(join(base,f),join(app,f),{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const wasm=await readFile(join(task,'engine/wdosbox.wasm'));
const folder=join(app,'public/vendor/experimental/izren-r7');
const old=sha(await readFile(join(folder,'wdosbox.wasm')));
if(old!=='aca2d022919afcf81355cacd7f9c14bee3506ff8a0a60e0580f675000c07edf0')throw Error('baseline hash mismatch');
const js=await build({entryPoints:['native/izren-r82/worker.js'],bundle:true,format:'iife',write:false,
    plugins:[hostHooks()]});
const tail='emulators/src/dos/dosbox/ts/worker-server.js';
const archive=await readFile('public/sources/emulators-0.73.8-phase9-8k-source.zip');
await writeFile(join(folder,'wdosbox.js'),Buffer.concat([js.outputFiles[0].contents,await readFile(join(task,'engine/wdosbox.js')),unzipSync(archive,{filter:f=>f.name===tail})[tail]]));
await writeFile(join(folder,'wdosbox.wasm'),wasm);
const source=join(app,'public/sources/izren-r85');
await cp('native/izren-r85',join(source,'native/izren-r85'),{recursive:true});
await mkdir(join(source,'scripts'),{recursive:true});
for(const f of ['patch-izren-r85.py','build-izren-r85.sh','build-izren-r85.mjs'])await cp(join('scripts',f),join(source,'scripts',f));
await writeFile(join(folder,'SOURCE.txt'),'R8.5 additions in sources/izren-r85/ on top of R8.4 and the included GPL emulator archive. Run bash scripts/build-izren-r85.sh and node scripts/build-izren-r85.mjs.\n');
for(const [file,from,to] of [
    ['src/generated/phase9-8k-engine.ts',old,sha(wasm)],
    ['src/launcher-layout.ts','이즈렌 R8.4','이즈렌 R8.5'],
]){
    const dest=join(app,file),s=await readFile(dest,'utf8');
    if(s.split(from).length!==2)throw Error('unexpected '+file);
    await writeFile(dest,s.replace(from,to));
}
for(const [file,from,to] of [
    ['model.ts','speakerCues?:boolean;','speakerCues?:boolean;glyph?:Blob;'],
    ['izren-probe.ts','izrenAssets:{speakerCues:',"izrenAssets:{glyph:gfx('E4GLY149.DAT'),speakerCues:"],
    ['storage.ts','n + a.size +','n + a.size + (a.izrenAssets?.glyph?.size??0) +'],
    ['main.ts','import {previouslyChecked,','import {savedGlyph,previouslyChecked,'],
    ['main.ts','{...base.izrenAssets,speakerCues:', '{...base.izrenAssets,glyph:base.izrenAssets.glyph ?? savedGlyph(base),speakerCues:'],
    ['speaker-settings.ts','export function previouslyChecked',`export function savedGlyph(base:Base) {
    try {
        const value=localStorage.getItem(key(base)+':records');
        if (!value || value.length>175000) return undefined;
        return new Blob([Uint8Array.from(atob(value), c=>c.charCodeAt(0))]);
    } catch {return undefined;}
}
export function previouslyChecked`],
    ['speaker-settings.ts',"localStorage.setItem(key(base),'1');",`const bytes=new Uint8Array(await file.arrayBuffer());
            let binary='';
            for(const b of bytes)binary+=String.fromCharCode(b);
            localStorage.setItem(key(base)+':records',btoa(binary));
            localStorage.setItem(key(base),'1');`]
]){
    const dest=join(app,'src',file),s=await readFile(dest,'utf8');
    if(s.split(from).length!==2)throw Error('unexpected R8.4 '+file);
    await writeFile(dest,s.replace(from,to));
}
const info={...previous,id:'izren-play-r8-5-'+Date.now(),revision:'izren-play-r8.5',builtAt:new Date().toISOString()};
await writeFile(join(app,'src/build-info.json'),JSON.stringify(info));
for(const cmd of [[join(root,'node_modules/typescript/bin/tsc'),'--noEmit'],[join(root,'node_modules/vite/bin/vite.js'),'build'],['scripts/sw.mjs']])
    execFileSync(process.execPath,cmd,{cwd:app,stdio:'inherit',env:{...process.env,ED4_DEVELOPER_BUILD:'1'}});
console.log(info.id,sha(wasm));
