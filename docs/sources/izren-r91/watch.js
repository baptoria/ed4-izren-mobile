// R9.1 · DOS save observer. Mounting a bundle is not a game save.
function watchSlots(fs,emit){
 const paths=new Map(), writes=new WeakMap(), pending=new Map(), slots=new Set();
 let quiet=false, seq=0;
 function normal(p){
   if(typeof p!=='string')return '';
   const path=p.replaceAll('\\','/').replace(/^\/home\/web_user\//i,'').replace(/^\.\//,'').toUpperCase();
   return /^(?:[A-Z0-9_-]{1,8}\/)*SAVE\/(?:ED4_S[0-9]{2}[0-9_]\.(?:DAT|WRP)|ED4_98\.CFG)$/.test(path)?path:'';
 }
 function mark(p){
   const key=normal(p);if(!key)return;
   paths.set(key,p);
   if(key.endsWith('.CFG'))return;
   const base=key.slice(0,-3);slots.add(base);
   if(!pending.has(base))emit({name:"iz91-writing"});
   pending.set(base,(pending.get(base)||0)|(key.endsWith('.DAT')?1:2));
 }
 function read(k){
   let path=paths.get(k);
   if(!path)return;
   const size=fs.stat(path).size;
   if(size<=0||size>65536)throw Error('slot length');
   return fs.readFile(path).slice();
 }
 function deliver(){
   if(quiet)return;
   quiet=true;
   try{
     for(const [base,mask] of pending){
       if(mask!==3)continue;
       const files={};
       for(const k of [base+'DAT',base+'WRP']) files[k]=read(k);
       const cfg=base.slice(0,base.lastIndexOf('/')+1)+'ED4_98.CFG';
       try{const c=read(cfg);if(c)files[cfg]=c}catch{}
       emit({name:'iz91-slot',base,files,seq:++seq});
       pending.delete(base);
     }
   }finally{quiet=false}
 }
 function observe(fn){try{fn()}catch{try{emit({name:'iz91-warning'})}catch{}}}
 const write=fs.write,close=fs.close,rename=fs.rename;
 fs.write=function(stream,...args){
   const count=write.call(this,stream,...args);
   if(!quiet&&count>0)observe(()=>{if(normal(stream.path))writes.set(stream,stream.path)});
   return count;
 };
 fs.close=function(stream){
   const path=writes.get(stream),result=close.call(this,stream);
   if(!quiet&&path){writes.delete(stream);observe(()=>{mark(path);deliver()})}
   return result;
 };
 fs.rename=function(a,b,...args){
   const result=rename.call(this,a,b,...args);
   if(!quiet&&normal(b))observe(()=>{mark(b);deliver()});
   return result;
 };
 return {
  flush(){observe(deliver)},
  capture(list){
   if(pending.size||fs.streams.some(s=>s&&writes.has(s)))throw Error('저장 파일 작성 중입니다. 잠시 뒤 다시 시도하세요.');
   const actual=new Map(list.map(p=>[p.toUpperCase(),'/home/web_user/'+p])), pairs=[];
   quiet=true;
   try{
    for(const base of slots){
     if(!actual.has(base+'DAT'))continue;
     const files={};
     for(const key of [base+'DAT',base+'WRP']){
       if(!actual.has(key))throw Error('WRP 확인 대기');
       paths.set(key,actual.get(key));files[key]=read(key);
     }
     pairs.push({base,files});
    }
    return pairs;
   }finally{quiet=false}
  }
 };
}
let slotWatch91;
