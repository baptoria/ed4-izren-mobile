// SPDX-License-Identifier: GPL-2.0-only
// E115 reads the guest's PUSHAD frame. Action/motion state belongs to each bank.
struct OrderedMotion {
    unsigned action, offset, opcode, variant;
    bool valid;
};
static OrderedMotion motion_slots[4];
static unsigned action_bank[2][2];
static bool has_fx6;
static int bank_side() {
    for(int i=0;i<2;i++)
        if(mem_readw(SegPhys(ss)+0xb4c+2*i)==SegValue(ds)) return i;
    return -1;
}
static int actor_slot(unsigned actor) {
    if(actor<0x6176 || actor>0x63b6 || (actor-0x6176)%0xc0) return -1;
    return (actor-0x6176)/0xc0;
}
static void battle_reset() {
    memset(motion_slots,0,sizeof(motion_slots));
    memset(action_bank,0,sizeof(action_bank));
    has_fx6=EM_ASM_INT({return globalThis.IzrenBattle.reset();});
}
static void battle_command(unsigned value) {
    if(value<0xe1150000 || value>0xe1150004 || !rgb_header(shared_candidate)) return;
    unsigned cmd=value&0xffff;
    PhysPt stack=SegPhys(ss)+reg_sp;
    unsigned bx=mem_readw(stack+16);
    if(cmd<=1) {
        action_bank[cmd][(bx>>1)&1]=mem_readw(stack+28);
        for(unsigned i=0;i<4;i++) if(!cmd || i==0 || i==3) motion_slots[i].valid=false;
    } else if(cmd==2) {
        int slot=actor_slot(mem_readw(stack)), side=bank_side();
        unsigned si=mem_readw(stack+4);
        if(slot<0 || side<0 || (bx!=0xa000 && bx!=0xb200) || si<bx ||
           si>(bx==0xa000?0xb1ff:0xccff)) return;
        PhysPt m=SegPhys(ds)+si;
        OrderedMotion updated={action_bank[bx==0xb200][side],si-bx,
            unsigned(mem_readw(m))|(unsigned(mem_readb(m+2))<<16),
            unsigned(mem_readb(SegPhys(ss)+0x6166)),true};
        motion_slots[slot]=updated;
    } else if(cmd==3) {
        PhysPt d=SegPhys(ds),p=shared_candidate;
        unsigned page=mem_readw(0x1bc), index=page==mem_readw(p+16)?0:1;
        if(page!=mem_readw(p+16+4*index)) return;
        EM_ASM({globalThis.IzrenBattle.beginPage($0);},index);
        if(mem_readb(p+13)!=1 || !mem_readw(p+18+4*index)) return;
        // Outer actors use the B200 motion bank. Preserve the VGA layer for
        // tile-mask / multi-actor ordering cases not yet reproduced on PC.
        for(unsigned j=0;j<192;j++) if(mem_readb(d+0x6476+j)&0x60) return;
        if(motion_slots[1].valid || motion_slots[2].valid) return;
        unsigned variant=mem_readb(d+0x6166);
        for(unsigned slot=0;slot<=3;slot+=3) {
            unsigned side=(mem_readb(d+0x6136+slot)>>1)&1;
            unsigned spell=action_bank[1][side],base=action_bank[0][side];
            OrderedMotion m=motion_slots[slot];
            unsigned next=mem_readw(d+0x612a+2*slot);
            if(next>0xb202 && next<0xcd00) {
                PhysPt at=(unsigned(mem_readw(d+0xb4c+2*side))<<4)+next-3;
                if(mem_readw(at)==0xff) {
                    OrderedMotion direct={spell,next-3-0xb200,0xffu|(unsigned(mem_readb(at+2))<<16),variant,true};
                    m=direct;
                }
            }
            if(!m.valid || m.action!=spell || m.variant!=variant) continue;
            EM_ASM({globalThis.IzrenBattle.select($0,$1,$2,$3,$4,$5,$6);},
                index,spell,base,m.offset,variant,slot==0?1:2,m.opcode);
        }
    }
}
static void battle_present() {
    PhysPt p=shared_candidate;
    if(!rgb_header(p) || mem_readb(p+12)!=1) {EM_ASM({globalThis.IzrenBattle.clear();});return;}
    unsigned mode=mem_readb(p+13), page=mem_readw(0x1be);
    int slot=mem_readw(p+16)==page?0:mem_readw(p+20)==page?1:-1;
    if(slot<0 || (page!=0xa000 && page!=0xa800) || (mode!=1 && mode!=2)) {
        EM_ASM({globalThis.IzrenBattle.clear();});return;
    }
    PhysPt fx=p+32+12*slot;
    unsigned red=vga.dac.rgb[vga.dac.combine[7]].red;
    EM_ASM({globalThis.IzrenBattle.present($0,$1,$2,$3,$4,$5,$6,$7,$8,$9);},
        mode,slot,(red<<2)|(red>>4),mem_readw(fx),mem_readw(fx+2),mem_readw(fx+4),
        mem_readw(fx+6),mem_readw(fx+8),mem_readw(fx+10),mem_readw(p+18+4*slot));
}
static unsigned fx_select() {
    if(!has_fx6 || !rgb_header(shared_candidate) || mem_readb(shared_candidate+12)!=1) return 0;
    // D1B7 returns selector 6 with a prepared FX bank. Other selectors can
    // modify the guest's tile flags and remain unclaimed.
    return mem_readw(SegPhys(cs)+reg_ax+(reg_bx&2))==0xd1b7?6:0;
}

