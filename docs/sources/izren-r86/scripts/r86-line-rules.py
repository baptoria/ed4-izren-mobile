"""Reduce the three scene switches to data-only byte tests and portrait IDs.
Unknown input, unsupported operations and non-constant output stay unresolved.
No native instructions, guest text or bitmap rows are emitted.
"""
from functools import lru_cache
import re
P='line-pointer'
NAME='speaker-pointer'
U=None
@lru_cache(None)
def boolean(x):
    if isinstance(x,int):return x in (0,1)
    if not isinstance(x,tuple):return False
    return x[0]=='eq' or (x[0] in ('and','or','xor') and boolean(x[1]) and boolean(x[2]))
def simple(op,a,b):
    if a is None or b is None:
        if op=='and' and (a==0 or b==0):return 0
        return U
    if isinstance(a,int) and isinstance(b,int):
        return {'eq':lambda:int(a==b),'and':lambda:a&b,'or':lambda:a|b,'xor':lambda:a^b}[op]()
    if op=='eq' and a==b:return 1
    if op=='eq' and b==1 and boolean(a):return a
    if op=='eq' and b==0 and isinstance(a,tuple) and a[0]=='eq' and a[2]==0 and boolean(a[1]):return a[1]
    if op=='and':
        if a==1 and boolean(b):return b
        if b==1 and boolean(a):return a
    if op=='and':
        if a==0 or b==0:return 0
        if a==255 or a==b:return b
        if b==255:return a
    if op in ('or','xor'):
        if a==0:return b
        if b==0:return a
        if a==b:return a if op=='or' else 0
    return (op,a,b)
def branch(test,yes,no):
    if yes==no:return yes
    if test is None:return U
    if isinstance(test,int):return yes if test else no
    return ('if',test,yes,no)
def four(n):
    if isinstance(n,int):return tuple((n>>(8*k))&255 for k in range(4))
    return (n,0,0,0)
def whole(v):
    return sum(c<<(8*k) for k,c in enumerate(v)) if all(isinstance(c,int) for c in v) else U
def reduce_lines(instruction,data,addr,group,family,name=None):
    decoded=instruction
    r8={'al':'eax','bl':'ebx','cl':'ecx','dl':'edx'}
    unknown=(None,)*4
    budget=[35000]
    def walk(pc,state,z=U,c=U,depth=0):
        if depth>26 or budget[0]<=0:return U
        state=state.copy()
        def address(s):
            return int(s,0)
        def val(s):
            if re.fullmatch(r'0x[0-9a-f]+|[0-9]+',s):return four(int(s,0))
            if s in r8:
                value=state.get(r8[s],unknown)
                return (value[0] if value not in (P,NAME) else None,0,0,0)
            if s.startswith('byte ptr [') or s.startswith('dword ptr ['):
                text=s[s.index('[')+1:-1].split(' + ')
                off=address(text[1]) if len(text)==2 else 0
                width=1 if s.startswith('byte') else 4
                if text[0]=='esp':
                    return tuple(state.get(off+n) for n in range(width))+(0,)*(4-width)
                if state.get(text[0])==NAME and name is not None and 0<=off<=len(name)-width:
                    return tuple(name[off:off+width])+(0,)*(4-width)
                if state.get(text[0])==P and 0<=off<=128-width:
                    return tuple(('line',off+n) for n in range(width))+(0,)*(4-width)
                raise ValueError(s)
            return state.get(s,unknown)
        def put(s,v):
            if s in r8:
                orig=state.get(r8[s],unknown);state[r8[s]]=(v[0],)+orig[1:] if orig not in (P,NAME) else (v[0],None,None,None)
            elif s.startswith(('byte ptr [esp','dword ptr [esp')):
                mo=re.search(r'esp(?: \+ (0x[0-9a-f]+|\d+))?\]',s);off=int(mo[1] or '0',0)
                for k in range(1 if s.startswith('byte') else 4):state[off+k]=v[k]
            elif re.fullmatch('e(ax|bx|cx|dx|bp|si|di)',s):state[s]=v
            else:raise ValueError(s)
        try:
            for _ in range(1600):
                budget[0]-=1
                if budget[0]<0:return U
                i=decoded(pc);op=i.mnemonic;a,*rest=i.op_str.split(', ');b=rest[0] if rest else None
                pc+=i.size
                if op=='ret':return whole(state.get('eax',unknown))
                if op=='push' and a in ('ebx','edi','esi','ebp'):continue
                if op=='sub' and a=='esp':continue
                if op=='nop' or (op=='pop' and a in ('ebx','edi','esi','ebp')) or (op=='add' and a=='esp'):continue
                if op.startswith('j'):
                    jump=re.fullmatch(r'dword ptr \[(e[a-z]{2})\*4 \+ (0x[0-9a-f]+)\]',a)
                    if jump:
                        idx=whole(val(jump[1]));base=int(jump[2],16)
                        if idx is None or idx>=256 or not 0x9f0000<=base<=0xa10000:return U
                        pos=base-0x401800+4*idx
                        target=int.from_bytes(data[pos:pos+4],'little')-0x400c00
                        if not 0x154900<=target<0x19a3a0:return U
                    else:target=int(a,16)
                    if op=='jmp':pc=target;continue
                    if op not in ('je','jne','ja','jb','jbe'):return U
                    cond={'je':z,'jne':simple('eq',z,0),'ja':simple('eq',simple('or',z,c),0),'jb':c,'jbe':simple('or',z,c)}[op]
                    if isinstance(cond,int):
                        if cond:pc=target
                        continue
                    if cond is None:return U
                    return branch(cond,walk(target,state,z,c,depth+1),walk(pc,state,z,c,depth+1))
                if op in ('mov','movzx'):
                    put(a,val(b));continue
                if op in ('sete','setne'):
                    put(a,four(z if op=='sete' else simple('eq',z,0)));continue
                if op=='cmp':
                    x,y=val(a),val(b);z=1
                    for m,n in zip(x,y):z=simple('and',z,simple('eq',m,n))
                    l,h=whole(x),whole(y);c=int(l<h) if l is not None and h is not None else U
                    continue
                if op in ('test','or','and','xor'):
                    v=four(0) if op=='xor' and a==b else tuple(simple('and' if op=='test' else op,m,n) for m,n in zip(val(a),val(b)))
                    if op!='test':put(a,v)
                    c=0;z=1
                    for n in (v[:1] if a in r8 or a.startswith('byte ptr') else v):z=simple('and',z,simple('eq',n,0))
                    continue
                if op=='lea':
                    off=re.fullmatch(r'\[(e[a-z]{2}) - (0x[0-9a-f]+|[0-9]+)\]',b)
                    if not off:return U
                    x=whole(val(off[1]))
                    if x is None:return U
                    put(a,four(x-int(off[2],0)));continue
                if op in ('add','sub'):
                    x,y=whole(val(a)),whole(val(b))
                    if x is None or y is None:return U
                    put(a,four(x+y if op=='add' else x-y));z=int(whole(val(a))==0);c=U;continue
                return U
        except (ValueError,TypeError,IndexError,AttributeError):return U
        return U
    regs={'ebx':P,'esi':four(group)}
    if family==0:regs['ecx']=P
    if name is not None:regs={'eax':four(group),'edx':NAME,'ecx':P}
    return walk(addr,regs)
