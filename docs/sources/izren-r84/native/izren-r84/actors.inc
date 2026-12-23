// SPDX-License-Identifier: GPL-2.0-only
// Capture ownership on E1150003 before substituting any guest tile.
static bool stage_actor(unsigned page,unsigned slot,PhysPt d) {
    const bool middle=slot==1 || slot==2;
    const unsigned side=(mem_readb(d+0x6136+slot)>>1)&1;
    const unsigned base=action_bank[0][side], action=action_bank[!middle][side];
    const unsigned variant=mem_readb(d+0x6166),next=mem_readw(d+0x612a+2*slot);
    const PhysPt bank=mem_readw(d+0xb4c+2*side)<<4;
    OrderedMotion m=motion_slots[slot];
    if(middle) {
        const unsigned primary=mem_readb(d+0x6161)?2:1,flash=mem_readb(d+0x6142);
        const unsigned kind=(slot==primary && flash)?2:
            (slot==1 && mem_readb(d+0x613f) && !mem_readb(d+0x6160)?1:0);
        if(kind){
            if(!m.valid || m.action!=base || m.variant!=variant)return false;
            return EM_ASM_INT({return globalThis.IzrenBattle.selectAlternate($0,$1,$2,$3,$4,$5);},
                page,slot,base,m.variant,kind,kind==2?(flash<3?16:7):0)!=0;
        }
        if(!m.valid || next!=0xa003+m.offset || next>=0xb200 ||
           !bank || bank+next>0xa0000)return false;
        const PhysPt at=bank+next-3;
        if((mem_readw(at)|(unsigned(mem_readb(at+2))<<16))!=m.opcode)return false;
    }else if(next>=0xb203 && next<0xcd00 && bank && bank+next<=0xa0000 && mem_readw(bank+next-3)==255){
        m.action=action;m.offset=next-0xb203;m.opcode=255|(unsigned(mem_readb(bank+next-1))<<16);
        m.variant=variant;m.valid=true;
    }
    if(!m.valid || m.action!=action || m.variant!=variant)return false;
    return EM_ASM_INT({return globalThis.IzrenBattle.selectSlot($0,$1,$2,$3,$4,$5,$6,$7);},
        page,slot,action,base,m.offset,variant,middle?0:(slot==0?1:2),m.opcode)!=0;
}

static void draw_actor_page(unsigned page,PhysPt d) {
    if(SegValue(ds)!=mem_readw(shared_candidate+28) || SegValue(ds)<0x1000 || d+0x6536>0xa0000)return;
    unsigned owned=0;
    for(unsigned slot=0;slot<4;slot++)if(stage_actor(page,slot,d))owned|=1u<<slot;
    if(!owned)return;
    Bit8u flags[192],stencils[512];
    // A packed bit plane for each higher, unclaimed guest slot. Only middle
    // ORD actors test it. The 96-line tile plane begins at renderer line 144.
    static Bit8u covers[4][6144];
    unsigned coverSlots=0;
    for(unsigned i=0;i<192;i++)flags[i]=mem_readb(d+0x6476+i);
    for(unsigned i=0;i<512;i++)stencils[i]=mem_readb(d+0x19dd+i);
    for(unsigned slot=2;slot<4;slot++){
        if((owned&(1u<<slot)) || !(owned&((1u<<slot)-1)&6))continue;
        const unsigned side=mem_readb(d+0x6136+slot)&2;
        const PhysPt bank=(mem_readw(d+0xb4c+side)<<4)+(slot==3?0x5000:0);
        for(unsigned t=0;t<192;t++){
            const unsigned tile=mem_readb(d+0x6176+192*slot+t);
            if(tile==255)continue;
            const PhysPt src=bank+mem_readw(d+0x58ea+2*tile)+0x80;
            if(!bank || src+32>0xa0000){EM_ASM({globalThis.IzrenBattle.beginPage($0);},page);return;}
            if(!(coverSlots&(1u<<slot))){memset(covers[slot],0,6144);coverSlots|=1u<<slot;}
            for(unsigned row=0;row<16;row++)for(unsigned col=0;col<2;col++){
                unsigned at=2*row+col,holes=mem_readb(src+at);
                covers[slot][(t/32*16+row)*64+(t%32)*2+col]=Bit8u(~holes);
            }
        }
    }
    EM_ASM({globalThis.IzrenBattle.commitMasks($0,HEAPU8,$1,$2,$3,$4);},page,flags,stencils,covers,coverSlots);
    for(unsigned slot=0;slot<4;slot++)if(owned&(1u<<slot))replace_actor_tiles(slot);
}
