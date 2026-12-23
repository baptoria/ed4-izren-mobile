// E115 retains the action code for each side. This E133 subset has the
// same saved-AL -> sample-ID mapping for every move in the list.
static unsigned spell_action[2];
static void audio_magic(unsigned value) {
    if(!rgb_header(shared_candidate)) return;
    PhysPt stack=SegPhys(ss)+reg_sp;
    if(value==0xe1150001) {
        spell_action[(mem_readw(stack+16)>>1)&1]=mem_readw(stack+28);
        return;
    }
    if(value!=0xe1330000 || mem_readw(SegPhys(ss)+0xb4c)!=SegValue(ds)) return;
    unsigned actor=mem_readw(stack),motion=mem_readw(stack+4);
    if((actor!=0x6176 && actor!=0x6236 && actor!=0x62f6 && actor!=0x63b6) ||
       motion<0xb200 || motion>0xccff) return;
    unsigned a=spell_action[0];
    if(a!=0xd106 && a!=0xd108 && a!=0xd10e && a!=0xd110 &&
       a!=0xd1b7 && a!=0xd11a && a!=0xd11c && !(a>=0xd0cf && a<=0xd0d2)) return;
    const unsigned id=mem_readb(stack+28);
    if(!id || id>117) return;
    int volume=mem_readw(SegPhys(ds)+motion)==0x3ff?20:100;
    if(EM_ASM_INT({return globalThis.IzrenAudio.magic($0,$1);},id,volume))
        mem_writeb(stack+28,0xff);
}

