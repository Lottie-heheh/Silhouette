"""Build both static editions from local files, with no network or third-party build tools."""
import base64,hashlib,io,json,re,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SRC=ROOT/'src'
def encode(b):
    return base64.b64encode(b).decode('ascii')
def pack():
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w') as archive:
        for path in sorted((SRC/'engine').rglob('*')):
            if path.suffix not in ('.py','.json') or path.is_symlink(): continue
            entry=zipfile.ZipInfo(path.relative_to(SRC/'engine').as_posix(),(2026,12,15,0,0,0))
            archive.writestr(entry,path.read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
    return encode(output.getvalue())
def embed(match):
    name=match[1]
    if name=='measure.png':return encode((SRC/name).read_bytes())
    content=(SRC/name).read_text(encoding='utf-8').strip()
    if name=='app.mjs':
        content=content.replace('/* score7 */',(SRC/'score7.mjs').read_text(encoding='utf-8'))
        content=content.replace('/* shared7 */',(SRC/'shared7.mjs').read_text(encoding='utf-8'))
        for lang in ('ru','en'):
            token='"@@guide-'+lang+'@@"'
            if content.count(token)!=1:raise ValueError(token)
            guide=(SRC/f'guide-{lang}.html').read_text(encoding='utf-8').strip()
            content=content.replace(token,json.dumps(guide,ensure_ascii=False).replace('<',r'\u003c'))
    if name.endswith('.json'):
        payload=json.loads(content)
        if name=='offline-docs.json':
            for report in sorted(ROOT.glob('validation-*-??.md')):
                version,lang=report.stem.removeprefix('validation-').rsplit('-',1)
                payload[f"/docs/validation{version.replace('.','')}-{lang}.md"]=report.read_text(encoding='utf-8')
        if name=='vendor/runtime.json':
            payload['silhouette.zip']={'gzip':False,'data':pack()}
        content=json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    if '</script' in content.lower(): raise ValueError(name)
    return content
def build():
    shell=(SRC/'page.html').read_text(encoding='utf-8')
    html=re.sub(r'@@([a-z0-9./-]+)@@',embed,shell)
    raw=html.split('id="offline-app">',1)[1].split('</script>',1)[0].encode('utf-8')
    html=html.replace('@@HASH@@',encode(hashlib.sha256(raw).digest()))
    assert not re.search(r'@@[a-zA-Z0-9./-]+@@',html)
    for name in ['docs/index.html','release-7.0.1.html']:
        file=ROOT/name
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(html.encode('utf-8'))
    (ROOT/'docs/.nojekyll').touch()
    print(hashlib.sha256(html.encode('utf-8')).hexdigest())
if __name__=='__main__': build()
