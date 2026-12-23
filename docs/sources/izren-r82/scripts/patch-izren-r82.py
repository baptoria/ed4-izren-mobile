"""Apply after the R7 recipe in an isolated extracted GPL source tree."""
from pathlib import Path
import sys
project=Path(sys.argv[1])
host=next(Path('emulators/native').rglob('host.inc'))
s=host.read_text()
def change(old,new):
    global s
    if s.count(old)!=1: raise ValueError('unexpected R7 anchor: '+old)
    s=s.replace(old,new)
change('struct OrderedMotion {',(project/'native/izren-r82/tile-restore.inc').read_text()+'\nstruct OrderedMotion {')
change('static void battle_reset() {','static void battle_reset() {\n    restore_actor_tiles();')
change('if(cmd<=1) {','if(cmd==3 || cmd==4)restore_actor_tiles();\n    if(cmd<=1) {')
change('EM_ASM({globalThis.IzrenBattle.select($0,$1,$2,$3,$4,$5,$6);},','if(EM_ASM_INT({return globalThis.IzrenBattle.select($0,$1,$2,$3,$4,$5,$6);},')
change('slot==0?1:2,m.opcode);','slot==0?1:2,m.opcode)) replace_actor_tiles(slot);')
old='if(specialRange || !((a>=0xd08b && a<=0xd08e) || a==0xd061)) return;'
new="""if(a==0xd114) {
            if(id==10 || id==0) {
                if(EM_ASM_INT({return globalThis.IzrenAudio.bankReady()?1:0;}))mem_writeb(stack+28,0xff);
                return;
            }
        } else if(!((a>=0xd08b && a<=0xd08e) || a==0xd061 || (a>=0xd1cc && a<=0xd1cf)))return;"""
change(old,new)
# The PC explicitly consumes these requests when its E133 bank is installed.
change('if(sub!=0 && sub!=5) return;',"""if(sub!=0 && sub!=5) {
                if(EM_ASM_INT({return globalThis.IzrenAudio.bankReady()?1:0;}))mem_writeb(stack+28,0xff);
                return;
            }""")
change('else if(special && a==0xd114 && id==10) return;',"""else if(special && a==0xd114 && id==10) {
            if(EM_ASM_INT({return globalThis.IzrenAudio.bankReady()?1:0;}))mem_writeb(stack+28,0xff);
            return;
        }""")
host.write_text(s)
