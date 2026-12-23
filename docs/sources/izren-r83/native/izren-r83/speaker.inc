// SPDX-License-Identifier: GPL-2.0-only
    if ((value >> 16) == 0xe149 && reg_di == 0x654a) {
        const PhysPt d = seg << 4;
        if (!(mem_readb(d + 0x8820) & 2)) return;
        if (!EM_ASM_INT({return globalThis.izrenAssets && globalThis.izrenAssets.speakerCues ? 1 : 0;})) return;
        const unsigned ip = mem_readw(d + 0x1e92);
        const unsigned cue = value & 0xffff;
        portrait_id = 0;
        if (d + cue < 0xa0000 && mem_readb(d + cue) > 0x1f &&
            matches_speaker_121(d,ip)) {
            portrait_id = 121;
            portrait_scene = mem_readw(d + 0x12);
            portrait_ip = ip;
            portrait_seg = seg;
        }
        portrait_present();
        return;
    }
