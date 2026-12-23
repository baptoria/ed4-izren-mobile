// The same queue serializes full DOS snapshots, slot commits and final saves.
let saveTail91=Promise.resolve(), saveTicket91=0, noticeTimer91;
function serial91(fn){
 const next=saveTail91.then(fn);saveTail91=next.catch(()=>{});return next;
}
function report91(label,ok=false){
 const el=document.getElementById('slot-status91');if(!el)return;
 clearTimeout(noticeTimer91);el.hidden=false;el.textContent=label;
 if(ok)noticeTimer91=setTimeout(()=>{el.hidden=true},5500);
}
function checked91({base,files}){
 if(!/^(?:[A-Z0-9_-]{1,8}\/)*SAVE\/ED4_S[0-9]{2}[0-9_]\.$/.test(base))throw Error('저장 경로 오류');
 const a=base+'DAT',b=base+'WRP',cfg=base.slice(0,base.lastIndexOf('/')+1)+'ED4_98.CFG';
 if(!(files[a] instanceof Uint8Array)||!(files[b] instanceof Uint8Array)||files[a].length!==2816||files[b].length!==1326||![69,52,87,80,9,1].every((x,i)=>files[b][i]===x))throw Error('중단 또는 일반 저장 형식 확인 필요');
 const out={[a]:files[a],[b]:files[b]};
 Zc([a,b],[{path:a,action:'overwrite'},{path:b,action:'overwrite'}],out,{});
 if(files[cfg] instanceof Uint8Array&&files[cfg].length===18)out[cfg]=files[cfg];
 return out;
}
function slot91(engine,msg){
 if(P!==engine||!J||re||engine.stopping)return;
 const user=J,token=++saveTicket91;
 if(msg.name==='iz91-warning'){report91('저장 확인 필요 · 저장 후 종료를 눌러 주세요');return}
 report91('기기에 저장 중 · 창을 닫지 마세요');
 if(msg.name==="iz91-writing"){noticeTimer91=setTimeout(()=>{if(token===saveTicket91)report91("저장 파일 확인 중 · 창을 닫지 마세요")},2000);return}
 serial91(async()=>{
  if(P!==engine||J!==user||re)return;
  const incoming=checked91(msg);
  for(let attempt=0;attempt<3;attempt++){
   if(P!==engine||J!==user||re)return;
   try{
    const old=await le(user.id), resources={...old?.resources};
    for(const path in incoming)delete resources[path];
    const keep=path=>!Object.hasOwn(incoming,path);
    const state=ne({...old,profile:user,profileId:user.id,files:{...old?.files,...incoming},resources,tombstones:(old?.tombstones??[]).filter(keep),resourceTombstones:(old?.resourceTombstones??[]).filter(keep),updatedAt:Date.now()});
    const point=xe?await Dr(user,Dt,state,xe.paths,xe.id,'file-checkpoint'):undefined;
    await Ds(user.id,old,state,point);
    xe?.observe(bt(Dt,state));
    if(token===saveTicket91)report91(msg.base.endsWith('S99_.')?'중단 데이터 저장 완료':'게임 저장 완료',true);
    return;
   }catch(err){if(attempt===2)throw err;await new Promise(r=>setTimeout(r,120*(attempt+1)))}
  }
 }).catch(()=>{if(P===engine&&token===saveTicket91)report91('저장 미확인 · 창을 닫지 말고 저장 후 종료를 눌러 주세요')});
}
