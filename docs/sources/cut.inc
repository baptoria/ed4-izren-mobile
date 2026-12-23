// SPDX-License-Identifier: GPL-2.0-only
// A pending clip can span guest menu/dialog waits without new VGA damage.
static bool cut_ready, cut_running;
static bool cut_owned() {
    return cut_ready && rgb_header(shared_candidate) && mem_readw(shared_candidate+10)==66 &&
           mem_readb(shared_candidate+64)==1;
}
static void cut_tick(Bitu) {
    if(!cut_owned() || mem_readb(shared_candidate+65)==0) {
        EM_ASM({globalThis.IzrenCut.reset();});
        cut_running=false;
        return;
    }
    int state=EM_ASM_INT({return globalThis.IzrenCut.tick($0);},mem_readb(shared_candidate+65));
    mem_writeb(shared_candidate+65,state);
    cut_running=state>0 && state<5;
    if(cut_running) PIC_AddEvent(cut_tick,16);
}
static void cut_register(PhysPt p) {
    PIC_RemoveEvents(cut_tick);
    cut_running=false;
    cut_ready=false;
    if(mem_readw(p+10)!=66) {EM_ASM({globalThis.IzrenCut.reset();});return;}
    cut_ready=EM_ASM_INT({globalThis.IzrenCut.reset();return globalThis.IzrenCut.ready()?1:0;});
    mem_writeb(p+64,cut_ready);
    mem_writeb(p+65,0);
}
static bool cut_command(unsigned value) {
    bool text=(value>>16)==0xe149;
    if(!text && value!=0xe14a0000 && value!=0xe14b0000 && value!=0xe14c0000) return false;
    if(!cut_owned()) return true;
    if(value==0xe14b0000) return true; // separate PC helper flag, not the CUT stop command
    unsigned seg=mem_readw(shared_candidate+28), ip=value&0xffff;
    if(seg<0x1000 || seg>0x9fff) return true;
    PhysPt base=seg<<4;
    if(value==0xe14c0000) {
        PIC_RemoveEvents(cut_tick); cut_running=false;
        EM_ASM({globalThis.IzrenCut.reset();});mem_writeb(shared_candidate+65,0);
        return true;
    }
    Bit8u context[48]={};
    if(text) {
        if(ip<12 || ip>0xffdb || base+ip+36>0xa0000) return true;
        for(unsigned i=0;i<sizeof(context);++i) context[i]=mem_readb(base+ip-12+i);
    }
    int old=mem_readb(shared_candidate+65);
    int state=EM_ASM_INT({return globalThis.IzrenCut.command($0,$1,$2,$3,HEAPU8.subarray($4,$4+48));},
        text,mem_readw(base+18),ip,old,context);
    if(state!=old) mem_writeb(shared_candidate+65,state);
    if(state>0 && state<5 && !cut_running) {
        cut_running=true; PIC_AddEvent(cut_tick,1);
    }
    return true;
}


// PC frame gate for the delayed illustration in scene 401D.
static void cut_video(const Bit8u *surface,unsigned w,unsigned h,unsigned pitch) {
    if(!cut_ready || !shared_candidate || mem_readb(shared_candidate+65)!=5 ||
       !cut_owned() || !surface || w!=640 || h!=400 || pitch<w*4) return;
    unsigned seg=mem_readw(shared_candidate+28);
    if(seg<0x1000 || seg>0x9fff) return;
    PhysPt dsbase=seg<<4;
    if(mem_readw(dsbase+0x12)!=0x401d) return;
    bool dark=true;
    for(unsigned y=12;dark && y<268;y+=8) {
        auto row=reinterpret_cast<const Bit32u*>(surface+y*pitch);
        for(unsigned x=68;x<580;x+=8) if(row[x]&0xfcfcfc) {dark=false;break;}
    }
    if(!dark && (mem_readw(dsbase+0xb668)!=0xc069 || mem_readw(dsbase+0xb682)!=0x136f)) return;
    int state=EM_ASM_INT({return globalThis.IzrenCut.beginDeferred();});
    mem_writeb(shared_candidate+65,state);
    if(state && !cut_running){cut_running=true;PIC_AddEvent(cut_tick,1);}
}
