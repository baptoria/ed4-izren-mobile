"""Apply the R8.3 additions after the R8.2 recipe, in the extracted source only."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
host=next(Path('emulators/native').rglob('host.inc'))
s=host.read_text()
def change(old,new):
    global s
    if s.count(old)!=1:raise ValueError('Unexpected previous host: '+old)
    s=s.replace(old,new)
def native(name):return (root/'native/izren-r83'/name).read_text()
change('static void battle_reset() {',native('fx.inc')+'\n'+native('middle.inc')+'\nstatic void battle_reset() {')
change('has_fx6=EM_ASM_INT({return globalThis.IzrenBattle.reset();});','has_fx6=EM_ASM_INT({return globalThis.IzrenBattle.reset();});\n    fx_reset();')
change('value=fx_select();','value=select_r83_fx();')
change('value>0xe1150004','value>0xe1150005')
change('unsigned cmd=value&0xffff;\n    PhysPt stack=SegPhys(ss)+reg_sp;','''unsigned cmd=value&0xffff;
    PhysPt stack=SegPhys(ss)+reg_sp;
    if(cmd==5) {
        if(EM_ASM_INT({return globalThis.IzrenBattle.ord?1:0;}))
            mem_writew(stack+28,middle_predicate()?1:0);
        return;
    }''')
change('if(motion_slots[1].valid || motion_slots[2].valid) return;',
       'if(motion_slots[1].valid || motion_slots[2].valid) {draw_single_middle(index);return;}')
change('PhysPt fx=p+32+12*slot;', '''PhysPt fx=p+32+12*slot;
    if(mode==2 && mem_readw(fx)==28) {
        EM_ASM({globalThis.IzrenBattle.captureMask(HEAPU8.subarray($0,$0+6144));},fx_coverage[slot]);
    }''')
change('if((value>>16)!=0xe149 || reg_di!=0x5f0a)return;',native('speaker.inc')+'\n    if((value>>16)!=0xe149 || reg_di!=0x5f0a)return;')
change('static void portrait_present(){',native('speaker-match.inc')+'\nstatic void portrait_present(){')
change('visible=portrait_id;', '''visible=(portrait_id!=121 || ((mem_readb(d+0x8820)&2) && matches_speaker_121(d,portrait_ip)))?portrait_id:0;''')
host.write_text(s)
