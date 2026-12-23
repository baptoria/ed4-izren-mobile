// SPDX-License-Identifier: GPL-2.0-only
// All reads use the active DOS data segment. Inspect inventory before committing either latch.
static bool refresh_quests(bool seed=true) {
    const unsigned stage=byte_at(0xe03b),area=byte_at(0x8df);
    const bool initialize=seed && byte_at(0xe037)!=1;
    if(stage>3 && !initialize)return true;
    const bool valid=SegPhys(ds)>=0x5c19 && SegPhys(ds)+0xe03c<0xa0000;
    if(!valid)return false;
    unsigned start=word_at(-0x5c19),size=word_at(-0x5c16);
    bool needs=(stage==0 && (byte_at(0x8fc)&0x30)==0x20 && area==0x39) ||
        (stage<=2 && byte_at(0x90a)>>4==2 && area==0x55) ||
        (stage<=3 && ((byte_at(0x918)>>4==2 && area==0x71) ||
        (((byte_at(0x91a)&15)==5 || ((byte_at(0x91a)&15)==2 && area==0x74)) && (byte_at(0x5b3)&2))));
    if(initialize && (area==121 || area==104 || area==92 || area==93 || area==124) && quest_state(area)==2)needs=true;
    if(!needs)size=0;
    if(size && (size>0x10000-start || SegPhys(ds)+start+size>0xa0000))return false;
    bool items[256]={};
    for(unsigned i=0;i<size;i++)items[byte_at(start+i)]=true;
    if(stage<=3) {
        unsigned flags=byte_at(0xe03c);
        if(stage==0){
            const unsigned q=byte_at(0x8fc),f=byte_at(0x533);
            flags=((q&0x30)==0x20 && area==0x39 && (items[0xbc] || (f&16)))?1:0;
            if((byte_at(0x8fd)&3)==2 && (f&32))flags|=1;
            unsigned v=byte_at(0x8ff)&3;
            if((v==1 || v==2) && (byte_at(0x4fa)&4))flags|=2;
            v=byte_at(0x911)&3;
            if((v==1 || v==2) && (byte_at(0x575)&16))flags|=4;
        }
        unsigned v=byte_at(0x908);
        if(stage<=1 && ((v&0x30)==0x20 || (v>>4)==5) && (byte_at(0x4f7)&2))flags|=8;
        if(stage<=2){
            v=byte_at(0x90a)>>4;
            write_byte(0xe03a,v==5?(byte_at(0x975)&1):(v==2 && area==0x55 && items[0xbc]));
        }
        v=byte_at(0x918)>>4;
        if((v==5 && (byte_at(0x991)&1)) || (v==2 && area==0x71 && items[0xc7]))flags|=16;
        v=byte_at(0x91a)&15;
        if((v==5 || (v==2 && area==0x74)) && (byte_at(0x5b3)&2) && !items[0xd7])flags|=32;
        write_byte(0xe03c,flags);
        write_byte(0xe03b,4);
    }
    if(initialize){
        const unsigned required[]={0xc5,0xc4,0,0,0xc6,0,0,0,0xcc,0xc9};
        unsigned bits=0;
        for(unsigned i=0;i<10;i++){
            unsigned q=quests[i],state=quest_state(q);
            if(state!=5 && !(state==2 && area==q))continue;
            bool owns=required[i] && (state==5?(byte_at(0x920+q)&1)!=0:items[required[i]]);
            switch(i){
                case 2:owns=(byte_at(0x577)&0x14)==4;break;
                case 3:owns=(byte_at(0x535)&128)!=0;break;
                case 5:owns=(byte_at(0x4fa)&16)!=0;break;
                case 6:owns=(byte_at(0x4ff)&64)!=0;break;
                case 7:owns=(byte_at(0x4ff)&32) && !(byte_at(0x4fb)&32);break;
                case 9:owns=owns || (byte_at(0x5b4)&2);break;
            }
            if(owns)bits|=1u<<i;
        }
        mem_writew(SegPhys(ds)+0xe035,bits);
        write_byte(0xe037,1);
    }
    return true;
}
