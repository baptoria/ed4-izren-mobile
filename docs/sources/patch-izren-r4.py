"""Apply R4 only in the extracted build tree. Refuse mismatched source anchors."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
hardware=Path('emulators/native/dosbox/src/hardware')
def replace(s,a,b):
    if s.count(a)!=1: raise ValueError('Source anchor mismatch: '+a)
    return s.replace(a,b)
host=(root/'native/izren-r3/host.inc').read_text()
host=replace(host,'#include "regs.h"','#include "regs.h"\n#include <emscripten.h>\n#include "timer.h"')
host=replace(host,'static void command(', (root/'native/izren-r4/map.inc').read_text()+'\nstatic void command(')
start=host.index('        // No renderer owns')
end=host.index('    } else if(command_counts[2]',start)
host=host[:start]+'        map_command(value & 3);\n'+host[end:]
host=replace(host,'    shared_candidate=0;','    shared_candidate=0; pending_m=false; map_m=false;')
(hardware/'host.inc').write_text(host+'\nbool izren_map_key(int k,bool down) {return izren::map_key(k,down);}\n')
kp=hardware/'keyboard.cpp'
key='void KEYBOARD_AddKey(KBD_KEYS keytype,bool pressed) {'
kp.write_text(replace(kp.read_text(),key,'extern bool izren_map_key(int,bool);\n'+key+'\n if(izren_map_key(keytype,pressed)) return;'))

