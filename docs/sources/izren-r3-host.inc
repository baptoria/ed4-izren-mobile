// SPDX-License-Identifier: GPL-2.0-only
// Private R3 research engine. Port numbers and conditions refer to the R2 host hash.
#include "mem.h"
#include "regs.h"
#include <cstdio>
namespace izren {
static unsigned counts[5];
static unsigned command_counts[3];
// A registration candidate is never an enabled renderer. Keep only a
// validated DOS physical address, never a host pointer or guest payload.
static PhysPt shared_candidate;
static unsigned byte_at(unsigned offset) { return mem_readb(SegPhys(ds)+offset); }
static unsigned word_at(unsigned offset) { return mem_readw(SegPhys(ds)+offset); }
static void write_byte(unsigned offset,unsigned value) { mem_writeb(SegPhys(ds)+offset,value); }
struct WarpState { unsigned stage, mode; bool special, restricted; };
static WarpState prepare() {
    unsigned stage=byte_at(0xe039), flags=byte_at(0x43f);
    if (!stage && (flags & 4)) {
        unsigned event=byte_at(0x5d5);
        stage=(event & 0x80) ? 4 : ((event & 8) ? 2 : 1);
        write_byte(0xe039,stage);
    }
    bool special=stage==1 || stage==2;
    unsigned scene=word_at(0x12), location=byte_at(0x435);
    unsigned mode=byte_at(0xe038)&3;
    if (!mode && (flags&32)) {
        mode=(scene==0x4000 && location>=0x32 && location<=0x4b) ? 1 : 1+((byte_at(0x441)>>6)&1);
        write_byte(0xe038,(byte_at(0xe038)&0xfc)|mode);
    }
    special |= mode==1;
    bool restricted=(flags&16)!=0;
    if (restricted) {
        if (scene==0x1035 && (byte_at(0xe038)&8) && byte_at(0x8875) && (byte_at(0x8820)&1)) restricted=false;
        else if (!(byte_at(0x4fd)&1)) special=true;
        else {
            restricted=scene==0x1013 && (location==0x32 || location==0x37);
            if (restricted) {restricted=!(byte_at(0xe038)&4);special |= restricted;}
        }
    }
    return {stage,mode,special,restricted};
}
static unsigned candidate(WarpState s) {
    unsigned id=mem_readb(SegPhys(fs)+reg_si+3);
    if (byte_at(0xe000+id)==1) return 1;
    if (!s.special) return 0;
    if (s.restricted) return id==0x2c;
    if (s.mode==1) return id==0x2e;
    return id==0x2f || (s.stage==2 && id==0x15);
}
static const unsigned quests[]={121,104,106,90,92,69,42,41,93,124};
static unsigned quest_state(unsigned q) {
    return (byte_at(0x8e0+q/2)>>(4*(q%2)))&15;
}
// Native quest refresh (19CE10, 19C5B0), common paths. Defer the
// inventory-scanning quest branches until paired PC fixtures cover them.
static bool refresh_quests() {
    unsigned step=byte_at(0xe03b), area=byte_at(0x8df);
    if(byte_at(0xe037)!=1) for(unsigned q:quests) {
        auto state=quest_state(q);
        if(state==5 || (state==2 && area==q)) return false;
    }
    unsigned a=byte_at(0x8fc), b=byte_at(0x90a)>>4;
    unsigned c=byte_at(0x918)>>4, d=byte_at(0x91a)&15;
    if(step<=3) {
        if((!step && (a&0x30)==0x20 && area==0x39) ||
           (step<=2 && b==2 && area==0x55) ||
           (c==2 && area==0x71) ||
           ((d==5 || (d==2 && area==0x74)) && (byte_at(0x5b3)&2))) return false;
        unsigned bits=byte_at(0xe03c);
        if(!step) {
            bits=0;
            if((byte_at(0x8fd)&3)==2 && (byte_at(0x533)&32)) bits|=1;
            unsigned v=byte_at(0x8ff)&3;
            if((v==1 || v==2) && (byte_at(0x4fa)&4)) bits|=2;
            v=byte_at(0x911)&3;
            if((v==1 || v==2) && (byte_at(0x575)&16)) bits|=4;
        }
        unsigned e=byte_at(0x908);
        if(step<=1 && ((e&0x30)==0x20 || (e>>4)==5) && (byte_at(0x4f7)&2)) bits|=8;
        if(step<=2) write_byte(0xe03a,b==5 ? byte_at(0x975)&1 : 0);
        if(c==5 && (byte_at(0x991)&1)) bits|=16;
        write_byte(0xe03c,bits);
        write_byte(0xe03b,4);
    }
    if(byte_at(0xe037)!=1) {
        mem_writew(SegPhys(ds)+0xe035,0);
        write_byte(0xe037,1);
    }
    return true;
}
static unsigned decision(Bitu port,WarpState s,bool &supported) {
    supported=refresh_quests();
    if (!supported) return port==0xed8 ? 1 : 0x18;
    unsigned mask=word_at(0xe035);
    for(unsigned i=0;i<10;i++) {
        unsigned state=quest_state(quests[i]);
        if(state!=2 && state!=3) mask &= ~(1u<<i);
    }
    if(port==0xed9) {
        unsigned id=mem_readb((word_at(0xf7ce)<<4)+reg_bx+3);
        if(s.special) {
            if(s.restricted) return id==0x2c && !(mask&128) ? 0x17 : 0x18;
            if(s.mode==1) return id==0x2e ? 0x17 : 0x18;
            return id==0x2f || (s.stage==2 && id==0x15) ? 0x17 : 0x18;
        }
        if((mask&128) && (id==5 || id==0x13 || id==0x2c)) return 0x18;
        return id==0x22 && byte_at(0xe03a) && (byte_at(0x90a)>>4)!=5 ? 0x18 : 0x17;
    }
    if(s.special) {
        PhysPt sp=SegPhys(ss)+reg_sp;
        unsigned ip=mem_readw(sp+6), seg=mem_readw(sp+8);
        PhysPt p=(seg<<4)+ip;
        if(ip>3 && seg==word_at(0xf7ce) && mem_readd(p-4)==0xf78c1eff && mem_readw(p)==0x7590) return 1;
    }
    unsigned limits=byte_at(0xe03c), a=byte_at(0x8fc)>>4,b=byte_at(0x8fd)&15;
    if((a==5 || b==5) && !(a==5 && b==2) && !(a==2 && b==5)) limits &= ~1u;
    unsigned fields[]={byte_at(0x8ff)&15,byte_at(0x911)&15,byte_at(0x908)>>4,byte_at(0x918)>>4,byte_at(0x91a)&15};
    for(unsigned i=0;i<5;i++) if(fields[i]==5) limits &= ~(2u<<i);
    return byte_at(0xe034)==1 || (mask&0xff7f) || limits || ((byte_at(0xf807)|byte_at(0xe03e))&1);
}
static Bitu read(Bitu port,Bitu) {
    unsigned value=0;bool supported=true;
    if(port==0xed4) { value=0xffffffff; supported=false; }
    else if(port==0xeda) { value=0; supported=false; }
    else {
        auto s=prepare();
        value=port==0xedb ? candidate(s) : decision(port,s,supported);
    }
    unsigned idx=port==0xed4?0:port-0xed8+1;
    if(counts[idx]++<12) printf("IZREN R3 IN %04x -> %x supported=%d CS=%04x IP=%04x\n",unsigned(port),value,int(supported),unsigned(SegValue(cs)),unsigned(reg_ip));
    return value;
}
static void command(Bitu,Bitu value,Bitu) {
    if (value>=0x10000 && value<=0x9ffc0) {
        const char magic[]="ED4RGB87";
        for(unsigned i=0;i<8;i++) if(mem_readb(value+i)!=magic[i]) return;
        unsigned length=mem_readw(value+10);
        if(mem_readw(value+8)!=3 || (length!=0x40 && length!=0x42)) return;
        shared_candidate=value;
        if(command_counts[0]++<4) printf("IZREN R3 shared candidate=%x size=%u acknowledged=0\n",unsigned(shared_candidate),length);
    } else if ((value&0xfffffffc)==0xe1170000) {
        // No renderer owns shared RAM yet. An unavailable map must end its poll.
        reg_al=0;
        if(command_counts[1]++<8) printf("IZREN R3 map %08x unavailable AL=0\n",unsigned(value));
    } else if(command_counts[2]++<8) {
        printf("IZREN R3 OUT %08x unsupported\n",unsigned(value));
    }
}
static void install() {
    for(auto &count:counts) count=0;
    for(auto &count:command_counts) count=0;
    shared_candidate=0;
    IO_RegisterReadHandler(0xed4,read,IO_MD);
    IO_RegisterWriteHandler(0xed4,command,IO_MD);
    IO_RegisterReadHandler(0xed8,read,IO_MB);
    IO_RegisterReadHandler(0xed9,read,IO_MB);
    IO_RegisterReadHandler(0xeda,read,IO_MW);
    IO_RegisterReadHandler(0xedb,read,IO_MB);
}
}

