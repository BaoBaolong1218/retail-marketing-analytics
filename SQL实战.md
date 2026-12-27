# RE:TAIL · SQL 复算练习

下面四题均可在网页「SQL 工作台」或两份成品 SQLite 库中运行。先读题，尝试自己写，再展开参考查询核对。每次运行一个代码块。

## 1　为什么有人算出男装组的购买率是 1.439%？

只用 `cells`，按实验组输出汇总行数、入组人数、买家数、汇总行购买率的简单平均，以及按客户计算的购买率。说明该选哪个指标。

<details>
<summary>查看参考查询和验证结果</summary>

```sql
SELECT arm,
       COUNT(*) AS grouped_rows,
       SUM(n) AS customers,
       SUM(buyers) AS buyers,
       ROUND(AVG(100.0 * buyers / n), 3) AS unweighted_pct,
       ROUND(100.0 * SUM(buyers) / SUM(n), 3) AS customer_pct
FROM cells
GROUP BY arm
ORDER BY arm;
```

| 实验组 | 汇总行 | 客户 | 买家 | 简单平均 | 按客户计算 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 不发 | 528 | 21,306 | 122 | 0.603% | 0.573% |
| 1 男装 | 527 | 21,307 | 267 | 1.439% | 1.253% |
| 2 女装 | 526 | 21,387 | 189 | 0.938% | 0.884% |

每个组合包含的客户数不同，简单平均给每行相同权重。问题关注每一名入组客户，使用总购买人数除以总入组人数。查询中的 100.0 能让 SQLite 进行浮点运算。

</details>

## 2　按历史品类分组，哪个群体的购买增量最高？

从 `cells` 开始，用窗口函数找出各层不发邮件的购买率，再算男装邮件组相对不发组每万人多出的买家。按增量从大到小排序，并附上比较涉及的两组总人数。

<details>
<summary>查看参考查询和验证结果</summary>

```sql
WITH rates AS (
    SELECT pref, arm, SUM(n) AS users,
           1.0 * SUM(buyers) / SUM(n) AS cr
    FROM cells
    WHERE arm IN (0, 1)
    GROUP BY pref, arm
), paired AS (
    SELECT pref, arm,
           SUM(users) OVER (PARTITION BY pref) AS sample_n,
           cr - FIRST_VALUE(cr) OVER (
               PARTITION BY pref ORDER BY arm
           ) AS delta
    FROM rates
)
SELECT pref, sample_n, ROUND(delta * 10000, 2) AS extra_per_10k,
       DENSE_RANK() OVER (ORDER BY delta DESC) AS pos
FROM paired
WHERE arm = 1
ORDER BY pos;
```

| 历史品类 | 两组总人数 | 每万人新增买家 |
| --- | ---: | ---: |
| 两类都买 | 4,330 | 149.94 |
| 只买男装 | 19,196 | 60.10 |
| 只买女装 | 19,087 | 57.22 |

最后再筛选男装组，否则窗口中会丢失不发组。网页上的 6,448 人还包含女装邮件组的 2,118 人。双品类客户点估计较高，但层间效果差异检验的原始 p 值约为 0.073，现有证据还不足以支持优先投放决策。

</details>

## 3　按历史品类匹配邮件，真的更好吗？

使用 `metrics`。让历史上只买过女装的人改收女装邮件，其他人保持男装邮件。固定全体历史品类占比，估计该策略相对统一发男装，每万人会多出多少买家。

<details>
<summary>查看参考查询和验证结果</summary>

```sql
WITH pop AS (
    SELECT grp,
           1.0 * SUM(n) / SUM(SUM(n)) OVER () AS w
    FROM metrics
    WHERE dim = 'pref'
    GROUP BY grp
), paired AS (
    SELECT pop.grp, pop.w, m.cr AS uniform_rate,
           CASE WHEN pop.grp = 'women' THEN f.cr
                ELSE m.cr END AS matched_rate
    FROM pop
    JOIN metrics m ON m.grp = pop.grp AND m.dim = 'pref' AND m.arm = 1
    JOIN metrics f ON f.grp = pop.grp AND f.dim = 'pref' AND f.arm = 2
)
SELECT ROUND(SUM(w * uniform_rate) * 10000, 1) AS uniform_buyers,
       ROUND(SUM(w * matched_rate) * 10000, 1) AS matched_buyers,
       ROUND(SUM(w * (matched_rate - uniform_rate)) * 10000, 1) AS extra
FROM paired;
```

统一发男装的估计值为 125.1 人，品类匹配为 122.4 人，相差 −2.7 人。两种策略共用同一批历史结构权重，避免因样本构成略有不同而影响比较。估计差的 95% 区间为 −15.7 至 +10.3 人，当前无法确认匹配策略有益。

</details>

## 4　预算只够触达三成，模型选人能多带来多少买家？

只用 `targeting` 的人数和覆盖率字段重算三种选择的回测结果，禁止直接读取 `gain`、`extra` 和 `random_gain` 成品列。分母固定为每万名候选客户。

<details>
<summary>查看参考查询和验证结果</summary>

```sql
WITH differences AS (
    SELECT model, band, coverage, nt + nc AS contacts,
           1.0 * bt / nt - 1.0 * bc / nc AS delta
    FROM targeting
    WHERE band IN (3, 10)
), paired AS (
    SELECT a.model, a.contacts,
           a.coverage * 10000 * a.delta AS selected_gain,
           a.coverage * 10000 * b.delta AS baseline_gain
    FROM differences a
    JOIN differences b ON a.model = b.model AND b.band = 10
    WHERE a.band = 3
)
SELECT model, contacts,
       ROUND(selected_gain, 1) AS model_buyers,
       ROUND(baseline_gain, 1) AS random_buyers,
       ROUND(selected_gain - baseline_gain, 1) AS extra
FROM paired
ORDER BY model;
```

| 排序方式 | 入选人数 | 模型预计新增 | 同覆盖率随机预计新增 | 差值 |
| --- | ---: | ---: | ---: | ---: |
| 购买概率 | 5,115 | 9.3 | 18.7 | −9.4 |
| 预测增量 | 5,115 | 16.5 | 18.7 | −2.2 |

这里 `band = 3` 已累计前 3 档，不可再将第 1、2 档相加。候选客户来自 17,046 人的固定留出集，5,115 人为三档累计人数。回测时不能拿全样本的 68.05 人直接乘 30% 作为随机基准。若要核对如何将预测分数分成十档，可阅读 [04_targeting.sql](sql/04_targeting.sql)。

</details>

