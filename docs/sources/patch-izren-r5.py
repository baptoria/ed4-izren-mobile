"""Apply the verified R4 patch, then attach the separate R5 display host."""
import runpy,sys
from pathlib import Path
project=Path(sys.argv[1])
r4=runpy.run_path(str(project/'scripts/patch-izren-r4.py'))
replace=r4['replace']
host=r4['hardware']/'host.inc'
s=host.read_text()
s=replace(s,'#include "regs.h"','#include "regs.h"\n#include "pic.h"\n#include "vga.h"')
s=replace(s,'static Bitu read(', (project/'native/izren-r5/rgb.inc').read_text()+'\nstatic Bitu read(')
s=replace(s,'value=0xffffffff; supported=false;', 'supported=rgb_ready(); value=supported ? 0x37424752 : 0xffffffff;')
s=replace(s,'    if (value>=0x10000','    if (value==0xffffffff) {rgb_present(); return;}\n    if (value>=0x10000')
s=replace(s,'shared_candidate=value;', 'if(!rgb_header(value)) return;\n        shared_candidate=value; rgb_register(value);')
s=replace(s,'acknowledged=0','registration checked')
s=replace(s,'static Bitu read(', (project/'native/izren-r5/cut.inc').read_text()+'\nstatic Bitu read(')
s=replace(s,'if(mem_readw(p+10)==66) mem_writeb(p+64,0);','cut_register(p);')
s=replace(s,'static void rgb_register(', 'static void cut_register(PhysPt);\nstatic void rgb_register(')
s=replace(s,'if (value==0xffffffff)', 'if (cut_command(value)) return;\n    if (value==0xffffffff)')
host.write_text(s+'\nvoid izren_rgb_video(const Bit8u *surface,Bitu w,Bitu h,Bitu pitch) {izren::cut_video(surface,w,h,pitch);unsigned slot,page; if(izren::rgb_live && !izren::rgb_slot(slot,page)) izren::rgb_clear();}\n')
video=next(Path('emulators/native').rglob('jsdos-main.cpp'))
key='void GFX_EndUpdate(const Bit16u *changedLines) {'
video.write_text(replace(video.read_text(),key,'extern void izren_rgb_video(const Bit8u*,Bitu,Bitu,Bitu);\n'+key+'\n    izren_rgb_video(surface,surfaceWidth,surfaceHeight,surfacePitch);'))


