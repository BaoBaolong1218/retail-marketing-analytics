"""由 SQLite 充分统计量得到 ITT、交互检验、金额稳健性和试验规模。"""
from collections import defaultdict
from math import sqrt, ceil
import numpy as np
from scipy.stats import chi2, chisquare, norm

Z95 = float(norm.ppf(.975))
B = 10000
SEED = 20080320


def read(cx, sql):
    return [dict(row) for row in cx.execute(sql)]


def holm(rows, source="p", dest="holm"):
    """同一家族内调整，升序 p 乘剩余假设数后取累积最大值。"""
    running = 0.0
    for i, row in enumerate(sorted(rows, key=lambda r: r[source])):
        running = max(running, min(1.0, (len(rows) - i) * row[source]))
        row[dest] = running


def bootstrap_revenue(cx):
    """组内按人有放回抽样。先抽非零人数，再从非零金额经验分布有放回抽样。
    这是直接重采样 n 人的等价分解，未丢掉未购买者。每组 B 个均值复用于三种差。
    """
    rng = np.random.default_rng(SEED)
    means = {}
    for arm in range(3):
        cents = np.array([r[0] for r in cx.execute(
            'SELECT cents FROM customers WHERE arm=? ORDER BY row_no', (arm,))])
        positive = cents[cents > 0]
        counts = rng.binomial(cents.size, positive.size / cents.size, size=B)
        draws = rng.choice(positive, size=int(counts.sum()), replace=True)
        offsets = np.r_[0, counts.cumsum()]
        sums = np.diff(np.r_[0, draws.cumsum(dtype=np.int64)][offsets])
        means[arm] = sums / (100 * cents.size)
    return means


def sample_plan(p0, mde, power=.80, alpha=.05):
    """两个独立比例、双侧、1:1 分配，不做连续性修正。mde 单位为概率。"""
    p1 = p0 + mde
    bar = (p0 + p1) / 2
    a = norm.ppf(1-alpha/2) * sqrt(2*bar*(1-bar))
    b = norm.ppf(power) * sqrt(p0*(1-p0) + p1*(1-p1))
    return ceil(((a+b)/mde)**2)


def analyze(cx):
    qc = read(cx, 'SELECT * FROM qc')[0]
    bal = read(cx, 'SELECT * FROM balance ORDER BY ABS(smd) DESC,feature')
    metrics = read(cx, 'SELECT * FROM metrics ORDER BY dim,grp,arm')
    dup = read(cx, 'SELECT * FROM duplicate_demo ORDER BY stage,arm')
    overall = [r for r in metrics if r['dim']=='all']
    qc['srm'] = float(chisquare([r['n'] for r in overall]).pvalue)
    qc['max_smd'] = abs(bal[0]['smd'])
    qc['cells'] = cx.execute('SELECT COUNT(*) FROM cells').fetchone()[0]
    # 整体购买率是本复盘的主要指标。Z 检验在 H0 下合并比例，区间用非合并方差。
    effects = read(cx, 'SELECT * FROM comparisons ORDER BY dim,grp,test,base')
    main, families = [], defaultdict(list)
    means = bootstrap_revenue(cx)
    for e in effects:
        nt,nc,bt,bc = (e[k] for k in ('nt','nc','bt','bc'))
        pool = (bt+bc)/(nt+nc)
        z = e['delta'] / sqrt(pool*(1-pool)*(1/nt+1/nc))
        half = Z95 * sqrt(e['diff_var'])
        rh = Z95 * sqrt(e['revenue_var'])
        e.update(p=float(2*norm.sf(abs(z))), lo=e['delta']-half, hi=e['delta']+half,
                 rev_lo=e['rev']-rh, rev_hi=e['rev']+rh,
                 share=e['visit_part']/e['delta'] if e['delta'] else None)
        if e['dim']=='all':
            main.append(e)
            boots = means[e['test']]-means[e['base']]
            low,high = np.quantile(boots,[.025,.975])
            e.update(boot_lo=float(low),boot_hi=float(high))
        else:
            families[(e['dim'],e['test'],e['base'])].append(e)
    holm(main)
    # 对每个维度 × 比较检验各层绝对率差是否一致。不同层独立，逆方差加权。
    # 不以“某层显著、另一层不显著”推导层间显著差异。
    tests = []
    for (dim,test,base), group in families.items():
        d = np.array([e['delta'] for e in group])
        w = 1/np.array([e['diff_var'] for e in group])
        stat = float(np.sum(w*(d - np.average(d,weights=w))**2))
        df = len(group)-1
        tests.append(dict(dim=dim, test=test, base=base, q=stat, df=df, p=float(chi2.sf(stat,df))))
    holm(tests)
    policy = read(cx,'SELECT * FROM category_policy ORDER BY grp')
    fixed = {k:sum(r['weight']*r[k] for r in policy)
             for k in ['men_cr','base_cr','match_cr','women_cr']}
    diff = sum(r['switch_gain'] for r in policy)
    half = Z95*sqrt(sum(r['switch_var'] for r in policy))
    fixed.update(diff=diff,lo=diff-half,hi=diff+half)
    plans = [dict(base=arm, p0=overall[arm]['cr'], mde=i/10000, power=power,
                  per_arm=sample_plan(overall[arm]['cr'],i/10000,power))
             for arm in (0,1,2) for power in (.8,.9) for i in range(5,61)]
    return dict(qc=qc,balance=bal,metrics=metrics,duplicate_demo=dup,comparisons=effects,
                interaction=tests,policy=policy,fixed=fixed,plans=plans,replicates=B)

