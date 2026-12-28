"""Verify the current build and create an allowlisted GitHub source distribution."""
from pathlib import Path
import base64, hashlib, json, re, shutil, tempfile, zipfile, subprocess, sys
root=Path(__file__).resolve().parent
version='7.0.1'
site=root/'docs/index.html'
asset=root/f'release-{version}.html'
dist=root/'dist'
manifest=(root/'RELEASE_FILES.txt').read_text(encoding='utf-8').splitlines()
def check(ok,what):
    if not ok: raise SystemExit('Release check failed: '+str(what))
def sha(b):return hashlib.sha256(b).hexdigest()
check(len(set(manifest))==len(manifest),'duplicate path')
for name in manifest:
    p=(root/name)
    check(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(root) and p.resolve().relative_to(root).as_posix()==name,name)
    check(p.suffix.lower() not in {'.xpt','.csv','.xlsx','.key','.env','.log','.sqlite','.zip'},name)
    check(p.stat().st_size<=25*1024*1024,'GitHub upload limit '+name)
for p in (root/'src/engine').rglob('*'):
    if p.suffix in ('.py','.json'):check(p.relative_to(root).as_posix() in manifest,'unexpected model file '+p.name)
check(asset.is_file() and site.read_bytes()==asset.read_bytes(),'run python3 build.py')
html=site.read_text(encoding='utf-8')
def part(name):return html.split('id="'+name+'">',1)[1].split('</script>',1)[0]
app=part('offline-app')
hash64=base64.b64encode(hashlib.sha256(app.encode()).digest()).decode()
check("'sha256-"+hash64+"'" in html,'CSP')
check('connect-src \'none\'' in html,'network policy')
guides=re.findall(r'const guide = (.*?);\n',app)
check(len(guides)==2,'guide count')
docs=json.loads(part('offline-docs'))
for i,lang in enumerate(('ru','en')):
    body=json.loads(guides[i])
    check(body==(root/f'src/guide-{lang}.html').read_text(encoding='utf-8').strip(),'guide '+lang)
    check('6.3 Astra' in body and 'ChatGPT' in body and '@@' not in body,'credits '+lang)
    sources=json.loads(part('offline-sources'+('-en' if i else '')))
    for _,url in sources['docs']:check(bool(docs.get(url)),url)
    active=sources['docs'][0][1]
    check(docs[active]==(root/f'validation-6.3-{lang}.md').read_text(encoding='utf-8'),'report '+lang)
with tempfile.TemporaryDirectory() as tmp:
    staging=Path(tmp)
    for name in manifest:
        f=staging/name
        f.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(root/name,f)
    subprocess.run([sys.executable,'build.py'],cwd=tmp,check=True)
    check(site.read_bytes()==(staging/'docs/index.html').read_bytes(),'clean rebuild differs')
dist.mkdir(exist_ok=True)
archive=dist/f'Silhouette-{version}-GitHub.zip'
with zipfile.ZipFile(archive,'w') as z:
    for name in manifest:
        entry=zipfile.ZipInfo(name,(2026,12,29,0,0,0))
        entry.external_attr=0o100644<<16
        z.writestr(entry,(root/name).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(archive) as z:
    check(not z.testzip() and z.namelist()==manifest,'zip verification')
for path in [asset,site,root/'DEPLOY.md',root/'RELEASE.md']:shutil.copyfile(path,dist/path.name)
checks=[archive,dist/asset.name,dist/site.name,dist/'DEPLOY.md',dist/'RELEASE.md']
# The offline bundle includes only the checksums of the files it contains.
offline=dist/f'Silhouette-{version}-Release.zip'
contents={f.name:f.read_bytes() for f in (dist/asset.name,dist/'DEPLOY.md',dist/'RELEASE.md')}
contents['SHA256SUMS.txt']=''.join(f'{sha(data)}  {name}\n' for name,data in contents.items()).encode()
with zipfile.ZipFile(offline,'w') as z:
    for name,data in contents.items():
        entry=zipfile.ZipInfo(name,(2026,12,29,0,0,0))
        entry.external_attr=0o100644<<16
        z.writestr(entry,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(offline) as z:
    check(not z.testzip() and z.namelist()==list(contents),'offline archive contents')
    for name,data in contents.items():check(z.read(name)==data,'offline archive '+name)
checks.append(offline)
(dist/'SHA256SUMS.txt').write_text(''.join(f'{sha(f.read_bytes())}  {f.name}\n' for f in checks),encoding='utf-8')
print('OK',archive.name,len(manifest),'files,',offline.name,'HTML sha256',sha(asset.read_bytes()))
