// SPDX-License-Identifier: GPL-2.0-only
// Fingerprints of the current PC host's nine explicit script cues. Game bytes
// are read in guest memory, never embedded in the launcher or exported.
struct PortraitCue { unsigned group,id,back,length,crc; };
static const PortraitCue portraits[]={
    {2,12,2,21,0x9a83818c},{3,29,2,48,0x7c53563c},{3,13,2,41,0xfebd68b5},
    {3,29,2,137,0x2e5f53d4},{3,29,76,137,0x2e5f53d4},{3,29,2,42,0x4fcac5c8},
    {3,29,2,66,0xc7aab267},{3,29,2,31,0xba6b145e},{3,29,2,39,0x772a80ec}
};
static unsigned portrait_id,portrait_scene,portrait_ip,portrait_seg,portrait_visible;
static void portrait_present(){
    unsigned visible=0;
    if(portrait_id && rgb_header(shared_candidate) && mem_readw(shared_candidate+28)==portrait_seg){
        PhysPt d=portrait_seg<<4;
        unsigned buffer=unsigned(mem_readw(d+0xb40))<<4;
        if(buffer>=0x2af8 && buffer<=0x9e000 && !(mem_readb(d+0xf807)&0x20) &&
           ((mem_readb(d+0x8820)&1) || mem_readb(shared_candidate+62)) &&
           mem_readw(d+0x12)==portrait_scene && mem_readw(d+0x1e92)==portrait_ip)
            visible=portrait_id;
    }
    if(visible!=portrait_visible) {
        portrait_visible=visible;
        EM_ASM({globalThis.IzrenPortrait.show($0);},visible);
    }
}
static void portrait_command(unsigned value){
    if(!rgb_header(shared_candidate))return;
    unsigned seg=mem_readw(shared_candidate+28);
    if(seg<0x1000 || seg>0x9fff)return;
    if(value==0xe14b0000 || value==0xe14c0000 || value==shared_candidate){
        portrait_id=0;portrait_present();return;
    }
    if((value>>16)!=0xe149 || reg_di!=0x5f0a)return;
    PhysPt d=seg<<4;
    if(mem_readb(d+0x8820)&2)return; // different glyph/signature family
    unsigned ip=value&0xffff,scene=mem_readw(d+0x12);
    portrait_id=0;
    if(mem_readb(d+ip)>0x1f){
        unsigned group=scene==0x604b?2:(scene==0x3c || scene==0x3053 || scene==0x4033 || scene==0x604a)?3:0;
        for(unsigned i=0;i<sizeof(portraits)/sizeof(portraits[0]);i++){
            const PortraitCue &c=portraits[i];
            if(group!=c.group || ip<c.back || ip-c.back+c.length>0x10000 || d+ip-c.back+c.length>0xa0000)continue;
            unsigned crc=~0u;
            for(unsigned j=0;j<c.length;j++){
                crc^=mem_readb(d+ip-c.back+j);
                for(unsigned bit=0;bit<8;bit++)crc=(crc>>1)^((0u-(crc&1))&0xedb88320u);
            }
            if(~crc!=c.crc)continue;
            portrait_id=c.id;portrait_scene=scene;portrait_ip=mem_readw(d+0x1e92);portrait_seg=seg;break;
        }
    }
    portrait_present();
}

