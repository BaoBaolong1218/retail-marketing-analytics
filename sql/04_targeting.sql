-- RE:TAIL / 04   两种名单均只使用评估集上的样本外预测。
-- 同分按预先打乱的行序打破。排序不读取评估集的 arm、conversion。
CREATE TABLE policy_curve AS
WITH scores AS (
    SELECT row_no,tiebreak,'uplift' AS model,p1-p0 AS score FROM holdout
    UNION ALL
    SELECT row_no,tiebreak,'response',p1 FROM holdout
), bands AS (
    SELECT *,NTILE(10) OVER(PARTITION BY model ORDER BY score DESC,tiebreak) AS band
    FROM scores
), bins AS (
    SELECT s.model,s.band,COUNT(*) AS n,
           SUM(c.arm=1) AS nt,SUM(c.arm=0) AS nc,
           SUM(CASE WHEN c.arm=1 THEN c.conversion ELSE 0 END) AS bt,
           SUM(CASE WHEN c.arm=0 THEN c.conversion ELSE 0 END) AS bc,
           AVG(score) AS mean_score
    FROM bands s JOIN customers c USING(row_no)
    GROUP BY s.model,s.band
), cumulative AS (
    SELECT model,band,mean_score,
           SUM(n) OVER w * 1.0/SUM(n) OVER(PARTITION BY model) AS coverage,
           SUM(nt) OVER w AS nt,SUM(nc) OVER w AS nc,
           SUM(bt) OVER w AS bt,SUM(bc) OVER w AS bc
    FROM bins
    WINDOW w AS (PARTITION BY model ORDER BY band ROWS UNBOUNDED PRECEDING)
), effects AS (
    SELECT *,1.0*bt/nt-1.0*bc/nc AS selected_diff,
           FIRST_VALUE(1.0*bt/nt-1.0*bc/nc) OVER(PARTITION BY model ORDER BY band DESC) AS all_diff
    FROM cumulative
)
SELECT *, coverage*selected_diff*10000 AS gain,coverage*all_diff*10000 AS random_gain,
       coverage*(selected_diff-all_diff)*10000 AS extra
FROM effects ORDER BY model,band;
