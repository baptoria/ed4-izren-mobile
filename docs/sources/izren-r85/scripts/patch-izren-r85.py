from pathlib import Path
import sys
root = Path(sys.argv[1])
host = next(Path('emulators/native').rglob('host.inc'))
s = host.read_text()
def change(old, new):
    global s
    if s.count(old) != 1:
        raise ValueError('Unexpected R8.4 host: ' + old)
    s = s.replace(old, new)

change('static bool stage_actor(', (root/'native/izren-r85/priority.inc').read_text()+'\nstatic bool stage_actor(')
change('unsigned owned=0;', 'snapshot_priority(page,d);\n    unsigned owned=0;')
change('slot==primary && flash','slot==primary && (flash || priority_latched[slot])')
change('kind==2?(flash<3?16:7):0','kind==2 && flash?(flash<3?16:7):0')
change('static void battle_reset() {','static void battle_reset() {\n    memset(priority_latched,0,sizeof(priority_latched));')
start = s.index('if(!mem_readb(d+0x6143) && !mem_readb(d+0x6160)) {')
end = s.index('\n    }\n}\nstatic unsigned presented_mode;', start)
s = s[:start] + 'draw_actor_page(index,d);' + s[end:]
change('static void portrait_present(){',(root/'native/izren-r85/dialogue.inc').read_text()+'\nstatic void portrait_present(){')
change('static void portrait_present(){','static bool portrait_frame_dirty;\nstatic void portrait_present(){\n    if(glyph_gate && !portrait_frame_dirty)return;')
change('if(portrait_id && rgb_header(', 'if((portrait_id || glyph_gate) && rgb_header(')
change('visible=(portrait_id!=121 || ((mem_readb(d+0x8820)&2) && matches_speaker_121(d,portrait_ip)))?portrait_id:0;',
       'visible=(glyph_gate && (mem_readb(d+0x8820)&2) && matches_speaker_121(d,portrait_ip))?121:portrait_id;')
a=s.index('const PhysPt d = seg << 4;',s.index('if ((value >> 16) == 0xe149 && reg_di == 0x654a)'))
b=s.index('portrait_present();',a)
s=s[:a]+'portrait_frame_dirty=true;dialogue_command(seg<<4,seg,value&0xffff);\n        '+s[b:]
change('portrait_id=0;portrait_present();return;', '''if(value==0xe14b0000 && glyph_gate){
            glyph_gate=false;portrait_id=0;return;
        }
        glyph_gate=false;portrait_id=0;portrait_present();return;''')
change('portrait_id=0;portrait_present();battle_reset();', 'glyph_gate=false;portrait_id=0;portrait_present();battle_reset();')
change('unsigned ip=value&0xffff,scene=mem_readw(d+0x12);','glyph_gate=false;\n    unsigned ip=value&0xffff,scene=mem_readw(d+0x12);')
change('if(izren::portrait_id || izren::portrait_visible)', 'if(izren::glyph_gate || izren::portrait_id || izren::portrait_visible)')
# Re-evaluate the composed portrait on a real VGA redraw or a new command.
# E14B clears eligibility; unchanged VGA pixels persist until the next redraw.
change('if(izren::glyph_gate || izren::portrait_id || izren::portrait_visible) izren::portrait_present();',
       'if(izren::portrait_frame_dirty && (izren::glyph_gate || izren::portrait_id || izren::portrait_visible)) izren::portrait_present(); izren::portrait_frame_dirty=false;')
change('void izren_rgb_video(const Bit8u *surface,Bitu w,Bitu h,Bitu pitch) {',
       'void izren_rgb_video(const Bit8u *surface,Bitu w,Bitu h,Bitu pitch,bool dirty) {izren::portrait_frame_dirty=dirty;')
video=next(Path('emulators/native').rglob('jsdos-main.cpp'))
v=video.read_text()
for old,new in [('void izren_rgb_video(const Bit8u*,Bitu,Bitu,Bitu);','void izren_rgb_video(const Bit8u*,Bitu,Bitu,Bitu,bool);'),('izren_rgb_video(surface,surfaceWidth,surfaceHeight,surfacePitch);','izren_rgb_video(surface,surfaceWidth,surfaceHeight,surfacePitch,surfaceUpdating && changedLines && changedLines[0]<surfaceHeight);')]:
    assert v.count(old)==1,old
    v=v.replace(old,new)
video.write_text(v)
change('presented_mode=mode;', '''presented_mode=mode;
    if(mode==2 || !mem_readw(p+18+4*slot))memset(priority_latched,0,sizeof(priority_latched));''')
change('for(unsigned slot=0;slot<4;slot++)if(owned&(1u<<slot))replace_actor_tiles(slot);','''for(unsigned slot=0;slot<4;slot++) {
        if(!(owned&(1u<<slot)))continue;
        replace_actor_tiles(slot);
        if(slot==0 || slot==3){
            // PC 19BE23..19BE7C: retire only this outer slot's six-byte
            // descriptor after its replacement row and crop are available.
            const PhysPt fx=shared_candidate+32+12*page+(slot==3?6:0);
            mem_writew(fx,0);mem_writew(fx+2,0);mem_writew(fx+4,0);
        }
    }''')
host.write_text(s)
