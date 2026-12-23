// SPDX-License-Identifier: GPL-2.0-only
// E1170000 performs guest maintenance before it polls the M key.
static void map_scene_events() {
    const PhysPt d=SegPhys(ds);
    if(!shared_candidate || SegValue(ds)!=mem_readw(shared_candidate+28) ||
        d<0x10000 || d+0xf807>=0xa0000)return;
    const unsigned scene=word_at(0x12),place=byte_at(0x435);
    const bool event=(byte_at(0x43a)&128)!=0,party=(byte_at(0x4f2)&4)!=0;
    unsigned flag=byte_at(0xf807);
    if((flag&0xc0)!=0x80 && event){
        bool set=party?(scene==0x1002 && place>=100 && place<=120 && (place-100)%5==0)
                      :(scene!=0x1009 || place==5);
        if(set && !(flag&128))write_byte(0xf807,128|(flag&1?flag:(flag|0x41)));
        else if(!set && party && (flag&64))write_byte(0xf807,128|(flag&~0x41u));
    }
    const unsigned latch=byte_at(0xe03e),f=byte_at(0x43e);
    if(latch!=2 && (byte_at(0x531)&64) && !(scene==0x2014 && place==50)){
        if(latch==1){
            if((f&8) || (scene==0x2014 && byte_at(0x19)==8))write_byte(0xe03e,2);
        }else{
            const bool first=!(f&8) && (scene==0x201d || scene==0x2020 || scene==0x201e || scene==0x2025 || !(f&2));
            write_byte(0xe03e,first?1:2);
        }
    }
    refresh_quests(false);
    if((byte_at(0xe03c)&1) && (byte_at(0x8fc)&0x30)==0x30 && !(byte_at(0x8fd)&3))
        write_byte(0xe03c,byte_at(0xe03c)&~1u);
    if(scene==0x9052 && (byte_at(0x902)>>4)==3 && (word_at(0xe035)&32))
        mem_writew(d+0xe035,word_at(0xe035)&~32u);
    flag=byte_at(0xf807);
    if((!event || party) && (flag&0x41)==1 && (byte_at(0x43b)&32))write_byte(0xf807,flag&~1u);
}
