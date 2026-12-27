"""仅用标准库将模板、聚合数据库、字体、图片和 sql.js 打包成离线 HTML。"""
from pathlib import Path
import base64, json, re, sqlite3, gzip

ROOT=Path(__file__).resolve().parent
SITE=ROOT/'site'
ASSETS=SITE/'assets'
OUT=ROOT/'results'


def read(f):
    return f.read_text(encoding='utf8')


def b64(path, compress=False):
    raw=path.read_bytes()
    if compress:
        raw=gzip.compress(raw,compresslevel=9,mtime=0)
    return base64.b64encode(raw).decode('ascii')


def encode(value):
    return json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<',r'\u003c')


def queries():
    source=read(ROOT/'sql'/'05_playground.sql')
    samples={}
    for section in re.split(r'^-- @',source,flags=re.M)[1:]:
        heading,stmt=section.split('\n',1)
        key,name=heading.split(' ',1)
        samples[key]=dict(title=name,query=stmt.strip())
    db=sqlite3.connect(OUT/'demo.sqlite')
    db.execute('PRAGMA query_only=1')
    for sample in samples.values():
        assert db.execute(sample['query']).fetchall()
    db.close()
    return samples


def assemble():
    data=json.loads(read(OUT/'analysis.json'))
    data.pop('sensitivity',None)
    data['examples']=queries()
    template=read(SITE/'index.html')
    styles='\n'.join(read(SITE/s) for s in ('base.css','charts.css','tools.css','show.css','mobile.css','explore.css'))
    js='\n'.join(read(SITE/s) for s in ('core.js','charts.js','decision.js','lab.js','sqlite.js','show.js','explore.js','app.js'))
    tokens=dict(STYLE=styles,APP=js,DATA=encode(data),SQLJS=b64(ASSETS/'sql-wasm.js'),
                WASM=b64(ASSETS/'sql-wasm.wasm'),DB=b64(OUT/'demo.sqlite'),
                NOTICE=read(ASSETS/'LICENSES.txt').replace('</script','<\\/script'),
                BUDGET=read(SITE/'budget.html'),DIALOGS=read(SITE/'dialogs.html'),PRINT=read(SITE/'slides.html'))
    fonts=['manrope-latin-wght-normal','bodoni-moda-latin-600-italic','serif','sans','sansbold']
    for idx,name in enumerate(fonts):
        tokens['F'+str(idx)]='data:font/woff2;base64,'+b64(ASSETS/(name+'.woff2'))
    for key in ['cover','cost','visit']:
        tokens[key.upper()]='data:image/webp;base64,'+b64(ASSETS/(key+'.webp'))
    def replace(m):
        return tokens[m.group(1)]
    html=re.sub('%%([A-Z0-9]+)%%',replace,template)
    html=re.sub('%%([A-Z0-9]+)%%',replace,html)
    assert not re.search('%%([A-Z0-9]+)%%',html)
    dest=ROOT/'RETAIL.html'
    dest.write_text(html,encoding='utf8',newline='\n')
    print('Ready',dest.name,dest.stat().st_size,'bytes')


if __name__=='__main__':
    assemble()

