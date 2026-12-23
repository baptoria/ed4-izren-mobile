// SPDX-License-Identifier: GPL-2.0-only
import '../izren-r5/graphics-worker.js';
import {AudioMixer} from './audio-mixer.js';

const host=new AudioMixer(
    () => globalThis.izrenAssets ?? {},
    file => new FileReaderSync().readAsArrayBuffer(file),
    message => postMessage(message)
);
globalThis.IzrenAudio=host;
self.addEventListener('message',event=>{
    if(event.data?.name==='izren-decoded') {
        event.stopImmediatePropagation();
        host.decoded(event.data);
    }
},true);

