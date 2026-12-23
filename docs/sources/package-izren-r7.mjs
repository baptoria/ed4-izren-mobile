// Build an independent, loopback-only developer launcher from the R1 source.
import {cp,readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import {build} from 'esbuild';
const root=process.cwd(), task=resolve('artifacts/izren-r7'), app=join(task,'launcher');
const hash=b=>createHash('sha256').update(b).digest('hex');
const text=p=>readFile(p,'utf8');
await mkdir(app,{recursive:true});
for(const f of ['src','tsconfig.json','index.html','update.html','vite.config.ts','public']) await cp(f,join(app,f),{recursive:true});
await mkdir(join(app,'scripts'),{recursive:true});
for(const f of ['build-target.mjs','sw.mjs','shell-worker.js','serve-private.mjs']) await cp('scripts/'+f,join(app,'scripts',f));
const pub=join(app,'public'),engine=join(pub,'vendor/experimental/izren-r7');
await mkdir(engine,{recursive:true});
for(const name of ['LICENSE','DOSBOX-COPYING']) await cp(join(pub,'vendor/experimental/phase9-8k',name),join(engine,name));
await writeFile(join(engine,'SOURCE.txt'),'Local GPL build inputs in sources/: pinned K source zip, R3 host, R4 map patch and worker, R5 RGB/CUT sources, R7 audio host and decoder, R7 patch, build and packaging scripts. See docs/PORTING_R7_REPORT.md in the private checkout.\n');
for(const [src,dst] of [['native/izren-r3/host.inc','izren-r3-host.inc'],['scripts/build-izren-r7.sh','build-izren-r7.sh']])
 await cp(src,join(pub,'sources',dst));
const source=await readFile('public/sources/emulators-0.73.8-phase9-8k-source.zip');
const tail='emulators/src/dos/dosbox/ts/worker-server.js';
const workerTail=unzipSync(source,{filter:f=>f.name===tail})[tail];
const wasm=await readFile(join(task,'engine/wdosbox.wasm'));
await writeFile(join(engine,'wdosbox.wasm'),wasm);
const mapCode=await build({entryPoints:['native/izren-r7/worker.js'],bundle:true,format:'iife',write:false});
await writeFile(join(engine,'wdosbox.js'),Buffer.concat([mapCode.outputFiles[0].contents,await readFile(join(task,'engine/wdosbox.js')),workerTail]));
for(const f of ['native/izren-r4/map-worker.js','native/izren-r4/map.inc','scripts/patch-izren-r4.py','native/izren-r5/rgb.inc','native/izren-r5/cut.inc','native/izren-r5/graphics-worker.js','native/izren-r5/canvas.ts','scripts/patch-izren-r5.py','scripts/patch-izren-r6.py','scripts/patch-izren-r7.py','native/izren-r7/battle.inc','native/izren-r7/spell.inc','native/izren-r7/efc.inc','native/izren-r7/efc.js','native/izren-r7/portrait.js','native/izren-r7/portrait.inc','native/izren-r7/battle-worker.js','native/izren-r7/worker.js','native/izren-r6/audio.inc','native/izren-r6/magic.inc','native/izren-r7/audio-mixer.js','native/izren-r6/audio-worker.js','native/izren-r6/decode.ts','scripts/package-izren-r7.mjs'])await cp(f,join(pub,'sources',f.split('/').pop()));
const old=JSON.parse(await text(join(pub,'phase9-8k-worker.json')));
let common=(await text(join(pub,old.common))).replaceAll('phase9-8k','izren-r7');
const install='if (e.data?.name === "wc-install") music = e.data.props.ed4Music ?? [];';
if(common.split(install).length!==2)throw Error('graphics install hook');
common=common.replace(install,'if (e.data?.name === "wc-install") {music=e.data.props.ed4Music??[];globalThis.izrenAssets=e.data.props.izrenAssets??{};}');
const rawHook='bgmRead(path,position,done);';
if(common.split(rawHook).length!==2)throw Error('R7 RAW stream hook');
common=common.replace(rawHook,rawHook+' globalThis.IzrenAudio?.filter(path,buffer,offset,done,position);');
const commonHash=hash(common),commonName='dos-worker-izren-r7-'+commonHash.slice(0,16)+'.js';
await writeFile(join(pub,commonName),common);
const entry=(await text(join(pub,old.entry))).replaceAll(old.common,commonName).replaceAll(old.sha256,commonHash).replaceAll('phase9-8k','izren-r7');
const entryHash=hash(entry),entryName='dos-entry-izren-r7-'+entryHash.slice(0,16)+'.js';
await writeFile(join(pub,entryName),entry);
const manifest={revision:'izren-r7-common-1',common:commonName,sha256:commonHash,entry:entryName,entrySha256:entryHash};
await writeFile(join(pub,'izren-r7-worker.json'),JSON.stringify(manifest,null,2));
const generated=join(app,'src/generated');
await writeFile(join(generated,'phase9-8k-worker.ts'),'export const PHASE98K_WORKER='+JSON.stringify(manifest)+' as const;');
await writeFile(join(generated,'phase9-8k-engine.ts'),'export const SUPPLY_ENGINE='+JSON.stringify({id:'izren-r7',wasmSha256:hash(wasm),directory:'vendor/experimental/izren-r7/'})+' as const;');
async function adapt(dir){for(const e of await readdir(dir,{withFileTypes:true})){
 const p=join(dir,e.name);if(e.isDirectory()){await adapt(p);continue;}
 if(!e.name.endsWith('.ts'))continue;
 const s=await text(p);
 const r5=s.replaceAll('IZREN R1','IZREN R7').replaceAll('이즈렌 R1','이즈렌 R7')
   .replaceAll('이즈렌판 호환성 연구 · 현재 게임 실행 미검증','이즈렌판 비공개 오디오 시험')
   .replaceAll('Phase 9-8K · Galaxy 2× 확인','이즈렌 R7 · 2× 시험').replaceAll("'phase9-8k'","'izren-r7'").replaceAll('"phase9-8k"','"izren-r7"').replaceAll('izren-private','izren-r7-private')
   .replaceAll('R1 기본 DOS 비교 시험','R7 이즈렌 음악·효과음 시험').replaceAll('[R1 DOS 비교]','[R7 확장 호스트 시험]')
   .replaceAll('전용 호스트/Ogg/컷신 미지원','지도·CG·음악·효과음')
   .replaceAll('이즈렌 전용 DOSBox의 그래픽·지도·음향 통신은 아직 웹 엔진에 구현되지 않았습니다.', '지도와 필딘 워프를 시험할 수 있습니다. 추가 그래픽과 이벤트 CG를 시험합니다.')
   .replaceAll('전용 Windows 호스트·Ogg·컷신을 구현하지 않았으며 완전한 이즈렌 실행이 아닙니다.', '지도·CG·오디오 자원을 이 설치본에 함께 등록합니다.');
 if(r5!==s) await writeFile(p,r5);
}}
await adapt(join(app,'src'));
async function patchSource(file,changes){
 const p=join(app,'src',file);let s=await text(p);
 for(const [a,b] of changes){if(s.split(a).length!==2)throw Error('R7 build anchor: '+file+' '+a);s=s.replace(a,()=>b);}
 await writeFile(p,s);
}
await patchSource('izren-probe.ts',[['CUT|FX|MAP|MIP|ORD','CUT|FX|ORD']]);
await cp('native/izren-r7/canvas.ts',join(app,'src/izren-graphics.ts'));
await cp('native/izren-r7/canvas.ts',join(pub,'sources/r7-canvas.ts'));
await patchSource('model.ts',[['export interface Archive {','export interface Archive {\n  izrenAssets?: {fx?:Blob;ord?:Blob;por?:Blob;rgb?:Blob;cut?:Blob;oggs?:Record<string,Blob>;attack?:Blob;boss?:Blob;loop?:Blob;bank?:Blob};']]);
await patchSource('izren-probe.ts',[['return {...selected, files, root, excludedHost:excluded,',`const gfx=(name:string)=>selected.files.find(f=>f.path.toUpperCase()===name)?.file;
  const oggs:Record<string,Blob>={};
  for(const f of selected.files){
    const match=/^BGM_NEW[/]([0-9]{2}(-1)?)[.]OGG$/i.exec(f.path);
    if(match)oggs[String(Number(match[1].slice(0,2)))+(match[2]??'')]=f.file;
  }
  return {...selected, files, root, excludedHost:excluded,izrenAssets:{oggs,por:gfx('ED4_POR.DAT'),fx:gfx('ED4_FX.DAT'),ord:gfx('ED4_ORD.DAT'),bank:gfx('E4SFX133.DAT'),attack:gfx('E4ATK121.WAV'),boss:gfx('E4N81.WAV'),loop:gfx('E4N81.POS'),rgb:gfx('ED4_RGB.DAT'),cut:gfx('ED4_CUT.DAT')},`]]);
await patchSource('simple-import-ui.ts',[
 ['planned.startup,inspected.plan,inspected.report);','planned.startup,inspected.plan,inspected.report,planned.izrenAssets);'],
 ['decision?:DookyDecision) {','decision?:DookyDecision, gfx?:import("./model").Archive["izrenAssets"]) {'],
 ['if(draft.registrationDecision)', 'if(gfx)draft.archive.izrenAssets=gfx;\n    if(draft.registrationDecision)']
]);
await patchSource('storage.ts',[['await ensureSpace(archives.reduce((n, a) => n + a.size, 0));',
 'await ensureSpace(archives.reduce((n, a) => n + a.size + (a.izrenAssets?.ord?.size??0) + (a.izrenAssets?.fx?.size??0) + (a.izrenAssets?.por?.size??0) + (a.izrenAssets?.cut?.size??0) + (a.izrenAssets?.rgb?.size??0) + (a.izrenAssets?.boss?.size??0) + (a.izrenAssets?.loop?.size??0) + (a.izrenAssets?.bank?.size??0) + (a.izrenAssets?.attack?.size??0) + Object.values(a.izrenAssets?.oggs??{}).reduce((bytes,f)=>bytes+f.size,0), 0));']]);
const storage=join(app,'src/storage.ts');
await writeFile(storage,(await text(storage)).replace(/(\.\.\.a,\s*)files: \{\}/g,'$1izrenAssets:undefined, files: {}'));
await patchSource('main.ts',[["    launchStep(\"worker-wasm-start\");","    engine.izrenAssets=input.find(a=>a.id===p.baseId)?.izrenAssets;\n    launchStep(\"worker-wasm-start\");"]]);
await patchSource('engine.ts',[
 ['export class DosEngine implements Engine {','export class DosEngine implements Engine {\n  izrenAssets?:import("./model").Archive["izrenAssets"];'],
 ['ed4Music: music,','ed4Music: music, izrenAssets:this.izrenAssets,'],

 ['    worker.onmessage = (event) => {',`    let mapFrame:ImageData|null=null;const graphics=new IzrenGraphics();
    const decode=trackDecoder(worker,this.izrenAssets?.oggs??{},()=>this.worker===worker && !this.stopping);
    worker.onmessage = (event) => {
      if(event.data?.name==='izren-decode'){if(this.worker===worker && !this.stopping)void decode(event.data);return;}
      if(event.data?.name==='izren-audio-state'){
        if(this.worker===worker){this.canvas.dataset.izrenAudio=JSON.stringify(event.data);console.info('IZREN R7 audio',JSON.stringify(event.data));}
        return;
      }
      if(this.worker===worker && graphics.accept(event.data)){
        if(this.frame && this.canvas.width===640 && this.canvas.height===400){
          const ctx=this.canvas.getContext('2d')!;
          ctx.putImageData(this.frame,0,0,64,8,512,256);graphics.draw(ctx);if(mapFrame)ctx.putImageData(mapFrame,64,8);
        }
        if(event.data.name==='izren-graphics' && event.data.layer==='battle')this.canvas.dataset.izrenBattle=event.data.pixels?JSON.stringify(event.data.frame):'closed';
        else if(event.data.layer==='portrait')this.canvas.dataset.izrenPortrait=event.data.pixels?String(event.data.frame):'closed';
        else if(event.data.name==='izren-graphics')this.canvas.dataset[event.data.layer==='cut'?'izrenCut':'izrenRgb']=event.data.pixels?String(event.data.frame):'closed';
        return;
      }
      if(event.data?.name==='izren-map-frame'){
        if(this.worker!==worker)return;
        const p=event.data.pixels;
        if(p!==null && (!(p instanceof Uint8ClampedArray)||p.length!==512*256*4))return;
        mapFrame=p===null?null:new ImageData(p,512,256);
        if(this.frame && this.canvas.width===640 && this.canvas.height===400){
          const ctx=this.canvas.getContext('2d')!;
          ctx.putImageData(this.frame,0,0,64,8,512,256);graphics.draw(ctx);if(mapFrame)ctx.putImageData(mapFrame,64,8);
        }
        this.canvas.dataset.izrenMap=mapFrame?String(event.data.region):'closed';
        return;
      }`],
 ['      context.putImageData(this.frame, 0, 0);',`      context.putImageData(this.frame, 0, 0);
      if(this.canvas.width===640 && this.canvas.height===400)graphics.draw(context);\n      if(mapFrame && this.canvas.width===640 && this.canvas.height===400)context.putImageData(mapFrame,64,8);`]
]);
const ep=join(app,'src/engine.ts');
await cp('native/izren-r6/decode.ts',join(app,'src/izren-decode.ts'));
await writeFile(ep,'import {trackDecoder} from "./izren-decode";\nimport {IzrenGraphics} from "./izren-graphics";\n'+await text(ep));
const swScript=join(app,'scripts/sw.mjs');
await writeFile(swScript,(await text(swScript)).replaceAll('izren-private-shell-','izren-r7-private-shell-'));
const id='izren-r7-dev-'+hash(wasm).slice(0,12)+'-'+Date.now();
await writeFile(join(app,'src/build-info.json'),JSON.stringify({id,revision:'izren-r7',builtAt:new Date().toISOString(),dirty:true,commit:'unknown',audience:'developer'}));
await writeFile(join(app,'index.html'),(await text(join(app,'index.html'))).replaceAll('Izren R1','Izren R7'));
const opts={cwd:app,stdio:'inherit',env:{...process.env,ED4_DEVELOPER_BUILD:'1'}};
execFileSync(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'build'],opts);
execFileSync(process.execPath,['scripts/sw.mjs'],opts);
console.log(id,hash(wasm));


