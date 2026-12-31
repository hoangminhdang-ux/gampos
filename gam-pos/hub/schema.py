# Gom mọi migration thành một bộ cấu trúc trống cho khách hàng mới của GAMPOS, bỏ dữ liệu riêng của GAM Coffee.
# BASE là bản đang dùng cho khách mới. Từ migration BASE+1 trở đi phải chạy được trên mọi khách hàng: chỉ đổi cấu trúc, không ghi dữ liệu riêng của GAM.
import sqlite3,glob,json,os,re
os.chdir(os.path.dirname(os.path.abspath(__file__))+'/..');BASE=36
F=sorted(glob.glob('migrations/*.sql'));c=sqlite3.connect(':memory:')
for f in F:
    if int(os.path.basename(f)[:4])<=BASE:c.executescript(open(f).read())
S=[r[0] for r in c.execute("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite%' ORDER BY type DESC, rowid")]
def rows(t,where='1'):
    cur=c.execute(f'SELECT * FROM {t} WHERE {where}');k=[d[0] for d in cur.description]
    return ['INSERT INTO %s (%s) VALUES (%s)'%(t,', '.join(k),', '.join('NULL' if v is None else str(v) if isinstance(v,(int,float)) else "'"+v.replace("'","''")+"'" for v in r)) for r in cur]
seed=rows('roles')+rows('channels')+rows('holidays')+rows('settings',"k IN ('ot_whys','off_whys','hello')")
def split(t): # tách từng câu lệnh, hiểu cả trigger
    o=[];b=''
    for l in t.splitlines(True):
        if l.strip().startswith('--') and not b.strip():continue
        b+=l
        if sqlite3.complete_statement(b):o.append(re.sub(r';\s*--[^\n]*$','',b.strip()).rstrip(';'));b='' # bỏ chú thích sau dấu ; vì SQLite của Durable Object coi nó là câu lệnh rỗng và báo lỗi
    return o
later=[[int(os.path.basename(f)[:4]),split(open(f).read())] for f in F if int(os.path.basename(f)[:4])>BASE]
later=[[n,[x for x in l if 'store-ngt' not in x]] for n,l in later] # dữ liệu riêng của GAM không sang khách khác
open('src/schema.js','w').write('// Tự sinh bởi hub/schema.py, đừng sửa tay\nexport const BASE = %d;\nexport const SCHEMA = %s;\nexport const LATER = %s;\n'%(BASE,json.dumps(S+seed,ensure_ascii=False,indent=0),json.dumps(later,ensure_ascii=False,indent=0)))
print(len(S),'objects',len(seed),'seed rows',len(later),'later')
