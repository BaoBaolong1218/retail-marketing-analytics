"""依靠 Python 标准库从 CSV 再聚合，交叉检查数据库、HTML、查询和策略结果。
运行 python verify.py，无需安装 Python 第三方依赖。
"""
import base64
import csv
import hashlib
import json
import math
import re
import sqlite3
import statistics
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "results"
SOURCE = ROOT / "data" / "hillstrom.csv"
NAMES = ['No E-Mail','Mens E-Mail','Womens E-Mail']
EXPECTED = '27bab8c5d3669f26ec08ebb50a0a78317542f29501156f2e2af6781fab4cd7e2'
ND = statistics.NormalDist()
Z = ND.inv_cdf(.975)


def near(a,b,tol=1e-9):
    assert math.isclose(a,b,rel_tol=tol,abs_tol=tol), (a,b)


def ro(name):
    db=sqlite3.connect((OUT/name).as_uri()+'?mode=ro',uri=True)
    db.row_factory=sqlite3.Row
    assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    db.execute('PRAGMA query_only=1')
    return db


def raw_aggregate():
    """不引用构建脚本。独立重建六个维度，使用原始消费额直接确定档位。"""
    assert hashlib.sha256(SOURCE.read_bytes()).hexdigest()==EXPECTED
    total=Counter()
    buckets=defaultdict(Counter)
    amounts=defaultdict(list)
    records=set()
    first_only=defaultdict(Counter)
    with SOURCE.open('r',encoding='utf-8-sig',newline='') as f:
        src=csv.DictReader(f)
        for rec in src:
            vals=tuple(rec.values())
            assert len(vals)==12 and all(v!='' for v in vals)
            a=NAMES.index(rec['segment'])
            history=Decimal(rec['history'])
            r=int(rec['recency'])
            v,b=int(rec['visit']),int(rec['conversion'])
            spend=int(Decimal(rec['spend'])*100)
            assert b<=v and (spend>0)==bool(b)
            amounts[a].append(spend/100)
            if vals not in records:
                first_only[a].update(n=1,b=b)
                records.add(vals)
            else:
                total['identical']+=1
                total['identical_buyers']+=b
            dims={'all':'all',
                  'pref':{('1','0'):'men',('0','1'):'women',('1','1'):'both'}[rec['mens'],rec['womens']],
                  'channel':{'Multichannel':'multi','Phone':'phone','Web':'web'}[rec['channel']],
                  'area':rec['zip_code'].lower().replace('surburban','suburban'),
                  'tenure':['prior','new'][int(rec['newbie'])],
                  'valband':'h1' if history<100 else 'h2' if history<350 else 'h3',
                  'recent':'r'+str((r+2)//3)}
            for d,g in dims.items():
                buckets[d,g,a].update(n=1,v=v,b=b,cents=spend)
            total.update(n=1,buyers=b,visits=v,cents=spend)
    return total, buckets, first_only, amounts


def verify():
    total,buckets,first_only,amounts=raw_aggregate()
    d=json.loads((OUT/'analysis.json').read_text(encoding='utf8'))
    for key in ['n','buyers','visits','cents','identical','identical_buyers']:
        assert total[key]==d['qc'][key]
    assert total['n']==64000 and total['buyers']==578
    print('1 / 6  CSV signature, QA and amounts OK')
    demos=ro('demo.sqlite')
    full=ro('retail.sqlite')
    assert full.execute('select count(*) from customers').fetchone()[0]==total['n']
    assert demos.execute("select count(*) from sqlite_master where name in ('raw','customers','holdout')").fetchone()[0]==0
    for db in [demos,full]:
        rows=db.execute("select * from metrics").fetchall()
        assert len(rows)==len(buckets)==57
        for r in rows:
            c=buckets[r['dim'],r['grp'],r['arm']]
            assert [c[x] for x in ['n','v','b']]==[r[x] for x in ['n','v','b']]
            near(c['cents']/100,r['sales'])
            near(c['b']/c['n'],r['cr'])
            near(c['v']/c['n'],r['vr'])
            near(c['b']/c['v'],r['vc'])
            near(c['cents']/100/c['n'],r['rpu'])
            if r['dim']=='all':
                near(statistics.variance(amounts[r['arm']]),r['rev_var'])
    for r in d['duplicate_demo']:
        if r['stage']=='distinct':
            x=first_only[r['arm']]
            assert r['n']==x['n'] and r['buyers']==x['b']
    print('2 / 6  57 slices, both SQLite files, deduplication and revenue variance OK')
    main=[]
    for e in d['comparisons']:
        a,b=(buckets[e['dim'],e['grp'],e[k]] for k in ('test','base'))
        pa,pb=a['b']/a['n'],b['b']/b['n']
        delta=pa-pb
        se=math.sqrt(pa*(1-pa)/a['n']+pb*(1-pb)/b['n'])
        near(e['delta'],delta)
        near(e['lo'],delta-Z*se)
        near(e['hi'],delta+Z*se)
        near(e['per10k'],delta*10000)
        near(e['visit_part']+e['vc_part'],delta)
        near(e['rev'],(a['cents']/a['n']-b['cents']/b['n'])/100)
        if e['dim']=='all':
            pooled=(a['b']+b['b'])/(a['n']+b['n'])
            z=abs(delta)/math.sqrt(pooled*(1-pooled)*(1/a['n']+1/b['n']))
            p=math.erfc(z/math.sqrt(2))
            assert abs(e['p']/p-1)<1e-8
            main.append(e)
    assert len(main)==3
    for pos,e in enumerate(sorted(main,key=lambda x:x['p'])):
        near(e['holm'],max((3-i)*s['p'] for i,s in enumerate(sorted(main,key=lambda x:x['p'])) if i<=pos))
    e=next(x for x in main if x['test']==1 and x['base']==0)
    assert round(e['per10k'])==68 and round(e['share']*100,1)==68.9
    assert [round((e[key]*.3-.2)*10000) for key in ['rev','boot_lo','boot_hi']]==[309,-532,1179]
    assert abs(sum((buckets['all','all',i]['n']-64000/3)**2/(64000/3) for i in range(3))+2*math.log(d['qc']['srm']))<1e-8
    print('3 / 6  Pairwise lifts, individual CIs, Holm, SRM, funnel and scenario OK')
    for row in d['plans']:
        p0=row['p0']
        p1=p0+row['mde']
        pbar=(p0+p1)/2
        def power(n):
            return ND.cdf((row['mde']*math.sqrt(n)-Z*math.sqrt(2*pbar*(1-pbar)))/
                          math.sqrt(p0*(1-p0)+p1*(1-p1)))
        assert power(row['per_arm']-1)<row['power']<=power(row['per_arm'])
    assert len(d['plans'])==336
    assert len(d['sensitivity'])==600
    hold=full.execute("""select h.p0,h.p1,h.tiebreak,c.arm,c.conversion
                         from holdout h join customers c using(row_no)""").fetchall()
    assert len(hold)==17046 and set(r['arm'] for r in hold)=={0,1}
    for model in ('uplift','response'):
        ranked=sorted(hold,key=lambda r: (-(r['p1']-r['p0'] if model=='uplift' else r['p1']),r['tiebreak']))
        for row in [x for x in d['curve'] if x['model']==model]:
            k=row['band']
            n=k*(len(hold)//10)+min(k,len(hold)%10)
            top=ranked[:n]
            for arm,suffix in [(0,'c'),(1,'t')]:
                subset=[r for r in top if r['arm']==arm]
                assert len(subset)==row['n'+suffix] and sum(r['conversion'] for r in subset)==row['b'+suffix]
            near(n/len(hold)*(row['bt']/row['nt']-row['bc']/row['nc'])*10000,row['gain'])
            near(row['gain']-row['random_gain'],row['extra'])
    print('4 / 6  Independent holdout ranking, 20 curve points and 336 power scenarios OK')
    page=(ROOT/'RETAIL.html').read_text(encoding='utf8')
    def script(id_):
        return re.search(r'<script [^>]+id="'+id_+r'">([\s\S]*?)</script>',page).group(1)
    data=json.loads(script('payload'))
    assert all(data[k]==v for k,v in d.items() if k!='sensitivity')
    assert base64.b64decode(script('db64'))==(OUT/'demo.sqlite').read_bytes()
    assert len(data['examples'])==8
    for name,obj in data['examples'].items():
        a=demos.execute(obj['query']).fetchall()
        b=full.execute(obj['query']).fetchall()
        assert len(a)>0 and a==b, name
    # 对照附带的讲解与上机题，避免讲义中抄错筛选范围、单位或精度。
    expected=[
        [(0,.573,0.),(1,1.253,68.05),(2,.884,31.11)],
        [(0,528,21306,122,.603,.573),(1,527,21307,267,1.439,1.253),(2,526,21387,189,.938,.884)],
        [('both',4330,149.94,1),('men',19196,60.10,2),('women',19087,57.22,3)],
        [(125.1,122.4,-2.7)],
        [('response',5115,9.3,18.7,-9.4),('uplift',5115,16.5,18.7,-2.2)]
    ]
    queries=[]
    for fn in ('README.md','SQL实战.md'):
        queries.extend(re.findall(r'\x60{3}sql\n([\s\S]*?)\x60{3}',(ROOT/fn).read_text(encoding='utf8')))
    assert len(queries)==len(expected)
    for query,target in zip(queries,expected):
        for db in [full,demos]:
            assert [tuple(row) for row in db.execute(query)]==target
    print('5 / 6  Embedded database, 8 browser examples and 5 documentation queries OK')
    assert '%%STYLE%%' not in page and '%%DATA%%' not in page and '%%APP%%' not in page
    assert not re.search(r'<(?:script|img|link)\s+[^>]*(?:src|href)="https?://',page)
    for filename in ['engine64','wasm64']:
        assert len(base64.b64decode(script(filename)))>40000
    assert 'file:///' not in page
    assert page.count('class="sheet"')==7
    print('6 / 6  Self-contained HTML, 7 presentation pages OK')
    demos.close()
    full.close()


if __name__=='__main__':
    verify()

