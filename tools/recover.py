import sys,re,json,glob,os,hashlib
def texts(o):
    if isinstance(o,str): yield o
    elif isinstance(o,dict):
        for v in o.values(): yield from texts(v)
    elif isinstance(o,list):
        for v in o: yield from texts(v)
def find(shas):
    """在本工作階段的工具結果與紀錄裡，用 sha256 找回檔案原文"""
    got={}
    root=os.path.expanduser('~/.claude/projects')
    fs=glob.glob(root+'/**/*.txt',recursive=True)+glob.glob(root+'/**/*.json',recursive=True)+glob.glob(root+'/**/*.jsonl',recursive=True)
    for f in sorted(fs,key=os.path.getmtime,reverse=True):
        if len(got)==len(shas): break
        raw=open(f,encoding='utf-8',errors='replace').read()
        ts=[raw]
        if not f.endswith('.txt'):
            ts=[]
            for l in raw.split('\n'):
                if 'untrusted-document-' in l:
                    try: ts+=list(texts(json.loads(l)))
                    except Exception: pass
        else:
            try: ts+=list(texts(json.loads(raw)))
            except Exception: pass
        for t in ts:
            for m in re.finditer(r'<(untrusted-document-[0-9a-f]+)>(.*?)</\1>',t,re.S):
                b=m.group(2)
                for c in (b,b.strip('\n'),b[1:],b[:-1],b.strip('\n')+'\n'):
                    h=hashlib.sha256(c.encode()).hexdigest()
                    if h in shas: got[h]=c; break
    return got
if __name__=='__main__':
    want=dict(a.split('=') for a in sys.argv[1:])   # 檔名=sha256
    g=find(set(want.values())); bad=0
    for n,s in want.items():
        if s in g:
            os.makedirs(os.path.dirname(n) or '.',exist_ok=True); open(n,'w',encoding='utf-8',newline='').write(g[s]); print('OK',n)
        else: bad=1; print('MISSING',n)
    sys.exit(bad)
