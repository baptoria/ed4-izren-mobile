// SPDX-License-Identifier: GPL-2.0-only
// Included inside the pinned R3 host namespace.
static bool map_m, pending_m;
static unsigned last_m;
// Only the three guest queries used by this edition's chest expressions.
extern "C" EMSCRIPTEN_KEEPALIVE int izren_map_query(unsigned op, unsigned id) {
    if(op==0x61 && id<=0xfff) return (byte_at(0x430+(id>>3))>>(id&7))&1 ? 0xffff:0;
    if(op==0x69 && id<=255) return (byte_at(0x8e0+(id>>1))>>((id&1)*4))&3;
    if(op==0x80 && id<0x2000) return byte_at(id);
    if(op==0x3f && id<=255 && SegPhys(ds)>=0x10000 && SegPhys(ds)<=0x8ffff) {
        unsigned offset=word_at(-0x5c19), length=word_at(-0x5c16);
        if(length>0x10000-offset) return -1;
        for(unsigned i=0;i<length;i++) if(byte_at(offset+i)==id) return 0xffff;
        return 0;
    }
    return -1;
}
static bool map_key(int key, bool down) {
    // Let ordinary keyboard input through when the map does not own it.
    int used=EM_ASM_INT({ return globalThis.IzrenMap ? globalThis.IzrenMap.input($0, !!$1) : 0; },key,down);
    if (key==77) {
        if (down && !map_m && !used) { pending_m=true; last_m=GetTicks(); }
        map_m=down;
    }
    return used;
}
static void map_command(unsigned op) {
    if (!op) {
        if (!pending_m) return; // Guest supplied AL is zero.
        pending_m=false;
        if (GetTicks()-last_m>100 || SegPhys(ds)<0x10000 || SegPhys(ds)>0x8ffff ||
            byte_at(0x8875) || (word_at(0x8870)&1)) return;
    }
    if (op<=1) {
        if (byte_at(0x5fd4) || (shared_candidate && mem_readb(shared_candidate+13))) {reg_al=0;return;}
        unsigned kind=!word_at(0xb662);
        unsigned key=kind ? byte_at(0x19) : word_at(6);
        reg_al=EM_ASM_INT({ return globalThis.IzrenMap.open(FS,$0,$1,$2,_izren_map_query); },word_at(0x12),kind,key);
    } else {
        reg_al=EM_ASM_INT({ return globalThis.IzrenMap.poll($0); },op);
    }
}

