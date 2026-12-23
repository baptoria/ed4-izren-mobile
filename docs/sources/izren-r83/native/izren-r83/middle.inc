// SPDX-License-Identifier: GPL-2.0-only
// Recognized command operands for the current host's E1150005 predicate.
struct MiddleKey {unsigned action,nextOffset,opcode;};
static const MiddleKey middle_keys[]={
    {0xd164,0xf5a,0xd406},{0xd164,0xf5d,0x9406},{0xd164,0xf60,0x2000ff},
    {0xd164,0xf63,0x1b406},{0xd164,0xf6c,0x140a},{0xd164,0x1008,0x1000ff},
    {0xd164,0x100b,0x1b306},{0xd164,0x1014,0x140a},{0xd164,0x1041,0x1d306},
    {0xd164,0x1044,0x19106},{0xd164,0x1047,0x1800ff},{0xd164,0x104a,0x2a506},
    {0xd164,0x104d,0x2e406},{0xd164,0x1053,0x10207},{0xd17b,0xf30,0x3000e},
    {0xd17b,0xf33,0x3000f},{0xd17b,0xf36,0x30010},{0xd17b,0xf39,0x30011},
    {0xd190,0xf5d,0x1d30c},{0xd190,0xf60,0x1910c},{0xd190,0xf66,0x100ff},
    {0xd190,0xf6c,0x2a50c},{0xd190,0xf6f,0x2e40c},{0xd190,0xf75,0x1020f},
    {0xd1a3,0x1011,0x1000ff},{0xd1a3,0x1014,0x1b30c},{0xd1a3,0x101d,0x140d},
    {0xd1a3,0x104a,0x1d30c},{0xd1a3,0x104d,0x1910c},{0xd1a3,0x1053,0x100ff},
    {0xd1a3,0x1059,0x2a50c},{0xd1a3,0x105c,0x2e40c},{0xd1a3,0x1062,0x1020f},
    {0xd1a3,0x1050,0x100ff},{0xd1a3,0x1056,0x100ff},{0xd190,0xf63,0x100ff},
    {0xd190,0xf69,0x100ff},
};
static bool middle_predicate(){
    if(mem_readb(shared_candidate+13)!=1)return false;
    const PhysPt s=SegPhys(ss);
    for(unsigned slot=1;slot<=2;slot++) {
        if(mem_readb(s+0x613e + slot))continue;
        const unsigned side=(mem_readb(s+0x6136+slot)>>1)&1;
        const unsigned next=mem_readw(s+0x612a+slot*2);
        if(next<0xaf03 || next>0xb1ff)continue;
        const PhysPt at=(mem_readw(s+0xb4c+side*2)<<4)+next-3;
        if(at+3>0xa0000)continue;
        const unsigned opcode=mem_readw(at)|(unsigned(mem_readb(at+2))<<16);
        for(unsigned i=0;i<sizeof(middle_keys)/sizeof(middle_keys[0]);++i)
            if(middle_keys[i].action==action_bank[0][side] && middle_keys[i].nextOffset==next-0xa003 && middle_keys[i].opcode==opcode)
                return true;
    }
    return false;
}

// Only acquire a single drawable middle sprite when no unresolved guest actor
// can cover its pixels. Keep multi-actor and priority-stencil scenes in VGA.
static void draw_single_middle(unsigned page) {
    const PhysPt d=SegPhys(ds);
    const unsigned slot=motion_slots[1].valid?1:2;
    if(motion_slots[3-slot].valid || mem_readb(d+0x6143) || mem_readb(d+0x6160) ||
       mem_readb(d+0x613e + slot))return;
    for(unsigned other=0;other<4;other++)if(other!=slot){
        if(motion_slots[other].valid)return;
        for(unsigned t=0;t<192;t++)if(mem_readb(d+0x6176+192*other+t)!=255)return;
    }
    const unsigned side=(mem_readb(d+0x6136+slot)>>1)&1;
    const unsigned action=action_bank[0][side], variant=mem_readb(d+0x6166);
    const OrderedMotion &m=motion_slots[slot];
    if(m.action!=action || m.variant!=variant ||
        !(action==0xd17b || action==0xd190 || action==0xd1a3))return;
    const unsigned next=mem_readw(d+0x612a+2*slot);
    if(next!=0xa003+m.offset || next>=0xb200)return;
    const PhysPt at=(mem_readw(d+0xb4c+2*side)<<4)+next-3;
    if(at+3>0xa0000 || (mem_readw(at)|(unsigned(mem_readb(at+2))<<16))!=m.opcode)return;
    if(EM_ASM_INT({return globalThis.IzrenBattle.select($0,$1,$1,$2,$3,0,$4);},
                  page,action,m.offset,variant,m.opcode))replace_actor_tiles(slot);
}
