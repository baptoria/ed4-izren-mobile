"""Apply R5 first, then add the verified resident interrupt and audio endpoints."""
from pathlib import Path
import runpy,sys
project=Path(sys.argv[1])
r5=runpy.run_path(str(project/'scripts/patch-izren-r5.py'))
replace,host=r5['replace'],r5['host']
s=host.read_text()
s=replace(s,'#include "pic.h"','#include "pic.h"\n#include "mixer.h"')
s=replace(s,'static Bitu read(', (project/'native/izren-r6/magic.inc').read_text()+'\n'+(project/'native/izren-r6/audio.inc').read_text()+'\nstatic Bitu read(')
s=replace(s,'rgb_register(value);','rgb_register(value); audio_register();')
s=replace(s,'    if (cut_command(value))','    if (value==0xe1330000 || value==0xe1150001) audio_magic(value);\n    audio_command(value);\n    if (cut_command(value))')
host.write_text(s+'\nvoid izren_audio_int69() { izren::audio_interrupt(); }\n')
cpu=r5['r4']['hardware'].parent/'cpu/cpu.cpp'
s=replace(cpu.read_text(),'void CPU_Interrupt(Bitu num,Bitu type,Bitu oldeip) {',
    'extern void izren_audio_int69();\nvoid CPU_Interrupt(Bitu num,Bitu type,Bitu oldeip) {\n if(num==0x69 && (type&CPU_INT_SOFTWARE)) izren_audio_int69();')
cpu.write_text(s)

