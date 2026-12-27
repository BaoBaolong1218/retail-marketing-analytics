-- RE:TAIL / 01   SQLite 3.37+
-- raw 由 run.py 按 CSV 顺序导入，row_no 仅为文件行序，不能当客户 ID。
-- 字段相同并不代表重复入组。ROW_NUMBER 只用于诊断和敏感性对照。
CREATE TABLE qc AS
WITH numbered AS (
    SELECT *, ROW_NUMBER() OVER (
        PARTITION BY recency, history_segment, history, mens, womens,
                     zip_code, newbie, channel, segment, visit, conversion, spend
        ORDER BY row_no
    ) AS copy_no
    FROM raw
)
SELECT COUNT(*) AS n,
       SUM(CASE WHEN recency IS NULL OR history_segment IS NULL OR history IS NULL
                  OR mens IS NULL OR womens IS NULL OR zip_code IS NULL OR newbie IS NULL
                  OR channel IS NULL OR segment IS NULL OR visit IS NULL
                  OR conversion IS NULL OR spend IS NULL THEN 1 ELSE 0 END) AS missing_rows,
       SUM(CASE WHEN recency NOT BETWEEN 1 AND 12 OR history < 0 OR spend < 0
                  OR mens NOT IN (0,1) OR womens NOT IN (0,1) OR mens+womens=0
                  OR newbie NOT IN (0,1) OR visit NOT IN (0,1) OR conversion NOT IN (0,1)
                  OR segment NOT IN ('No E-Mail','Mens E-Mail','Womens E-Mail')
                  OR channel NOT IN ('Phone','Web','Multichannel')
                  OR zip_code NOT IN ('Surburban','Suburban','Rural','Urban')
                  OR ABS(100*spend-ROUND(100*spend))>0.00001
                THEN 1 ELSE 0 END) AS invalid,
       SUM(visit < conversion) AS purchase_no_visit,
       SUM((spend>0) <> conversion) AS amount_inconsistent,
       SUM(copy_no>1) AS identical,
       SUM(CASE WHEN copy_no>1 THEN conversion ELSE 0 END) AS identical_buyers,
       SUM(visit) AS visits, SUM(conversion) AS buyers,
       SUM(CAST(ROUND(100*spend) AS INTEGER)) AS cents
FROM numbered;

-- 历史金额分组使用原始分档的编号，规避边界值四舍五入的差异。
-- 邮件主题、历史品类都不代表收件人性别。
CREATE TABLE customers AS
SELECT row_no,
       CASE segment WHEN 'No E-Mail' THEN 0
                    WHEN 'Mens E-Mail' THEN 1
                    WHEN 'Womens E-Mail' THEN 2 END AS arm,
       CASE WHEN mens=1 AND womens=1 THEN 'both'
            WHEN mens=1 THEN 'men' WHEN womens=1 THEN 'women' END AS pref,
       CASE channel WHEN 'Phone' THEN 'phone' WHEN 'Web' THEN 'web'
                    WHEN 'Multichannel' THEN 'multi' END AS channel,
       CASE WHEN recency<=3 THEN 'r1' WHEN recency<=6 THEN 'r2'
            WHEN recency<=9 THEN 'r3' ELSE 'r4' END AS recent,
       CASE WHEN SUBSTR(history_segment,1,1)='1' THEN 'h1'
            WHEN SUBSTR(history_segment,1,1) IN ('2','3') THEN 'h2'
            ELSE 'h3' END AS valband,
       CASE WHEN newbie=1 THEN 'new' ELSE 'prior' END AS tenure,
       CASE WHEN zip_code IN ('Surburban','Suburban') THEN 'suburban'
            ELSE LOWER(zip_code) END AS area,
       recency, history, mens, womens, newbie, visit, conversion,
       CAST(ROUND(spend*100) AS INTEGER) AS cents
FROM raw;
CREATE UNIQUE INDEX idx_row ON customers(row_no);
CREATE INDEX idx_arm_pref ON customers(arm,pref);

-- 反事实数据清洗演示。此处 DISTINCT 的结果不参与主分析。
CREATE TABLE duplicate_demo AS
WITH unique_rows AS (
    SELECT DISTINCT recency, history_segment, history, mens, womens, zip_code,
                    newbie, channel, segment, visit, conversion, spend FROM raw
), stages AS (
    SELECT 'kept' AS stage, segment, conversion FROM raw
    UNION ALL
    SELECT 'distinct', segment, conversion FROM unique_rows
), rates AS (
    SELECT stage, CASE segment WHEN 'No E-Mail' THEN 0 WHEN 'Mens E-Mail' THEN 1
                               WHEN 'Womens E-Mail' THEN 2 END AS arm,
           COUNT(*) AS n, SUM(conversion) AS buyers, AVG(conversion) AS cr
    FROM stages GROUP BY stage,segment
)
SELECT *, cr-FIRST_VALUE(cr) OVER(PARTITION BY stage ORDER BY arm) AS diff
FROM rates;

-- 浏览器的 SQL 数据库只嵌入汇总量，保留 N、总额和平方和，可以重算均值及方差。
CREATE TABLE cells AS
SELECT arm,pref,channel,recent,valband,tenure,area,COUNT(*) AS n,
       SUM(visit) AS visitors, SUM(conversion) AS buyers,
       SUM(cents) AS cents, SUM(1.0*cents*cents) AS cents2
FROM customers
GROUP BY arm,pref,channel,recent,valband,tenure,area;

