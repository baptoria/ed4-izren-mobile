// SPDX-License-Identifier: GPL-2.0-only
static MixerChannel *audio_channel;
static unsigned audio_track, audio_saved_track;
static bool boss_attack_armed[2], restore_pending, was_boss;
static int previous_audio_mode=-1, previous_audio_track=-1;
static bool audio_boss() {
    PhysPt p=shared_candidate;
    return rgb_header(p) && mem_readb(p+12)==1 && mem_readb(p+13)==1 && mem_readb(p+56)!=1;
}
static void audio_mix(Bitu len) {
    static Bit16s stereo[2048];
    while(len) {
        Bitu n=len>1024?1024:len;
        if (!EM_ASM_INT({return globalThis.IzrenAudio.mix(HEAP16,$0>>1,$1);},stereo,n)) {
            audio_channel->AddSilence();return;
        }
        audio_channel->AddSamples_s16(n,stereo);
        len-=n;
    }
}
static void audio_update() {
    PhysPt p=shared_candidate;
    if(!rgb_header(p)) {
        if(previous_audio_mode>=0) {
            EM_ASM({globalThis.IzrenAudio.reset();});
            previous_audio_mode=-1;audio_track=audio_saved_track=0;
            restore_pending=false;was_boss=false;
        }
        return;
    }
    if(restore_pending) {
        audio_track=audio_saved_track;audio_saved_track=0;restore_pending=false;
    }
    bool boss=audio_boss();
    if(!boss && was_boss) {
        boss_attack_armed[0]=boss_attack_armed[1]=false;
        EM_ASM({globalThis.IzrenAudio.endBoss();});
    }
    was_boss=boss;
    unsigned seg=mem_readw(p+28);
    int mode=0; // legacy DOS PCM
    unsigned track=audio_track;
    if(seg>=0x1000 && seg<=0x9fff) {
        unsigned base=seg<<4, flags=mem_readb(base+0xf807);
        bool enabled=(mem_readb(base+0x14)&2)!=0;
        if(!enabled || (flags&8)) mode=2;
        else if(boss) {mode=mem_readb(p+14)==0?3:2;track=0;}
        else if(flags&4) mode=1;
    }
    if(mode==previous_audio_mode && int(track)==previous_audio_track) return;
    previous_audio_mode=mode;previous_audio_track=track;
    EM_ASM({globalThis.IzrenAudio.select($0,$1);},mode,track);
}
static void audio_tick(Bitu) {
    audio_update();
    PIC_AddEvent(audio_tick,10.0f);
}
static void audio_register() {
    if(!audio_channel) audio_channel=MIXER_AddChannel(audio_mix,22050,"IZREN");
    audio_channel->Enable(true);
    PIC_RemoveEvents(audio_tick);
    previous_audio_mode=-1;
    spell_action[0]=spell_action[1]=0;
    boss_attack_armed[0]=boss_attack_armed[1]=false;
    audio_tick(0);
}
static void audio_interrupt() {
    if(reg_ax<9 || reg_ax>10) return;
    const Bit32u vector=mem_readd(0x190); // PC validates the INT 64h resident from the INT 69h caller
    if((vector>>16)!=SegValue(cs) || (vector&0xffff)!=0x265 ||
       mem_readd(SegPhys(cs)+0x265)!=0x9cec8b55) return;
    if(restore_pending) {restore_pending=false;audio_saved_track=0;}
    audio_track=reg_ax==9 && reg_bx>=1 && reg_bx<=54 && !audio_boss()?reg_bx:0;
    audio_update();
}
static void audio_command(unsigned value) {
    if(value==0xe1900000) {audio_saved_track=audio_track;restore_pending=false;}
    if(value==0xe1900001) restore_pending=audio_saved_track!=0;
    if((value!=0xe1150001 && value!=0xe1150002) || !audio_boss()) return;
    PhysPt stack=SegPhys(ss)+reg_sp;
    unsigned bx=mem_readw(stack+16);
    if(value==0xe1150001) {
        boss_attack_armed[(bx>>1)&1]=mem_readw(stack+28)==0xd162;
        return;
    }
    unsigned actor=mem_readw(stack),motion=mem_readw(stack+4);
    if(bx!=0xb200 || (actor!=0x6176 && actor!=0x63b6) || motion<0xb200 || motion>0xccff) return;
    unsigned side=mem_readw(SegPhys(ss)+0xb4c)==SegValue(ds)?0:1;
    if(mem_readw(SegPhys(ss)+0xb4c+2*side)!=SegValue(ds) || !boss_attack_armed[side] ||
        mem_readw(SegPhys(ds)+motion)!=0) return;
    boss_attack_armed[side]=false;
    EM_ASM({globalThis.IzrenAudio.attack();});
}

