-- RE:TAIL / 02   只依赖 cells，可在本地或浏览器中的 SQLite 复算。
-- 按一个维度切片时所有用户恰好出现一次。不同维度之间绝不能直接相加。
CREATE VIEW metrics AS
WITH slices(dim,grp,arm,n,v,b,ct,ss) AS (
    SELECT 'all','all',arm,n,visitors,buyers,cents,cents2 FROM cells
    UNION ALL SELECT 'pref',pref,arm,n,visitors,buyers,cents,cents2 FROM cells
    UNION ALL SELECT 'recent',recent,arm,n,visitors,buyers,cents,cents2 FROM cells
    UNION ALL SELECT 'valband',valband,arm,n,visitors,buyers,cents,cents2 FROM cells
    UNION ALL SELECT 'channel',channel,arm,n,visitors,buyers,cents,cents2 FROM cells
    UNION ALL SELECT 'tenure',tenure,arm,n,visitors,buyers,cents,cents2 FROM cells
    UNION ALL SELECT 'area',area,arm,n,visitors,buyers,cents,cents2 FROM cells
), totals AS (
    SELECT dim, grp, arm, SUM(n) AS n, SUM(v) AS v, SUM(b) AS b,
           SUM(ct)/100.0 AS sales, SUM(ss)/10000.0 AS sum_sq
    FROM slices
    GROUP BY dim,grp,arm
), kpis AS (
    SELECT *, v*1.0/n AS vr, b*1.0/n AS cr, b*1.0/NULLIF(v,0) AS vc,
           sales/n AS rpu, sales/NULLIF(b,0) AS per_buyer,
           (sum_sq-sales*sales/n)/NULLIF(n-1,0) AS rev_var
    FROM totals
)
SELECT *, cr-FIRST_VALUE(cr) OVER w AS lift,
       rpu-FIRST_VALUE(rpu) OVER w AS rev_delta,
       ROW_NUMBER() OVER(PARTITION BY dim,grp ORDER BY cr DESC,arm) AS rank_cr
FROM kpis
WINDOW w AS (PARTITION BY dim,grp ORDER BY arm);

-- 三种直接比较，第三种以女装邮件为基准。率差单位为比例，乘 100 转成百分点。
CREATE VIEW comparisons AS
WITH pairs(test,base) AS (VALUES(1,0),(2,0),(1,2))
SELECT t.dim,t.grp,p.test,p.base,
       t.n AS nt,c.n AS nc,t.b AS bt,c.b AS bc,
       t.cr-c.cr AS delta, t.cr/NULLIF(c.cr,0)-1 AS relative,
       (t.cr-c.cr)*10000 AS per10k, t.rpu-c.rpu AS rev,
       t.vr-c.vr AS visit_diff, t.vc-c.vc AS vc_diff,
       (t.vr-c.vr)*(t.vc+c.vc)/2 AS visit_part,
       (t.vc-c.vc)*(t.vr+c.vr)/2 AS vc_part,
       t.cr*(1-t.cr)/t.n + c.cr*(1-c.cr)/c.n AS diff_var,
       t.rev_var/t.n + c.rev_var/c.n AS revenue_var
FROM pairs p
JOIN metrics t ON t.arm=p.test
JOIN metrics c ON c.arm=p.base AND c.dim=t.dim AND c.grp=t.grp;

-- 在固定的客户结构下比较“全发男装”和“按历史品类匹配”。
-- 双品类用户仍发男装，差别来自只买女装的用户，因而可直接估计两策略的差。
CREATE VIEW category_policy AS
WITH pop AS (
    SELECT grp, SUM(n) AS users, 1.0*SUM(n)/SUM(SUM(n)) OVER() AS weight
    FROM metrics WHERE dim='pref' GROUP BY grp
)
SELECT p.grp,p.users,p.weight, m.cr AS men_cr,w.cr AS women_cr,c.cr AS base_cr,
       CASE WHEN p.grp='women' THEN w.cr ELSE m.cr END AS match_cr,
       CASE WHEN p.grp='women' THEN p.weight*(w.cr-m.cr) ELSE 0 END AS switch_gain,
       CASE WHEN p.grp='women' THEN p.weight*p.weight*
          (w.cr*(1-w.cr)/w.n + m.cr*(1-m.cr)/m.n) ELSE 0 END AS switch_var
FROM pop p
JOIN metrics m ON m.grp=p.grp AND m.dim='pref' AND m.arm=1
JOIN metrics w ON w.grp=p.grp AND w.dim='pref' AND w.arm=2
JOIN metrics c ON c.grp=p.grp AND c.dim='pref' AND c.arm=0;

