// SPDX-License-Identifier: GPL-2.0-only
import '../izren-r5/graphics-worker.js';
import {AudioMixer} from './audio-mixer.js';
import {BattleLayers} from './battle-worker.js';
import {Portrait} from '../izren-r7/portrait.js';
import {ResidentEffects} from '../izren-r7/efc.js';

const assets=()=>globalThis.izrenAssets??{};
const read=file=>new FileReaderSync().readAsArrayBuffer(file);
globalThis.IzrenPortrait=new Portrait(()=>assets().por,read,(pixels,frame,width,height)=>postMessage(
    {name:'izren-graphics',layer:'portrait',pixels,frame,width,height},pixels?[pixels.buffer]:[]));
globalThis.IzrenEfc=new ResidentEffects(id=>audio.note('resident-effect',{id}));
globalThis.IzrenBattle=new BattleLayers(assets,read,(pixels,frame)=>postMessage(
    {name:'izren-graphics',layer:'battle',pixels,frame},pixels?[pixels.buffer]:[]));
const audio=new AudioMixer(assets,read,message=>postMessage(message));
audio.resident=globalThis.IzrenEfc;
globalThis.IzrenAudio=audio;
self.addEventListener('message',event=>{
    if(event.data?.name==='izren-decoded'){
        event.stopImmediatePropagation();audio.decoded(event.data);
    }
},true);

