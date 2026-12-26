"""Build the Myune catalog from reviewed local sources without executing JS."""
import argparse
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def encode(data):
    return (json.dumps(data, ensure_ascii=False, indent=2)+'\n').encode('utf-8')

def require(condition, message):
    if not condition:
        raise ValueError(message)

def load(directory):
    def read(name):
        return (directory/name).read_text(encoding='utf-8-sig')
    manifest = json.loads(read('manifest.json'))
    release = json.loads(read('release.json'))
    script = read('plugin.js')
    require(read('LICENSE').strip() and read('LICENSE').strip() in script,
            f'{directory.name}: include the license notice in plugin.js')
    require(0 < len(script.encode()) <= 128*1024 and '\0' not in script, 'script size')
    data = {k: manifest[k] for k in ('id','name','version','sdk')}
    require(re.fullmatch(r'[a-z][a-z0-9]*(?:[.-][a-z0-9]+)+',data['id']) and len(data['id']) <= 80, 'invalid id')
    require(re.fullmatch(r'(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}',data['version'],re.ASCII),'invalid version')
    require(data['sdk']==1 and type(release['minBuild']) is int and release['minBuild']>0, 'invalid SDK/build')
    for key in ('minBuild','summary','changes'):
        data[key]=release[key]
    for key,limit in [('name',60),('summary',120),('changes',240)]:
        require(0 < len(data[key].strip()) and len(data[key].encode('utf-16-le')) <= 2*limit and
                not re.search(r'[\x00-\x1f\u202a-\u202e\u2066-\u2069]',data[key]),'invalid '+key)
    payload=encode({'manifest':manifest,'script':script})
    require(len(payload)<=192*1024,'package exceeds SDK size limit')
    data.update(bytes=len(payload),sha256=hashlib.sha256(payload).hexdigest())
    path=ROOT/'packages'/data['id']/(data['version']+'.myune-plugin')
    return data,path,payload

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args=parser.parse_args()
    outputs=[load(d) for d in sorted((ROOT/'plugins').iterdir()) if d.is_dir()]
    require(0 < len(outputs) <= 64 and len({d['id'] for d,_,_ in outputs})==len(outputs),'duplicate or invalid plugin count')
    index=encode({'schema':1,'plugins':[d for d,_,_ in outputs]})
    require(len(index)<=65536,'catalog too large')
    for data,path,body in outputs:
        if args.check or path.exists():
            require(path.read_bytes()==body, f'{path.name}: published packages are immutable, bump the version')
        else:
            path.parent.mkdir(exist_ok=True,parents=True)
            with path.open('xb') as f:
                f.write(body)
        print(data['id'],data['version'],data['sha256'])
    catalog=ROOT/'catalog.json'
    if args.check:
        require(catalog.read_bytes()==index,'catalog is stale')
    else:
        catalog.write_bytes(index)

if __name__=='__main__':
    main()
