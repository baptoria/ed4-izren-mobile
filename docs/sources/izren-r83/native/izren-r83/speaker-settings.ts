import {storageKey} from './app-storage';

export async function validSpeakerTable(file?:Blob):Promise<boolean> {
    if (!file || file.size<18 || file.size>0x20000 || (file.size-8)%10!==0) return false;
    try { return await file.slice(0,8).text()==='E4GLY149'; }
    catch { return false; }
}

type Base={id:string; manifestSha256?:string; createdAt:number};
function key(base:Base) {
    return storageKey('speaker-table:'+base.id+':'+(base.manifestSha256??base.createdAt));
}
export function previouslyChecked(base:Base) {
    try {return localStorage.getItem(key(base))==='1';}
    catch {return false;}
}
export function installSpeakerCheck(getBase:()=>Base,run:(action:()=>Promise<void>)=>Promise<void>,notify:(s:string)=>void) {
    const label=document.createElement('label');
    label.textContent='기존 등록 게임 · 대화 초상 자료 확인';
    const picker=document.createElement('input');
    picker.type='file';
    picker.accept='.dat';
    label.append(picker);
    document.querySelector('#advanced-content')!.append(label);
    let target:Base|undefined;
    picker.onclick=()=>{try{target=getBase();}catch{target=undefined;}};
    picker.onchange=()=>{
        const file=picker.files?.[0],selected=target;
        picker.value='';
        if(!file)return;
        void run(async()=>{
            const base=getBase();
            if(!selected || key(selected)!==key(base))throw Error('게임 프로필을 선택하고 다시 확인해 주세요.');
            if(file.name.toUpperCase()!=='E4GLY149.DAT' || !await validSpeakerTable(file))
                throw Error('현재 게임 폴더의 E4GLY149.DAT 파일을 선택해 주세요.');
            localStorage.setItem(key(base),'1');
            notify('대화 초상 자료를 확인했습니다. 다음 실행부터 적용됩니다.');
        });
    };
}
