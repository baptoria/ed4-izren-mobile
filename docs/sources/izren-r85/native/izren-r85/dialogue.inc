// SPDX-License-Identifier: GPL-2.0-only
// A 654A command can arm a dialogue with candidate zero. Its speaker can
// still change before the next E149 command while scene and IP stay valid.
static bool glyph_gate;
static unsigned script_prefix(PhysPt d,unsigned ip,Bit8u *out) {
    unsigned n=0;
    while(n<58 && ip+n<0xffff && d+ip+n<0xa0000){
        const Bit8u b=mem_readb(d+ip+n);
        out[n++]=b;
        if(b<=31)break;
    }
    return n;
}
static void dialogue_command(PhysPt d,unsigned seg,unsigned cue) {
    if(!(mem_readb(d+0x8820)&2) ||
       !EM_ASM_INT({return globalThis.izrenAssets && globalThis.izrenAssets.speakerCues?1:0;}))return;
    glyph_gate=false;
    portrait_id=0;
    const unsigned ip=mem_readw(d+0x1e92);
    if(ip && d+ip<0xa0000 && d+cue<0xa0000 && mem_readb(d+ip)>31 && mem_readb(d+cue)>31 &&
       !(ip<=0xfffb && d+ip+5<=0xa0000 && mem_readd(d+ip)==0xc3c7aeb8 && !mem_readb(d+ip+4))){
        Bit8u speaker[58],line[58];
        const unsigned ns=script_prefix(d,ip,speaker),nl=script_prefix(d,cue,line);
        portrait_seg=seg;portrait_scene=mem_readw(d+0x12);portrait_ip=ip;
        portrait_id=EM_ASM_INT({return globalThis.izrenGlyphCue($0,HEAPU8.subarray($1,$1+$2),HEAPU8.subarray($3,$3+$4));},portrait_scene,speaker,ns,line,nl);
        glyph_gate=true;
    }
}
