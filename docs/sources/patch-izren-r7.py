"""Build on R6 in the extracted GPL source tree only."""
from pathlib import Path
import runpy
import sys

project = Path(sys.argv[1])
r6 = runpy.run_path(str(project / 'scripts/patch-izren-r6.py'))
replace, host = r6['replace'], r6['host']
source = host.read_text()
def native(name):
    return (project / 'native' / 'izren-r7' / name).read_text().strip()

source = replace(source, (project/'native/izren-r6/magic.inc').read_text().strip(),
                 native('battle.inc') + '\n' + native('portrait.inc') + '\n' + native('spell.inc'))
source = replace(source, 'spell_action[0]=spell_action[1]=0;', 'portrait_id=0;portrait_present();battle_reset();')
source = replace(source, 'value=0; supported=false;', 'value=fx_select(); supported=value!=0;')
source = replace(source, 'audio_command(value);', 'audio_command(value);\n    battle_command(value);')
source = replace(source, '{rgb_present(); return;}', '{rgb_present(); battle_present(); return;}')
source = replace(source, 'if (cut_command(value))', 'if((value>>16)==0xe149 || value==0xe14b0000 || value==0xe14c0000) portrait_command(value);\n    if(value==0xe14c0000 && cut_owned() && mem_readw(shared_candidate+28)>=0x1000 && mem_readw(shared_candidate+28)<=0x9fff) battle_reset();\n    if (cut_command(value))')
source = replace(source, 'izren::cut_video(surface', 'if(izren::portrait_id || izren::portrait_visible) izren::portrait_present();\n if(izren::shared_candidate && izren::mem_mode_changed()) EM_ASM({globalThis.IzrenBattle.clear();});\n izren::cut_video(surface')
source = replace(source,'static void battle_present()', '''static unsigned presented_mode;
static bool mem_mode_changed() {
    if(!presented_mode) return false;
    if(rgb_header(shared_candidate) && mem_readb(shared_candidate+13)==presented_mode) return false;
    presented_mode=0;
    return true;
}
static void battle_present()''')
source = replace(source,'PhysPt fx=p+32+12*slot;', 'presented_mode=mode;\n    PhysPt fx=p+32+12*slot;')
host.write_text(source)


# Observe only reads by DOS of EFFECT/NNN.EFC. No guest data is changed.
dos = next(Path("emulators/native").rglob("dos_files.cpp"))
s = dos.read_text()
key = "bool DOS_ReadFile(Bit16u entry"
s = replace(s, key, '#include <emscripten.h>\n' + native('efc.inc') + '\n' + key)
key = 'bool ret=Files[handle]->Read(data,&toread);'
s = replace(s, key, '''int effect=efc_number(Files[handle]->GetName());
    Bit32u pos=0;
    bool observe=effect>=0 && Files[handle]->Seek(&pos,DOS_SEEK_CUR);
    ''' + key + '''
    if(observe && ret && toread) EM_ASM({globalThis.IzrenEfc.read($0,$1,HEAPU8.subarray($2,$2+$3));},effect,pos,data,toread);''')
dos.write_text(s)
s = host.read_text()
s = replace(s, 'if(restore_pending) {\n        audio_track', 'if(restore_pending && !EM_ASM_INT({return globalThis.IzrenEfc.playing41()?1:0;})) {\n        audio_track')
s = replace(s, 'void izren_audio_int69() { izren::audio_interrupt(); }', '''bool izren_audio_int69() {
    if(reg_ax!=8) {izren::audio_interrupt(); return false;}
    Bit32u v=mem_readd(0x190);
    if(!izren::audio_channel || (v>>16)!=SegValue(cs) || (v&0xffff)!=0x265 ||
       mem_readd(SegPhys(cs)+0x265)!=0x9cec8b55) return false;
    return EM_ASM_INT({return globalThis.IzrenEfc.play($0);},reg_bx)!=0;
}''')
host.write_text(s)
cpu = r6['cpu']
s = replace(cpu.read_text(),'extern void izren_audio_int69();','extern bool izren_audio_int69();')
cpu.write_text(replace(s,'if(num==0x69 && (type&CPU_INT_SOFTWARE)) izren_audio_int69();',
    'if(num==0x69 && (type&CPU_INT_SOFTWARE) && izren_audio_int69()) {reg_eip=oldeip;return;}'))
