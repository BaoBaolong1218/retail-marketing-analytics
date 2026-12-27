-- @overall 三组转化率
WITH totals AS (
  SELECT arm, SUM(n) AS n, SUM(visitors) AS v,
         SUM(buyers) AS b, SUM(cents)/100.0 AS sales
  FROM cells GROUP BY arm
)
SELECT CASE arm WHEN 0 THEN '不发邮件' WHEN 1 THEN '男装邮件'
                ELSE '女装邮件' END AS 策略,
       n AS 入组人数, v AS 访问人数, b AS 购买人数,
       ROUND(100.0*b/n, 3) AS 购买率_pct,
       ROUND(sales/n, 3) AS 人均销售额_USD
FROM totals ORDER BY arm;

-- @lift 万人增量
WITH rates AS (
  SELECT arm, SUM(buyers)*1.0/SUM(n) AS cr
  FROM cells GROUP BY arm
), base AS (
  SELECT *, FIRST_VALUE(cr) OVER (ORDER BY arm) AS c0
  FROM rates
)
SELECT arm AS 组别, ROUND(cr*100, 3) AS 购买率_pct,
       ROUND((cr-c0)*100, 4) AS 提升_百分点,
       ROUND((cr-c0)*10000, 2) AS 每万人新增买家
FROM base ORDER BY arm;

-- @path 转化拆解
SELECT a.arm AS 邮件组,
       ROUND(10000*(a.vr-b.vr)*(a.vc+b.vc)/2, 2) AS 访问贡献_人,
       ROUND(10000*(a.vc-b.vc)*(a.vr+b.vr)/2, 2) AS 访客购买贡献_人,
       ROUND(10000*(a.cr-b.cr), 2) AS 合计每万人增量
FROM metrics a JOIN metrics b ON b.dim=a.dim AND b.grp=a.grp
WHERE a.dim='all' AND a.arm IN (1,2) AND b.arm=0
ORDER BY a.arm;

-- @segment 历史品类
SELECT grp AS 历史品类, nt AS 男装组人数, nc AS 对照组人数,
       ROUND(per10k, 1) AS 每万人新增买家,
       ROUND(lo*10000, 1) AS 区间下限,
       ROUND(hi*10000, 1) AS 区间上限
FROM effects
WHERE dim='pref' AND test=1 AND base=0
ORDER BY per10k DESC;

-- @rule 品类匹配
SELECT ROUND(10000*SUM(weight*men_cr), 1) AS 统一男装_每万买家,
       ROUND(10000*SUM(weight*match_cr), 1) AS 匹配品类_每万买家,
       ROUND(10000*SUM(switch_gain), 1) AS 匹配减统一
FROM category_policy;

-- @model 名单回测
SELECT model AS 选人模型, band*10 AS 覆盖率_pct,
       ROUND(gain, 1) AS 每万候选新增, ROUND(random_gain, 1) AS 随机触达,
       ROUND(extra, 1) AS 相对随机多增, ROUND(lo, 1) AS 差值下限,
       ROUND(hi, 1) AS 差值上限
FROM targeting WHERE band IN (1,3,5,10)
ORDER BY band, model;

-- @cost 成本测算
WITH assumptions AS (
  SELECT 0.30 AS margin, 0.20 AS cost, 10000 AS volume
)
SELECT test AS 邮件组, ROUND(rev*margin, 3) AS 保本单价_USD,
       ROUND((rev*margin-cost)*volume) AS 净增贡献_USD,
       ROUND((boot_lo*margin-cost)*volume) AS 区间下限,
       ROUND((boot_hi*margin-cost)*volume) AS 区间上限
FROM effects CROSS JOIN assumptions
WHERE dim='all' AND base=0 ORDER BY test;

-- @duplicates 去重对照
SELECT stage AS 处理方式, arm AS 组别, n AS 记录数,
       buyers AS 购买人数, ROUND(cr*100, 3) AS 购买率_pct,
       ROUND(diff*10000, 2) AS 每万人新增买家
FROM duplicate_demo
WHERE arm IN (0,1) ORDER BY stage DESC,arm;

