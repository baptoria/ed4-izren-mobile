// SPDX-License-Identifier: GPL-2.0-only
static bool matches_speaker_121(PhysPt d,unsigned ip) {
    static const Bit8u name1[] = {0xb3,0xaa,0xbf,0xcd,0xb7,0xb9,0xbd,0xba,0x0};
    static const Bit8u name2[] = {0xc7,0xd8,0xc0,0xfb,0x20,0xb3,0xaa,0xbf,0xcd,0xb7,0xb9,0xbd,0xba,0x0};
    if (!ip) return false;
    for (unsigned i=0;i<2;++i) {
        const Bit8u *name = i ? name2 : name1;
        const unsigned len = i ? sizeof(name2) : sizeof(name1);
        if (ip+len>0x10000 || d+ip+len>0xa0000) continue;
        unsigned j=0;
        while (j<len && mem_readb(d+ip+j)==name[j]) ++j;
        if (j==len) return true;
    }
    return false;
}
