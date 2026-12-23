// SPDX-License-Identifier: GPL-2.0-only
// The command owns two persistent latches. The compositor reads a snapshot
// for the draw page, which may differ from the currently displayed VGA page.
static bool priority_latched[3];
static void snapshot_priority(unsigned page, PhysPt d) {
    const unsigned primary = mem_readb(d+0x6161) ? 2 : 1;
    const bool set = mem_readb(d+0x6143) != 0;
    unsigned maximum[3] = {};
    for (unsigned tile=0; tile<192; ++tile) {
        const unsigned flags = mem_readb(d+0x6476+tile);
        for (unsigned slot=1; slot<=2; ++slot) {
            const unsigned bit = 16u << slot;
            if (flags & bit) {
                const unsigned value = bit | (flags & 15);
                if (value > maximum[slot]) maximum[slot] = value;
            }
        }
    }
    if (set) priority_latched[primary] = true;
    for (unsigned slot=1; slot<=2; ++slot) {
        if (!set && !maximum[slot]) priority_latched[slot] = false;
        if (!priority_latched[slot]) maximum[slot] = 0;
    }
    EM_ASM({globalThis.IzrenBattle.setPriority($0,$1,$2);},page,maximum[1],maximum[2]);
}
