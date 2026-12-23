// SPDX-License-Identifier: GPL-2.0-only
static void audio_magic(unsigned value) {
    if(value!=0xe1330000 || !rgb_header(shared_candidate)) return;
    int side=bank_side();
    PhysPt stack=SegPhys(ss)+reg_sp;
    int actor=actor_slot(mem_readw(stack));
    unsigned si=mem_readw(stack+4);
    if(side<0 || actor<0 || si<0xa000 || si>0xccff) return;
    bool upper=si>=0xb200;
    unsigned a=action_bank[upper][side], kind=mem_readw(SegPhys(ss)+0x605e);
    bool special=side && mem_readb(SegPhys(ss)+0x6135)==3 &&
        ((kind==20 && action_bank[1][1]==0xd0e2) ||
         (kind>=21 && kind<=29 && action_bank[1][1]==0xd0a8+kind));
    bool specialRange=side && kind>=10 && kind<=29 && a>=0xd12a && a<=0xd142;
    unsigned id=mem_readb(stack+28);
    if(upper) {
        bool common=a==0xd106 || a==0xd108 || a==0xd10e || a==0xd110 || a==0xd1b7 ||
            a==0xd11a || a==0xd11c || (a>=0xd0cf && a<=0xd0d2) || (a>=0xd0a9 && a<=0xd0b2);
        if(!common && !special && !specialRange) return;
        if(specialRange && !special) return;
        if((a==0xd0aa || (special && kind==21)) && (id==56 || id==57))
            id=special && kind==25 && mem_readw(SegPhys(ds)+si)==0x3ff?1:53;
        else if(special && kind==25 && id==53 && mem_readw(SegPhys(ds)+si)==0x3ff) id=1;
        else if(special && kind==20 && id==90) {
            unsigned sub=mem_readb(SegPhys(ds)+si+3);
            if(sub!=0 && sub!=5) return;
            id=sub==0?47:54;
        } else if(special && a==0xd114 && id==10) return;
    } else {
        // Direct lower-bank paths; actor-specific substitutions are left to DOS.
        if(specialRange || !((a>=0xd08b && a<=0xd08e) || a==0xd061)) return;
    }
    if(!id || id>117) return;
    unsigned volume=mem_readw(SegPhys(ds)+si)==0x3ff?20:100;
    if(EM_ASM_INT({return globalThis.IzrenAudio.magic($0,$1);},id,volume)) mem_writeb(stack+28,0xff);
}

