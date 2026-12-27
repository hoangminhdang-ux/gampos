# Dựng public/index.html: chèn sẵn thực đơn từ database POS để trang vẫn có menu khi mạng chậm.
import sqlite3,glob,json,subprocess
d=sqlite3.connect(':memory:');d.row_factory=sqlite3.Row
for f in sorted(glob.glob('/root/cf/gam-pos/migrations/*.sql')):d.executescript(open(f).read())
js="import{SQL,shape}from'/root/cf/gam-web/src/menu.mjs';"
q=json.loads(subprocess.check_output(['node','--input-type=module','-e',js+'console.log(JSON.stringify(SQL))']))
r=[[dict(x) for x in d.execute(s)] for s in q]
m=subprocess.run(['node','--input-type=module','-e',js+"let b='';for await(const c of process.stdin)b+=c;console.log(JSON.stringify(shape(...JSON.parse(b))))"],input=json.dumps(r),capture_output=True,text=True,check=True).stdout.strip()
open('/root/cf/gam-web/public/index.html','w').write(open('/root/cf/gam-web/src/page.html').read().replace('/*MENU*/[]',m.replace('</','<\\/')))
M=json.loads(m);print([(c['n'],len(c['i'])) for c in M],sum(len(c['i']) for c in M));print(M[-1])
