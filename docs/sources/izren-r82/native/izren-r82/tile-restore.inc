// SPDX-License-Identifier: GPL-2.0-only
// Only take ownership after the worker confirms a renderable ORD replacement.
struct SavedActorTiles {
    Bit8u tiles[192];
    PhysPt address;
    PhysPt shared;
    unsigned segment;
    bool held;
};
static SavedActorTiles saved_tiles[4];
static void restore_actor_tiles() {
    for(unsigned i=0;i<4;i++) {
        SavedActorTiles &s=saved_tiles[i];
        if(!s.held)continue;
        if(s.shared==shared_candidate && rgb_header(s.shared) && mem_readw(s.shared+28)==s.segment) {
            for(unsigned j=0;j<sizeof(s.tiles);j++)mem_writeb(s.address+j,s.tiles[j]);
        }
        s.held=false;
    }
}
static void replace_actor_tiles(unsigned slot) {
    const unsigned seg=SegValue(ds);
    if(slot>3 || seg!=mem_readw(shared_candidate+28) || seg<0x1000)return;
    const PhysPt address=SegPhys(ds)+0x6176+slot*192;
    if(address+192>0xa0000)return;
    SavedActorTiles &s=saved_tiles[slot];
    if(s.held)return;
    s.address=address;s.shared=shared_candidate;s.segment=seg;
    for(unsigned j=0;j<sizeof(s.tiles);j++) {
        s.tiles[j]=mem_readb(address+j);
        mem_writeb(address+j,0xff);
    }
    s.held=true;
}
