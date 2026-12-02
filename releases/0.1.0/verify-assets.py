"""Verify the unchanged release files locally or over production HTTPS."""
import argparse, hashlib, json, pathlib, urllib.request, urllib.parse
parser=argparse.ArgumentParser()
parser.add_argument('--url')
args=parser.parse_args()
root=pathlib.Path(__file__).resolve().parent
manifest=json.loads((root/'manifest.json').read_text(encoding='utf8'))
if args.url:
    base=urllib.parse.urlsplit(args.url)
    if base.scheme!='https' or base.path not in ('','/') or base.query or base.fragment:
        raise SystemExit('Expected an HTTPS origin at root path')
results=[]
for entry in manifest['files']:
    rel=entry['path']
    if args.url:
        url=args.url.rstrip('/')+'/'+('' if rel=='index.html' else rel)
        req=urllib.request.Request(url,headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
        with urllib.request.urlopen(req,timeout=30) as response:
            assert response.status==200,(rel,response.status)
            assert urllib.parse.urlsplit(response.url).netloc==base.netloc,('unexpected redirect',response.url)
            data=response.read();mime=response.headers.get_content_type()
            allowed={'html':['text/html'],'css':['text/css'],'js':['text/javascript','application/javascript']}
            assert mime in allowed[rel.rsplit('.',1)[1]],(rel,mime)
    else:
        data=(root/'public'/rel).read_bytes();mime=None
    digest=hashlib.sha256(data).hexdigest().upper()
    assert digest==entry['sha256'] and len(data)==entry['bytes'],('content mismatch',rel)
    results.append({'path':rel,'bytes':len(data),'sha256':digest,'mime':mime,'pass':True})
lines=''.join(f"{x['sha256']}  {x['path']}\n" for x in sorted(results,key=lambda x:x['path']))
assert hashlib.sha256(lines.encode()).hexdigest().upper()==manifest['manifest_sha256']
print(json.dumps({'origin':args.url,'version':manifest['version'],'checks':results,'pass':True},ensure_ascii=False,indent=2))
