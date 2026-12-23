// SPDX-License-Identifier: GPL-2.0-only
// Only transitions and active clip commands go to the launcher's bounded history.
export function observeCut(player,current){
    let previous='',lastTime=0;
    function record(event,before,after,active,elapsed){
        if(!active)return;
        const at=performance.now(),key=[event,active.id,before,after,Number(!!active.done)].join('/');
        if(key===previous && at-lastTime<1000)return;
        previous=key;lastTime=at;
        postMessage({name:'izren-cut-state',event,clip:active.id,frame:active.index,before,after,
            done:!!active.done,ageMs:Math.round(at-active.begin),workerMs:Math.round(elapsed*100)/100});
    }
    const command=player.command,tick=player.tick;
    player.command=function(text,scene,ip,state,context){
        const old=current(),at=performance.now();
        const next=command.call(this,text,scene,ip,state,context);
        record(text?'cue':'E14A',state,next,current()??old,performance.now()-at);
        return next;
    };
    player.tick=function(state){
        const active=current(),done=active?.done,at=performance.now();
        const next=tick.call(this,state);
        if(active && (active.done!==done || next!==state))record('tick',state,next,active,performance.now()-at);
        return next;
    };
}
