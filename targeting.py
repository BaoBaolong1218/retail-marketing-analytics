"""探索实验，只比较男装与不发。固定留出集及参数，不用评估结果优化规则。"""
from math import sqrt
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits
from inference import SEED, Z95, read

FEATURES = ['recency','log_history','mens','womens','newbie','phone','web','rural','urban']


def score(x,arm,y,seed):
    train,test = train_test_split(np.arange(len(x)),test_size=0.4,random_state=seed,stratify=arm)
    scaler = StandardScaler().fit(x[train])
    z = scaler.transform(x)
    pred = {}
    for a in [0,1]:
        ix = train[arm[train]==a]
        model = LogisticRegression(C=.1, solver='lbfgs', max_iter=1000, tol=1e-8)
        model.fit(z[ix], y[ix])
        pred[a] = model.predict_proba(z[test])[:,1]
    return train,test,pred


@threadpool_limits.wrap(limits=1, user_api='blas')
def evaluate(cx, sql_dir):
    sample = np.asarray(cx.execute("""
        SELECT row_no,arm,conversion,recency,history,mens,womens,newbie,
               channel='phone',channel='web',area='rural',area='urban'
        FROM customers WHERE arm IN (0,1) ORDER BY row_no""").fetchall(), dtype=float)
    row,arm,y = sample[:,:3].astype(int).T
    x = sample[:,3:].copy()
    x[:,1] = np.log1p(x[:,1])
    # 只按分组标记平衡样本，评估集的结果变量不进入排序和拟合。
    train,test,pred = score(x,arm,y,SEED)
    # test 的位置已在固定划分中随机打乱，用它作为相同分数下的次序。
    cx.execute('CREATE TABLE holdout(row_no INTEGER PRIMARY KEY,tiebreak INTEGER,p0 REAL,p1 REAL)')
    cx.executemany('INSERT INTO holdout VALUES(?,?,?,?)',
                   ((int(row[j]),i,float(pred[0][i]),float(pred[1][i])) for i,j in enumerate(test)))
    cx.executescript((sql_dir/'04_targeting.sql').read_text(encoding='utf8'))
    rows = read(cx,'SELECT * FROM policy_curve ORDER BY model,band')
    # 选中名单属于全体的一部分。对 t 或 c，选中均值减总体均值的方差为
    # (1-n_sel/n_all)^2*(Var(mean_sel) + Var(mean_rest))。保留名单嵌套相关性。
    # 区间条件于训练所得模型及本次分层样本量，不含重新训练和阈值搜索的不确定性。
    totals = {r['model']:r for r in rows if r['band']==10}
    def v(b,n):
        p=b/n
        return p*(1-p)/n
    for r in rows:
        full = totals[r['model']]
        var_extra = var_sel = 0.
        for suffix in 'tc':
            n,b = r['n'+suffix],r['b'+suffix]
            N,B = full['n'+suffix],full['b'+suffix]
            var_sel += v(b,n)
            if N>n:
                var_extra += (1-n/N)**2 * (v(b,n) + v(B-b,N-n))
        scale = r['coverage']*10000*Z95
        r.update(lo=r['extra']-scale*sqrt(var_extra),hi=r['extra']+scale*sqrt(var_extra),
                 gain_lo=r['gain']-scale*sqrt(var_sel),gain_hi=r['gain']+scale*sqrt(var_sel))
    # 30 种划分只检查方向是否依赖随机种子，不构成 30 个独立试验。
    def diff(ix):
        return y[ix][arm[ix]==1].mean()-y[ix][arm[ix]==0].mean()
    sensitivity=[]
    for seed in range(SEED,SEED+30):
        _,ix,p=score(x,arm,y,seed)
        for name,values in [('uplift',p[1]-p[0]),('response',p[1])]:
            order=ix[np.argsort(-values,kind='stable')]
            bins=np.array_split(order,10)
            for band in range(1,11):
                selected=np.concatenate(bins[:band])
                extra=(diff(selected)-diff(ix))*len(selected)/len(ix)*10000
                if seed==SEED:
                    sql_value=next(r['extra'] for r in rows if r['model']==name and r['band']==band)
                    assert abs(extra-sql_value)<1e-8
                sensitivity.append(dict(seed=seed,model=name,band=band,extra=float(extra)))
    stability=[]
    for r in rows:
        values=[v['extra'] for v in sensitivity if v['band']==r['band'] and v['model']==r['model']]
        stability.append(dict(model=r['model'],band=r['band'],median=float(np.median(values)),
                              positive=sum(x>0 for x in values),repeats=len(values)))
    return dict(curve=rows,stability=stability,sensitivity=sensitivity,split=dict(train=len(train),test=len(test),
                train_buyers=int(y[train].sum()), test_buyers=int(y[test].sum()),seed=SEED))

