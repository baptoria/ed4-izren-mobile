"""Reduce the current PC portrait function to a finite graph of glyph comparisons.
Blocks carry only values used by a successor. No PC addresses or binary bytes ship.
The frozen scene grouping belongs to the R8.6 baseline. Requires Capstone.
"""
from pathlib import Path
import argparse, hashlib, struct, re, json
from functools import lru_cache
from collections import deque
from capstone import Cs, CS_ARCH_X86, CS_MODE_32

parser=argparse.ArgumentParser()
parser.add_argument('host',type=Path)
parser.add_argument('output',type=Path)
opt=parser.parse_args()
data=opt.host.read_bytes()
assert hashlib.sha256(data).hexdigest()=='86adcd603bf79ef98156688c94a6f93d7ea60a27a8b3063710cde55e470070cb'
start,end=0x154900,0x19a3a0
ins=list(Cs(CS_ARCH_X86,CS_MODE_32).disasm(data[start:end],start))
assert ins[-1].address+ins[-1].size==end
starts={start}; tables={}; instructions={i.address:i for i in ins}
for k,i in enumerate(ins):
    if i.mnemonic.startswith('j'):
        starts.add(i.address+i.size)
        if i.op_str.startswith('dword ptr'):
            cond,cmp=ins[k-1],ins[k-2]
            assert cond.mnemonic=='ja' and cmp.mnemonic=='cmp'
            reg,limit=cmp.op_str.split(', ')
            match=re.fullmatch(r'dword ptr \[(\w+)\*4 \+ (0x\w+)\]',i.op_str)
            assert match and match[1]==reg
            size=int(limit,0)+1
            entries=struct.unpack_from('<'+'I'*size,data,int(match[2],16)-0x401800)
            tables[i.address]=[v-0x400c00 for v in entries]
            starts.update(tables[i.address])
        else: starts.add(int(i.op_str,16))
    if i.mnemonic=='ret':starts.add(i.address+i.size)
starts.discard(end)
assert starts<=instructions.keys()
# Expressions model 32-bit integers, not instruction flags. Glyph buffers have
# opaque handles 1 and 2. Registers may hold these handles only by copying.
names=['eax','ebx','ecx','edx','esi','edi','ebp','zero','below','signedLess']
byteRegs=dict(al='eax',bl='ebx',cl='ecx',dl='edx')
def slot(name):return names.index(name)
class Node(tuple):
    __hash__=object.__hash__
    __eq__=object.__eq__
@lru_cache(None)
def node(*items):return Node(items)
def inp(i):return node('in',i)
def expr(op,a,b):
    if isinstance(a,int) and isinstance(b,int):
        if op=='eq':return int(a==b)
        if op=='lt':return int(a<b)
        if op=='ltSigned':return int((a^0x80000000)<(b^0x80000000))
        return {'add':lambda:a+b,'sub':lambda:a-b,'or':lambda:a|b,'xor':lambda:a^b,'and':lambda:a&b,'shl':lambda:a<<b,'shr':lambda:a>>b}[op]()&0xffffffff
    if op=='eq' and a==b:return 1
    if op=='xor' and a==b:return 0
    if op=='and' and (a==0 or b==0):return 0
    if op in ('or','and') and a==b:return a
    if op in ('add','sub','or','xor','shl','shr') and b==0:return a
    if op in ('eq','and','or','xor') and isinstance(a,int):a,b=b,a
    if op=='and' and isinstance(a,tuple) and a[0]=='and' and isinstance(a[2],int) and isinstance(b,int):return expr('and',a[1],a[2]&b)
    if op=='and' and isinstance(a,tuple) and a[0]=='or' and b in (255,0xffffff00):return expr('or',expr('and',a[1],b),expr('and',a[2],b))
    if op=='and' and b==255 and isinstance(a,tuple) and a[0] in ('byte','eq','lt','ltSigned'):return a
    return node(op,a,b)
def block(begin):
    state={}
    def get(i):return state.get(i,inp(i))
    def memarg(s):
        m=re.fullmatch(r'(byte|dword) ptr \[(\w+)(?: \+ (0x[0-9a-f]+|\d+))?\]',s)
        if not m:raise ValueError(s)
        return m[2],int(m[3] or '0',0),1 if m[1]=='byte' else 4
    def value(s):
        if s in names:return get(slot(s))
        if s in byteRegs:return expr('and',get(slot(byteRegs[s])),255)
        if 'ptr [' not in s:return int(s,0)
        base,off,width=memarg(s)
        def byte(k):return get(10+k) if base=='esp' else node('byte',get(slot(base)),k)
        result=byte(off)
        for k in range(1,width):result=expr('or',result,expr('shl',byte(off+k),8*k))
        return result
    def put(s,v):
        if s in names:state[slot(s)]=v
        elif s in byteRegs:put(byteRegs[s],expr('or',expr('and',value(byteRegs[s]),0xffffff00),expr('and',v,255)))
        else:
            base,off,width=memarg(s);assert base=='esp' and off+width<=0x94
            for k in range(width):state[10+off+k]=expr('and',expr('shr',v,8*k),255)
    pc=begin
    while True:
        i=instructions[pc];op=i.mnemonic;args=i.op_str.split(', ');a=args[0];b=args[1] if len(args)>1 else '';pc+=i.size
        if op=='ret':return state,('return',value('eax')),[]
        if op.startswith('j'):
            if i.address in tables:
                return state,('switch',value(a.split('[')[1].split('*')[0])),tables[i.address]
            dest=int(a,16)
            if op=='jmp':return state,('jump',),[dest]
            z,c,l=[get(slot(n)) for n in names[7:10]]
            negate=lambda x:expr('eq',x,0)
            cond={'je':z,'jne':negate(z),'ja':negate(expr('or',c,z)),'jbe':expr('or',c,z),'jg':negate(expr('or',l,z)),'jle':expr('or',l,z)}[op]
            return state,('if',cond),[pc,dest]
        if op in ('push','pop','nop') or (a=='esp' and op in ('add','sub')):pass
        elif op=='lea':
            if b not in ('[esi]','cs:[esi]'):
                m=re.fullmatch(r'\[esi - (\w+)\]',b);assert m
                put(a,expr('sub',value('esi'),int(m[1],0)))
        elif op in ('mov','movzx'):put(a,value(b))
        elif op in ('sete','setb'):put(a,get(slot('zero' if op=='sete' else 'below')))
        else:
            x,y=value(a),value(b)
            narrow=a in byteRegs or a.startswith('byte ptr')
            operation={'test':'and','cmp':'sub'}.get(op,op)
            v=expr(operation,x,y)
            if narrow:v=expr('and',v,255)
            if op not in ('cmp','test'):put(a,v)
            put('zero',expr('eq',x,y) if op=='cmp' else expr('eq',v,0))
            if operation in ('add','sub'):
                put('below',expr('lt',x,y) if operation=='sub' else expr('lt',v,x))
                # jg/jle consume SF xor OF. For subtraction this is exactly x <signed y.
                if operation=='sub':
                    put('signedLess',expr('lt',expr('xor',x,128),expr('xor',y,128)) if narrow else expr('ltSigned',x,y))
                else:put('signedLess',('unsupported-add-sign',))
            else:
                put('below',0);put('signedLess',expr('lt',127 if narrow else 0x7fffffff,v))
        if pc in starts:return state,('jump',),[pc]

blocks={};todo=[start]
while todo:
    p=todo.pop()
    if p in blocks:continue
    blocks[p]=block(p);todo.extend(blocks[p][2])
@lru_cache(None)
def dependencies(v):
    if isinstance(v,int):return frozenset()
    if v[0]=='in':return frozenset([v[1]])
    return frozenset().union(*(dependencies(u) for u in v[1:]))
needed={p:set(dependencies(t[1])) if len(t)>1 else set() for p,(_,t,_) in blocks.items()}
# Most edges are forward; iteration also handles shared backward epilogues.
while True:
    changed=False
    for p in reversed(sorted(blocks)):
        state,term,edges=blocks[p]
        for k in set().union(*(needed[e] for e in edges)):
            req=dependencies(state.get(k,inp(k)))
            if not req<=needed[p]:needed[p].update(req);changed=True
    if not changed:break
# Unsigned compiler temporaries can carry unused high bytes from wide stack
# loads. Track significance across block edges, including narrowed subregisters.
mask32=0xffffffff
def readbits(v,mask,tab):
    if isinstance(v,int) or not mask:return
    op,a,*rest=v
    if op=='in':
        tab[a]=tab.get(a,0)|mask;return
    b=rest[0]
    if op=='byte':readbits(a,mask32,tab);return
    am=bm=mask
    if op=='and' and isinstance(b,int):am &= b
    elif op=='or' and isinstance(b,int):am &= ~b
    elif op=='shl':am=mask>>b;bm=0
    elif op=='shr':am=(mask<<b)&mask32;bm=0
    elif op in ('add','sub'):am=bm=(1<<mask.bit_length())-1
    elif op in ('lt','ltSigned','eq'):am=bm=mask32 if mask&1 else 0
    readbits(a,am,tab);readbits(b,bm,tab)
bits={p:{} for p in blocks};todo={}
for p,(s,t,edges) in blocks.items():
    if len(t)>1:readbits(t[1],1 if t[0]=='if' else mask32,bits[p])
parents={p:[] for p in blocks}
for p,(_,_,ee) in blocks.items():
    for e in ee:parents[e].append(p)
queue=deque(reversed(sorted(blocks)));waiting=set(queue)
while queue:
    p=queue.popleft();waiting.remove(p)
    state,term,edges=blocks[p]
    liveout={}
    for e in edges:
        for k,mask in bits[e].items():liveout[k]=liveout.get(k,0)|mask
    req={}
    for k,mask in liveout.items():readbits(state.get(k,inp(k)),mask,req)
    if any(mask & ~bits[p].get(k,0) for k,mask in req.items()):
        for k,mask in req.items():bits[p][k]=bits[p].get(k,0)|mask
        for parent in parents[p]:
            if parent not in waiting:queue.append(parent);waiting.add(parent)
print('entry live bits',bits[start],flush=True)
needed={p:set(v) for p,v in bits.items()}
assert needed[start]=={0,2,3,61},needed[start]
points=sorted(blocks);index={p:i for i,p in enumerate(points)}
nodes=[];unique={}
def encode(v):
    if isinstance(v,int):return -v-1
    if v in unique:return unique[v]
    assert v[0]!='unsupported-add-sign'
    row=[v[0],*(encode(k) for k in v[1:])]
    n=len(nodes);nodes.append(row);unique[v]=n;return n
steps=[]
for p in points:
    state,term,edges=blocks[p]
    liveOut=set().union(*(needed[e] for e in edges))
    writes=[[k,encode(v)] for k,v in sorted(state.items()) if k in liveOut and v!=inp(k)]
    steps.append([writes,term[0],encode(term[1]) if len(term)>1 else -1,[index[e] for e in edges]])
# Enforce finite execution; no arbitrary graph budget silently truncates a valid arm.
@lru_cache(None)
def longest(p):return 1+max((longest(e) for e in blocks[p][2]),default=0)
limit=longest(start)
base=json.loads(Path('native/izren-r86/scene-choices.json').read_bytes())
opt.output.parent.mkdir(parents=True,exist_ok=True)
opt.output.write_text(json.dumps(dict(hi=base['hi'],banks=base['banks'],limit=limit,nodes=nodes,steps=steps),separators=(',',':'))+'\n')
print('blocks',len(steps),'nodes',len(nodes),'longest route',limit,'switches',len(tables),'switch entries',sum(map(len,tables.values())))
