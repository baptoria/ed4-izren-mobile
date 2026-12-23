// SPDX-License-Identifier: GPL-2.0-only
// Guest tile masks use 1 for transparent; the PC coverage uses 1 for occupied.
static Bit8u fx_coverage[2][96*64];
static bool fx_active[2][2];
static bool fx28_ready;
static bool fx_window(unsigned f) { return f<14 || (f>=16 && f<28); }

static void fx_reset() {
    memset(fx_active,0,sizeof(fx_active));
    memset(fx_coverage,0,sizeof(fx_coverage));
    fx28_ready=EM_ASM_INT({return globalThis.IzrenBattle.has28();});
}

static void make_coverage(PhysPt d,unsigned page,bool other_effect) {
    Bit8u *mask=fx_coverage[page];
    memset(mask,0,sizeof(fx_coverage[0]));
    const unsigned primary=mem_readb(d+0x6161)?2:1;
    for(unsigned slot=1;slot<=(other_effect?2u:3u);slot++) {
        const unsigned side=mem_readb(d+0x6136+slot)&2;
        const PhysPt bank=(mem_readw(d+0xb4c+side)<<4)+(slot==3?0x5000:0);
        if(!bank || bank>=0xa0000)continue;
        for(unsigned t=0;t<192;t++) {
            const unsigned tile=mem_readb(d+0x6176+192*slot+t);
            if(tile==255)continue;
            const PhysPt src=bank+mem_readw(d+0x58ea+2*tile)+0x80;
            if(src+32>0xa0000)continue;
            const unsigned flags=mem_readb(d+0x6476+t);
            const bool priority=(flags&(0x10<<slot)) &&
                !(slot==primary && mem_readb(d+0x6142));
            const PhysPt stencil=d+0x19dd+(flags&15)*32;
            const unsigned start=(t/32)*16*64+(t%32)*2;
            for(unsigned row=0;row<16;row++)for(unsigned col=0;col<2;col++) {
                unsigned at=2*row+col;
                unsigned holes=mem_readb(src+at);
                if(priority)holes|=mem_readb(stencil+at);
                mask[start+64*row+col]|=Bit8u(~holes);
            }
        }
    }
}

static unsigned select_r83_fx() {
    if(!has_fx6 || !rgb_header(shared_candidate) || mem_readb(shared_candidate+12)!=1)return 0;
    const PhysPt args=SegPhys(cs)+reg_ax;
    const unsigned key=mem_readw(args+(reg_bx&2));
    const unsigned seg=SegValue(ds);
    const unsigned draw_page=mem_readw(0x1bc);
    if(!fx28_ready || seg!=mem_readw(shared_candidate+28) || seg<0x1000 ||
       (seg<<4)+0x6d76>0xa0000 || (draw_page!=0xa000 && draw_page!=0xa800))
        return key==0xd1b7?6:0;
    const PhysPt d=SegPhys(ds);
    const unsigned side=reg_bp!=0, page=draw_page==0xa800;
    const bool active=key==0xd11c && fx_window(mem_readw(args+14+2*side));
    if(active!=fx_active[page][side]) {
        for(unsigned t=0;t<192;t++)if(mem_readb(d+(side?0x63b6:0x6176)+t)!=255)
            mem_writeb(d+0x6cb6+t,0);
        fx_active[page][side]=active;
    }
    if(!active)return key==0xd1b7?6:0;
    if(!side) {
        const unsigned other=mem_readw(args+(mem_readb(d+0x6139)&2));
        make_coverage(d,draw_page!=mem_readw(shared_candidate+16),
            other==0xd1b7 || (other==0xd11c && fx_window(mem_readw(args+16))));
    }
    return 28;
}
