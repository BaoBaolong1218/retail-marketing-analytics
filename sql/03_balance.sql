-- RE:TAIL / 03   处理前可比性。连续变量看均值，分类变量展开为一组指示变量。
-- 检查三种组间比较，输出带符号 SMD 及其绝对值排名，不把平衡当成随机性的证明。
CREATE VIEW balance AS
WITH features(arm,feature,x) AS (
    SELECT arm,'recency',recency FROM customers
    UNION ALL SELECT arm,'history',history FROM customers
    UNION ALL SELECT arm,'mens',mens FROM customers
    UNION ALL SELECT arm,'womens',womens FROM customers
    UNION ALL SELECT arm,'newbie',newbie FROM customers
    UNION ALL SELECT arm,'both',pref='both' FROM customers
    UNION ALL SELECT arm,'phone',channel='phone' FROM customers
    UNION ALL SELECT arm,'web',channel='web' FROM customers
    UNION ALL SELECT arm,'multi',channel='multi' FROM customers
    UNION ALL SELECT arm,'rural',area='rural' FROM customers
    UNION ALL SELECT arm,'suburban',area='suburban' FROM customers
    UNION ALL SELECT arm,'urban',area='urban' FROM customers
), moments AS (
    SELECT arm,feature,AVG(x) AS mu,
           (SUM(x*1.0*x)-SUM(x)*1.0*SUM(x)/COUNT(*))/(COUNT(*)-1) AS s2
    FROM features GROUP BY arm,feature
), pairs(test,base) AS (VALUES(1,0),(2,0),(1,2)),
smds AS (
    SELECT p.test,p.base,t.feature,t.mu AS test_mean,c.mu AS base_mean,
           (t.mu-c.mu)/NULLIF(SQRT((t.s2+c.s2)/2),0) AS smd
    FROM pairs p JOIN moments t ON t.arm=p.test
    JOIN moments c ON c.arm=p.base AND c.feature=t.feature
)
SELECT *,ROW_NUMBER() OVER(PARTITION BY test,base ORDER BY ABS(smd) DESC,feature) AS pos
FROM smds;

