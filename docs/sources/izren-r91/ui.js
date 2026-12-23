function release91(){
 const node=id=>document.getElementById(id);
 const msg=document.createElement('output');msg.id='slot-status91';msg.hidden=true;msg.setAttribute('role','status');node('play-area').append(msg);
 const safe=document.createElement('div');safe.id='release-options';
 node('advanced-content').prepend(safe);
 const title=document.createElement('p');title.textContent='게임 안에서 저장한 뒤 저장 완료 표시를 확인하세요. 기기를 바꾸기 전에는 PC 세이브를 내려받아 보관하세요.';safe.append(title);
 for(const id of ['pc-save-export','pc-save-import','backup','restore','recovery-open','izren-replace','storage-open','launcher-update'])safe.append(node(id));
 node('launcher-advanced').textContent='저장 · 복구';
 node('advanced-settings').querySelector('summary').textContent='저장 · 복구 및 업데이트';
 node('game-settings').textContent='프로필 설정';
 node('settings-form').querySelector('h2').textContent='프로필 설정';
 node('play-engine').value='izren-r7';
 node('normal-launch').querySelector('small').textContent='게임 안에서 저장 후 완료 표시를 확인하세요.';
 for(const id of ['recovery-run','keyboard-toggle','fullscreen','immersive-close'])node('play-menu-basic').append(node(id));
 node('recovery-run').textContent='이어하기 복구';
 node('stop').title='게임에서 저장한 파일을 기기에 보관한 뒤 종료합니다.';
 document.body.dataset.buildAudience='public';
}
release91();
