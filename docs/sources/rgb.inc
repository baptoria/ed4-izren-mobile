// SPDX-License-Identifier: GPL-2.0-only
// Included in izren namespace, with the current game's validated shared block.
static bool rgb_live;
static unsigned rgb_calls;
static bool rgb_ready() {
    return EM_ASM_INT({return globalThis.IzrenRGB.ready(FS) ? 1 : 0;});
}
static bool rgb_header(PhysPt p) {
    if (p < 0x10000 || p > 0x9ffc0) return false;
    if (mem_readd(p)!=0x52344445 || mem_readd(p+4)!=0x37384247 || mem_readw(p+8)!=3) return false;
    unsigned size=mem_readw(p+10);
    return (size==64 || size==66) && p+size<=0xa0000;
}
static void rgb_clear() {
    if(rgb_live) EM_ASM({globalThis.IzrenRGB.clear();});
    rgb_live=false;
}
static bool rgb_slot(unsigned &slot, unsigned &page) {
    PhysPt p=shared_candidate;
    if(!rgb_header(p) || mem_readb(p+12)!=1 || mem_readb(p+13)!=1) return false;
    page=mem_readw(0x1be);
    if(page!=0xa000 && page!=0xa800) return false;
    if(mem_readw(p+16)==page) slot=16;
    else if(mem_readw(p+20)==page) slot=20;
    else return false;
    return true;
}
static void rgb_present() {
    unsigned slot,page;
    if(!rgb_slot(slot,page)) {rgb_clear();return;}
    const unsigned offset=((page-0xa000)*16+8*80+8)*4;
    if(!vga.mem.linear || offset+(255*80+64)*4>vga.vmemsize) {rgb_clear();return;}
    const unsigned red=vga.dac.rgb[vga.dac.combine[7]].red;
    const unsigned brightness=(red<<2)|(red>>4);
    PhysPt p=shared_candidate;
    rgb_live=EM_ASM_INT({return globalThis.IzrenRGB.present(HEAPU8,$0,$1,$2,$3,$4)?1:0;},
        vga.mem.linear+offset,mem_readw(p+slot+2),mem_readw(p+26),mem_readw(p+24),brightness);
    if(rgb_calls++<4) printf("IZREN R5 RGB frame=%u page=%04x live=%d\n",mem_readw(p+slot+2),page,int(rgb_live));
}
static void rgb_register(PhysPt p) {
    rgb_clear();
    if(!rgb_header(p) || !rgb_ready()) return;
    mem_writeb(p+12,1);
    mem_writeb(p+63,0);
    if(mem_readw(p+10)==66) mem_writeb(p+64,0);
    printf("IZREN R5 RGB registered size=%u\n",mem_readw(p+10));
}


