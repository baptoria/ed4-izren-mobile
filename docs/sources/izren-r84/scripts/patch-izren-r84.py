"""Layer verified current-host changes onto the extracted R8.3 source."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
host=next(Path('emulators/native').rglob('host.inc'))
s=host.read_text()
def change(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
def native(f):return (root/'native/izren-r84'/f).read_text()
a=s.index('static bool refresh_quests()')
b=s.index('static unsigned decision(',a)
s=s[:a]+native('quests.inc')+'\n'+s[b:]
change('static void battle_reset() {',native('actors.inc')+'\nstatic void battle_reset() {')
change('// Outer actors use', '''if(!mem_readb(d+0x6143) && !mem_readb(d+0x6160)) {
            draw_actor_page(index,d);return;
        }
        // Outer actors use''')
change('// Direct lower-bank paths; actor-specific substitutions are left to DOS.', '''
        if((a>=0xd000 && a<=0xd00c) || (specialRange && !(a&1))){
            const PhysPt s=SegPhys(ss);
            const unsigned other=action_bank[1][side];
            const bool replace=other==0xd106 || other==0xd108 || other==0xd10e || other==0xd110 ||
                other==0xd11a || other==0xd11c || (other>=0xd0a9 && other<=0xd0b2) || special;
            if((actor==1 || actor==2) && mem_readb(s+0x6134+side)==3 &&
               !mem_readb(s+0x6160) && !mem_readb(s+0x1bdd) && other!=0xd1b7 &&
               replace && (id==0 || id==38) && EM_ASM_INT({return globalThis.IzrenAudio.bankReady()?1:0;}))
                mem_writeb(stack+28,0xff);
            return;
        }''')
change('if(!id || id>117) return;', '''if(!id){
        if(EM_ASM_INT({return globalThis.IzrenAudio.bankReady()?1:0;}))mem_writeb(stack+28,0xff);
        return;
    }
    if(id>117)return;''')
change('static unsigned decision(',native('map-events.inc')+'\nstatic unsigned decision(')
change('static void map_command(unsigned op) {','static void map_scene_events();\nstatic void map_command(unsigned op) {\n    if(!op)map_scene_events();')
host.write_text(s)
