"""从原始文件重建 SQLite、结果表和单文件作品。执行 python run.py。"""
import csv, json, hashlib, sqlite3, argparse, math, os
from pathlib import Path
from urllib.request import urlopen
from inference import analyze
from targeting import evaluate

ROOT = Path(__file__).resolve().parent
SQL = ROOT/'sql'
OUT = ROOT/'results'
INPUT = ROOT/'data'/'hillstrom.csv'
URL = ('https://raw.githubusercontent.com/W-Tran/uplift-modelling/master/data/hillstrom/'
       'Kevin_Hillstrom_MineThatData_E-MailAnalytics_DataMiningChallenge_2008.03.20.csv')
SHA = '27bab8c5d3669f26ec08ebb50a0a78317542f29501156f2e2af6781fab4cd7e2'
FIELDS = 'recency history_segment history mens womens zip_code newbie channel segment visit conversion spend'.split()


def ingest(cx):
    if not INPUT.is_file():
        INPUT.parent.mkdir(exist_ok=True)
        with urlopen(URL,timeout=60) as src:
            payload = src.read()
        if hashlib.sha256(payload).hexdigest()!=SHA:
            raise ValueError('下载的字节与原始快照不同，请使用项目随附 CSV。')
        INPUT.write_bytes(payload)
    if hashlib.sha256(INPUT.read_bytes()).hexdigest()!=SHA:
        raise ValueError('CSV 与原始快照不一致，确认没有用 Excel 改写编码或换行。')
    cx.execute("""CREATE TABLE raw(
        row_no INTEGER PRIMARY KEY, recency INTEGER, history_segment TEXT, history REAL,
        mens INTEGER,womens INTEGER,zip_code TEXT,newbie INTEGER,channel TEXT,segment TEXT,
        visit INTEGER,conversion INTEGER,spend REAL) STRICT""")
    with INPUT.open(encoding='utf-8-sig',newline='') as f:
        reader = csv.reader(f)
        assert next(reader)==FIELDS
        cx.executemany('INSERT INTO raw VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                       ((i,*(col if col.strip() else None for col in r)) for i,r in enumerate(reader,1)))
    for name in ('01_prepare','02_metrics','03_balance'):
        cx.executescript((SQL/(name+'.sql')).read_text(encoding='utf8'))
    q = cx.execute('SELECT * FROM qc').fetchone()
    assert q['n']==64000 and all(q[k]==0 for k in ['missing_rows','invalid','purchase_no_visit','amount_inconsistent'])


def export_csv(path, rows):
    with path.open('w',newline='',encoding='utf-8-sig') as f:
        writer=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)))
        writer.writeheader()
        writer.writerows(rows)


def results_table(cx,name,rows):
    # 对浏览器可用的结果快照，表名和字段名均为本脚本常量。
    keys = list(dict.fromkeys(k for r in rows for k in r))
    def dtype(k):
        return {str:'TEXT',float:'REAL',int:'INTEGER'}[type(next(r[k] for r in rows if r.get(k) is not None))]
    cols=','.join('"'+k+'" '+dtype(k) for k in keys)
    cx.execute(f'CREATE TABLE "{name}"({cols})')
    cx.executemany(f'INSERT INTO "{name}" VALUES('+','.join('?' for _ in keys)+')',
                   ([r.get(k) for k in keys] for r in rows))


def verify(data):
    q=data['qc']
    for dim in {r['dim'] for r in data['metrics']}:
        part=[r for r in data['metrics'] if r['dim']==dim]
        assert sum(r['n'] for r in part)==q['n']
        assert sum(r['b'] for r in part)==q['buyers']
        assert sum(r['v'] for r in part)==q['visits']
        assert round(sum(r['sales'] for r in part)*100)==q['cents']
        assert all(abs(r['vr']*r['vc']-r['cr'])<1e-10 for r in part)
    for r in data['comparisons']:
        assert abs(r['delta']-r['visit_part']-r['vc_part'])<1e-12
        assert r['lo']<r['delta']<r['hi']
    overall=[r for r in data['metrics'] if r['dim']=='all']
    assert [(r['n'],r['v'],r['b']) for r in overall]==[(21306,2262,122),(21307,3894,267),(21387,3238,189)]
    assert q['identical']==6562 and q['identical_buyers']==0
    assert len(data['interaction'])==18
    assert abs(data['fixed']['match_cr']-data['fixed']['men_cr']-data['fixed']['diff'])<1e-10
    assert all(abs(r['extra'])<1e-9 for r in data['curve'] if r['band']==10)


def build(stats_only=False):
    OUT.mkdir(exist_ok=True)
    db=sqlite3.connect(':memory:')
    db.row_factory=sqlite3.Row
    db.create_function('sqrt',1,math.sqrt,deterministic=True)
    ingest(db)
    results=analyze(db)
    results.update(evaluate(db,SQL))
    verify(results)
    for key,table in results.items():
        if isinstance(table,(list,dict)):
            export_csv(OUT/(key+'.csv'), table if isinstance(table,list) else [table])
    for key,name in [('comparisons','effects'),('interaction','interaction'),('curve','targeting'),('plans','plans')]:
        results_table(db,name,results[key])
    db.commit()
    # 公开展示版去掉逐行明细及打分，保存足以核算的聚合表与视图。
    public=sqlite3.connect(':memory:')
    for key in ['cells','duplicate_demo','qc','effects','interaction','targeting','plans']:
        public.execute(db.execute("SELECT sql FROM sqlite_master WHERE name=?",(key,)).fetchone()[0])
        rows=db.execute('SELECT * FROM '+key).fetchall()
        public.executemany('INSERT INTO '+key+' VALUES('+','.join('?' for _ in rows[0])+')',rows)
    public.executescript((SQL/'02_metrics.sql').read_text(encoding='utf8'))
    assert public.execute('SELECT SUM(n) FROM cells').fetchone()[0]==64000
    for conn,path in ((db,OUT/'retail.sqlite'),(public,OUT/'demo.sqlite')):
        conn.commit()
        tmp=path.with_suffix('.tmp')
        target=sqlite3.connect(tmp)
        conn.backup(target)
        assert target.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
        target.close()
        os.replace(tmp,path)
        conn.close()
    (OUT/'analysis.json').write_text(json.dumps(results,ensure_ascii=False,indent=2,allow_nan=False), encoding='utf8')
    print('OK', results['qc'])
    if not stats_only:
        from assemble import assemble
        assemble()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--stats-only',action='store_true',help='只更新数据库与统计结果')
    build(parser.parse_args().stats_only)

