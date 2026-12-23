"""Python 3.10+, Node 22+. Run without flags for a read-only check."""
from pathlib import Path
import hashlib,json,sys,re,datetime,subprocess,zipfile,io
root=Path(__file__).resolve().parents[1]
d=root/'docs'
def js(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,s):p.write_bytes(s.encode('utf8'))
mp=d/'build-manifest.json';sw=d/'sw.js'
m=json.loads(mp.read_text(encoding='utf8'));b=m['build'];files=m['files']
assert b['audience']=='public' and (d/'.nojekyll').is_file()
launcher=next(d.glob('assets/launcher-update*.js'))
if len(sys.argv)>1:
 if len(sys.argv)!=3 or sys.argv[1]!='--refresh' or not re.fullmatch(r'[a-z0-9-]{2,45}',sys.argv[2]):sys.exit('usage: python tools/check.py --refresh v100rc2')
 now=datetime.datetime.now(datetime.timezone.utc)
 rev='izren-pages-'+sys.argv[2]
 t=launcher.read_text(encoding='utf8')
 for key,v in dict(id=rev+'-'+str(int(now.timestamp()*1000)),revision=rev,builtAt=now.isoformat(timespec='milliseconds').replace('+00:00','Z')).items():
  assert js(b[key]) in t
  t=t.replace(js(b[key]),js(v));b[key]=v
 write(launcher,t)
 for f in files:
  p=d/f['path']
  if p.suffix=='.html':Path(str(p)+'.txt').write_bytes(p.read_bytes())
  f.update(bytes=p.stat().st_size,sha256=sha(p))
 lines=sw.read_text(encoding='utf8').splitlines()
 lines[0]='const BUILD='+js(b)+';';lines[1]='const FILES='+js(files)+';';lines[2]='const URLS='+js(['./'+f['path'] for f in files])+';'
 lines[4]="const CACHE=PREFIX+'"+hashlib.sha256(js(files).encode()).hexdigest()[:16]+"';"
 write(sw,'\n'.join(lines)+'\n');m['swSha256']=sha(sw);write(mp,js(m))
assert sha(sw)==m['swSha256'] and b['id'] in launcher.read_text(encoding='utf8')
for f in files:
 p=d/f['path'];assert p.is_file() and sha(p)==f['sha256'] and p.stat().st_size==f['bytes'],p
 if p.suffix=='.html':assert p.read_bytes()==Path(str(p)+'.txt').read_bytes()
for p in [*d.glob('assets/*.js'),sw,*d.glob('*.html')]:
 s=p.read_text(encoding='utf8')
 assert not re.search('/izren(-dev)?/|izren-play-private|beforeinstallprompt|manifest.webmanifest|앱 설치',s),p
 if p.suffix=='.js':subprocess.run(['node','--input-type=module','--check'],input=p.read_bytes(),check=True)
 for link in re.findall(r'(?:src|href)="(\./[^"]+)"',s) if p.suffix=='.html' else []:assert (p.parent/link).exists(),link
for path in re.findall(r'href="([.][^"]+)"',(d/'licenses/NOTICE.html').read_text(encoding='utf8')):assert (d/'licenses'/path).exists(),path
desc=json.loads((d/'izren-r7-worker.json').read_bytes())
for k,h in [('entry','entrySha256'),('common','sha256')]:assert sha(d/desc[k])==desc[h]
assert len(files)==len(set(i['path'].lower() for i in files))
actual={p.relative_to(d).as_posix() for p in d.rglob('*') if p.is_file() and 'sources' not in p.relative_to(d).parts}
expected={i['path'] for i in files}
assert actual==expected|{f+'.txt' for f in expected if f.endswith('.html')}|{'sw.js','.nojekyll','build-manifest.json'},actual^expected
main=next(d.glob('assets/main*.js')).read_text(encoding='utf8')
for p in [*d.glob('**/*.wasm'),*d.glob('audio-worklet-*.js'),d/desc['entry'],d/desc['common']]:
 if p.name==desc['entry']:
  assert p.name in main and p.name.endswith(sha(p)[:16]+'.js'),p
 else:assert sha(p) in main,p
for f in [root/'README.md', root/'THIRD_PARTY_NOTICES.md', root/'CHANGELOG.md']:
 for link in re.findall(r'\]\(([^)]+)\)',f.read_text(encoding='utf8')):
  if '://' not in link:assert (root/link).is_file(),link
def scan(name,raw):
 assert not re.search(r'(?i)\.(com|iso|dat|wrp|exe|sav|raw|map|vhd|mp3|ogg|wav|flac|pem|pfx|env|webmanifest)$',name),name
 assert not re.search(rb'(?i)/mnt/[a-z]/(?:porting|users)/|[a-z]:[\\/]+(?:ed4_rs_cb|users|porting)[\\/]|github_pat_[a-z0-9_]{24,}|ghp_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----',raw),name
 if name.lower().endswith('.zip'):
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   for n in z.namelist():scan(name+'/'+n,z.read(n))
for p in d.rglob('*'):
 if p.is_file():scan(p.name,p.read_bytes())
subprocess.run(['node',str(root/'tools/offline.cjs')],check=True)
print('OK',b['id'],len(files),'offline assets')
