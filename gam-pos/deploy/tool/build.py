# Gói ba nơi cần deploy: pos (gam-pos), web (gamcoffee.com), site (gampos.com). Mỗi nơi một file json
import json,hashlib,base64,os,re
T={'js':'text/javascript','css':'text/css','html':'text/html','png':'image/png','exe':'application/octet-stream','txt':'text/plain','webmanifest':'application/manifest+json','webp':'image/webp','avif':'image/avif','ico':'image/x-icon','svg':'image/svg+xml','woff2':'font/woff2'}
DB={'type':'d1','name':'DB','id':'ef550abc-5101-4e4d-880a-e5e238f2326c'};AS={'type':'assets','name':'ASSETS'}
A={'build':dict(script='gam-pos',key='build',dir='/root/cf/live/',worker='/root/cf/live/worker.js',headers=None,bindings=[DB],keep=['secret_text'],expect='DB,GAM_DEVICE_CODE,GAM_SECRET',first=False),
 'web':dict(script='gam-web',key='build_web',dir='/root/cf/gam-web/live/',worker='/root/cf/gam-web/worker.js',headers=1,bindings=[DB,AS],keep=[],expect='ASSETS,DB',first=False),
 'site':dict(script='gampos-web',key='build_site',dir='/root/cf/gampos-web/public/',worker='/root/cf/gampos-web/worker.js',headers=1,bindings=[AS],keep=[],expect='ASSETS',first=True)}
for n,a in A.items():
    L=a['dir'];files={}
    for d,_,fs in os.walk(L):
        for f in sorted(fs):
            if f in('_headers','worker.js'):continue
            b=open(os.path.join(d,f),'rb').read();files['/'+os.path.relpath(os.path.join(d,f),L)]={'hash':hashlib.sha256(b).hexdigest()[:32],'size':len(b),'type':T[f.split('.')[-1]],'b64':base64.b64encode(b).decode()}
    files=dict(sorted(files.items()));w=open(a['worker'],'rb').read();h=open(L+'_headers').read() if a['headers'] else None
    build=hashlib.sha256((''.join(k+v['hash'] for k,v in files.items())+hashlib.sha256(w).hexdigest()+(h or '')).encode()).hexdigest()[:16]
    mf={'build':'/root/man.json'}.get(n,f'/root/man.{n}.json');man=json.load(open(mf)) if os.path.exists(mf) else {}
    slim={k:(v if man.get(k,{}).get('hash')!=v['hash'] else {x:v[x] for x in('hash','size','type')}) for k,v in files.items()} # chỉ gửi nội dung những file đã đổi
    json.dump({'build':build,**{k:a[k] for k in('script','key','bindings','keep','expect','first')},'headers':h,'files':slim,'worker':{'hash':hashlib.sha256(w).hexdigest(),'b64':base64.b64encode(w).decode()}},open(f'/home/claude/dep/page/{n}.json','w'),ensure_ascii=False,separators=(',',':'))
    json.dump({k:{'hash':v['hash'],'size':v['size']} for k,v in files.items()},open(mf.replace('.json','.next.json'),'w'))
    print(n,build,len(files),os.path.getsize(f'/home/claude/dep/page/{n}.json'))
