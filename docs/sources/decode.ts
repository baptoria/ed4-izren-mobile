async function decode(file:Blob) {
  if(!file || file.size>16*1024*1024)throw Error('Ogg 크기 또는 파일 확인 실패');
  // Check this edition's single Vorbis stream and last granule before allocating decoded audio.
  const head=new DataView(await file.slice(0,128).arrayBuffer());
  const tail=new DataView(await file.slice(Math.max(0,file.size-65536)).arrayBuffer());
  const first=27+head.getUint8(26);
  if(head.getUint32(0)!==0x4f676753 || head.getUint8(first)!==1 || head.getUint32(first+1)!==0x766f7262 ||
     head.getUint16(first+5)!==0x6973 || head.getUint8(first+11)!==2 || head.getUint32(first+12,true)!==44100)
     throw Error('지원하지 않는 Ogg Vorbis 스트림');
  let frames=0;
  for(let p=tail.byteLength-27;p>=0;p--){
    if(tail.getUint32(p)!==0x4f676753 || !(tail.getUint8(p+5)&4) ||
       tail.getUint32(p+14,true)!==head.getUint32(14,true))continue;
    frames=Number(tail.getBigUint64(p+6,true));break;
  }
  if(!frames || frames>44100*600)throw Error('Ogg 재생 길이 확인 실패');
  const context=new OfflineAudioContext(2,1,22050);
  const buffer=await context.decodeAudioData(await file.arrayBuffer());
  if(buffer.numberOfChannels!==2 || buffer.sampleRate!==22050 || buffer.length>22050*600)throw Error('디코드 결과 확인 실패');
  const l=buffer.getChannelData(0),r=buffer.getChannelData(1),pcm=new Int16Array(buffer.length*2);
  for(let i=0;i<buffer.length;i++){
    pcm[i*2]=Math.round(Math.max(-1,Math.min(1,l[i]))*32767);
    pcm[i*2+1]=Math.round(Math.max(-1,Math.min(1,r[i]))*32767);
  }
  return pcm;
}
// SPDX-License-Identifier: GPL-2.0-only
// Only one browser decoder per live Worker. Discard obsolete track requests.
export function trackDecoder(worker:Worker, files:Record<string,Blob>, live:()=>boolean) {
  let busy=false;
  let pending:{serial:number;track:number}|undefined;
  let latest=0;
  return async function request(job:{serial:number;track:number}) {
    latest=job.serial;pending=job;
    if(busy)return;
    busy=true;
    try {
      while(pending && live()) {
        const {serial,track}=pending;pending=undefined;
        try {
          const pcm=await decode(files[track]);
          if(!live() || serial!==latest)continue;
          let intro:Int16Array|undefined;
          if(track===47 && files['47-1']) {
            try{intro=await decode(files['47-1']);}catch{ /* PC falls back to the main track. */ }
          }
          if(!live() || serial!==latest)continue;
          worker.postMessage({name:'izren-decoded',serial,track,pcm,intro},intro?[pcm.buffer,intro.buffer]:[pcm.buffer]);
        } catch(e){if(live())worker.postMessage({name:'izren-decoded',serial,track,error:String(e)});}
      }
    } finally {busy=false;}
  };
}

