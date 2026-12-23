"""Offline extraction of scene classifications and definite portrait choices.
Input is the privately supplied current PC host. Only decision metadata ships.
Requires capstone; no original code or bitmap is included in the launcher.
"""
import argparse, hashlib, json, re, struct, subprocess
from pathlib import Path
from capstone import Cs, CS_ARCH_X86, CS_MODE_32
args=argparse.ArgumentParser()
args.add_argument('host',type=Path);args.add_argument('output',type=Path)
opt=args.parse_args(); data=opt.host.read_bytes()
assert hashlib.sha256(data).hexdigest()=='86adcd603bf79ef98156688c94a6f93d7ea60a27a8b3063710cde55e470070cb'
dec=Cs(CS_ARCH_X86,CS_MODE_32)
from functools import lru_cache
@lru_cache(None)
def instruction(pc):return next(dec.disasm(data[pc:pc+16],pc))
def graph():
    work=[0x152c70]; found={}
    while work:
        addr=work.pop()
        while addr not in found:
            assert 0x152c70<=addr<=0x153cb5
            inst=instruction(addr);found[addr]=inst;addr+=inst.size
            if inst.mnemonic.startswith('j'):
                work.append(int(inst.op_str,16))
                if inst.mnemonic=='jmp':break
            if inst.mnemonic=='ret':break
    return found
# Evaluate the finite 16-bit scene domain. The scene function has only local
# stack values, registers and integer comparisons. Reject any other operand.
aliases={'al':'eax','bl':'ebx','cl':'ecx','dl':'edx'}
regs={'eax','ebx','ecx','edx','esi','edi','ebp','esp'}
def operand(s):
    if s in regs:return s
    if s in aliases:return '('+aliases[s]+'&255)'
    if re.fullmatch(r'0x[0-9a-f]+|[0-9]+',s):return s
    off=re.fullmatch(r'(?:byte|dword) ptr \[esp(?: \+ (0x[0-9a-f]+|[0-9]+))?\]',s)
    if off:return 's['+str(int(off[1] or '0',0))+']'
    raise ValueError(s)
def assign(s,expr):
    if s in aliases:return f'{aliases[s]}=({aliases[s]}&~255)|(({expr})&255);'
    return operand(s)+'=('+expr+')>>>0;'
out=['function group(eax){let ebx=0,ecx=0,edx=0,esi=0,edi=0,ebp=0,esp=0,z=false,c=false,t=0,pc=0x152c70;const s=new Uint32Array(48);while(true)switch(pc){']
for addr,i in sorted(graph().items()):
    op=i.mnemonic;a,*rem=i.op_str.split(', ');b=rem[0] if rem else None
    line=f'case {addr}:'
    if op in ('mov','movzx'):line+=assign(a,operand(b))
    elif op=='lea':
        v=re.fullmatch(r'\[(eax) - (0x[0-9a-f]+|[0-9]+)\]',b);assert v,b
        line+=assign(a,v[1]+'-'+v[2])
    elif op in ('cmp','test'):
        x,y=operand(a),operand(b)
        line+=(f'z=({x}==={y});c=(({x}>>>0)<({y}>>>0));' if op=='cmp' else f'z=(({x}&{y})===0);c=false;')
    elif op in ('and','or','shr'):
        x,y=operand(a),operand(b)
        line+=assign(a,x+{'and':'&','or':'|','shr':'>>>'}[op]+y)+f'z=({x}===0);c=false;'
    elif op in ('setbe','sete'):line+=assign(a,'Number(c||z)' if op=='setbe' else 'Number(z)')
    elif op in ('add','sub'):assert a=='esp'
    elif op=='ret':out.append(line+'return eax;');continue
    elif op.startswith('j'):
        cond={'jmp':'true','je':'z','jne':'!z','ja':'!c&&!z'}[op]
        out.append(line+f'pc=({cond})?{a}:{addr+i.size};break;');continue
    else:raise ValueError(i.mnemonic)
    out.append(line+f'pc={addr+i.size};break;')
out.append('}};console.log(JSON.stringify(Array.from({length:65536},(_,i)=>group(i))));')
groups=json.loads(subprocess.run(['node'],input='\n'.join(out),capture_output=True,text=True,check=True).stdout)
banks=[]; hi=[]
for h in range(256):
    values=groups[256*h:256*h+256]
    if values not in banks:banks.append(values)
    hi.append(banks.index(values))
# A constant leaf may share the epilogue with other arms. Reject lines that
# consult the dialogue, other registers or flags; those need a separate rule.
def constant(address):
    value=None
    for _ in range(20):
        i=instruction(address);op=i.mnemonic;s=i.op_str;address+=i.size
        if op=='mov' and re.fullmatch(r'eax, (?:0x[0-9a-f]+|[0-9]+)',s):value=int(s.split(', ')[1],0)
        elif op=='xor' and s=='eax, eax':value=0
        elif op=='jmp' and s.startswith('0x'):address=int(s,16)
        elif op in ('pop','nop') or (op=='add' and s.startswith('esp,')):pass
        elif op=='ret':return value
        else:break
    return None
import runpy
reduce_lines=runpy.run_path(str(Path(__file__).with_name('r86-line-rules.py')))['reduce_lines']
nodes=[]; node_ids={}
def encode(v):
    if v is None:return -1
    if isinstance(v,int):
        assert 0<=v<256
        return v
    if v in node_ids:return node_ids[v]
    node=[v[0],*(encode(x) for x in v[1:])]
    i=256+len(nodes);nodes.append(node);node_ids[v]=i
    return i
families=[]
for family,(addr,n,start,other) in enumerate([(0x9fa5f0,139,0,None),(0x9fa81c,136,3,73),(0x9faa3c,139,0,None)]):
    jumps=struct.unpack_from('<'+'I'*n,data,addr-0x401800)
    choices=[]
    for i,v in enumerate(jumps):
        target=v-0x400c00
        choice=constant(target)
        if choice is None:choice=reduce_lines(instruction,data,target,i+start,family)
        choices.append(encode(choice))
    fallback=other
    if other is None:
        fallback=reduce_lines(instruction,data,[0x154d00,0,0x155688][family],255,family)
    families.append({'start':start,'other':encode(fallback),'choices':choices})
# Specialize other player-party speaker patterns against the full selector.
# An 18-byte projection can return a result only if every byte it reads is
# available. It may never infer a name from a displayed portrait.
glyph=(opt.host.parent.parent/'E4GLY149.DAT').read_bytes()
chars={glyph[i:i+2]:glyph[i+2:i+10] for i in range(8,len(glyph),10)}
used=sorted(set(groups)-{4,33,78,80,90,114,121})
extra=[]
for name in ['루키어스','마티','엘레노아','알쳄','더글라스','뮤즈','가웨인','라엘','미첼','샤논','아이멜']:
    encoded=name.encode('cp949')
    sig=b''.join(chars[encoded[i:i+2]][4:6] for i in range(0,len(encoded),2)).ljust(18,b'\x55')
    choices={}
    for g in used:
        choice=reduce_lines(instruction,data,0x154900,g,-1,sig)
        if choice is not None:
            id=encode(choice)
            if id!=0:choices[g]=id
    if choices:extra.append({'key':sig.hex(),'groups':choices})
print('additional speaker patterns with proven returns:',len(extra))
opt.output.write_text(json.dumps(dict(hi=hi,banks=banks,families=families,nodes=nodes,extra=extra),separators=(',',':'))+'\n')
print(len(banks),'scene banks;',len(nodes),'byte predicates/choices;', [sum(v>=0 for v in f['choices']) for f in families],'mapped arms')
