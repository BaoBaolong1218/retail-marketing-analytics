const bin=id=>Uint8Array.from(atob($('#'+id).textContent.trim()),v=>v.charCodeAt(0));
function modal(id){
 const el=$(id);
 if(!el.open)el.showModal();
 el.scrollTop=0;
}
const inlineSQL=(k,label='用 SQL 复算')=>`<button class="inline" data-sql="${k}">${icon('code')} ${label}${icon('upRight')}</button>`;
function openMethod(key){
 const methods={
 design:['数据与方法',`<h3>追踪两周内的老客复购</h3>
 <p>Kevin Hillstrom 于 2008 年公开了这场服装零售随机实验。研究对象是过去 12 个月至少消费过一次的 64,000 人。每名客户等概率进入不发、发男装或发女装邮件的一组。</p>
 <div class="inset"><strong>主要问题</strong><br>与不发送相比，给全体历史客户发一封邮件，两周内能多带来多少位买家？这里用两周内“是否购买”来衡量，同一人多笔交易仍只算一名买家。</div>
 <h3>先随机分组，再观察结果</h3><p>按最初分组分析，未访问、未购买者也保留在分母。数据只记录分配到哪种邮件，不观察打开、实际送达或点击。两种主题不代表客户性别，也不能推出购买的具体品类。</p>
 <h3>如何判断差异</h3><p>本次复盘将购买率设为主要指标。三次两两比较使用双侧比例 Z 检验，按 Holm 方法校正。率差的 95% 区间采用未合并标准误。人均增收另做 10,000 次组内 Bootstrap。所有区间均为单项区间。</p>
 <p>本分析复盘已有的历史随机实验，未参与原始投放。市场、渠道、客群与成本变动都会影响结果向今天的迁移。</p>
 <h3>数据出处</h3><p><a href="https://blog.minethatdata.com/2008/03/" target="_blank" rel="noopener noreferrer">MineThatData 原始说明（3 月 20 日） ↗</a><br><a href="https://www.tensorflow.org/datasets/catalog/hillstrom" target="_blank" rel="noopener noreferrer">TensorFlow Datasets 收录页 ↗</a><br><a href="https://github.com/W-Tran/uplift-modelling/tree/master/data/hillstrom" target="_blank" rel="noopener noreferrer">原始 CSV 镜像 ↗</a></p>
 <button class="inline" data-method="quality">查看质量检查 ${icon('right')}</button>${inlineSQL('overall')}<button class="inline" id="lic">下载字体与 SQL 引擎许可 ${icon('download')}</button>`],
 quality:['实验质检',`<h3>三组分流接近等比例</h3>
 <div class="t-wrap">${table(['策略','入组人数','实际占比'],M.map(r=>[NAMES[r.arm],num(r.n),pct(r.n/D.qc.n)]))}</div>
 <p>按 1∶1∶1 预期比例检验，分流卡方检验 p = ${num(D.qc.srm,3)}。比较购买间隔、历史消费及类别标记等 12 个实验前特征，最大绝对标准化均差为 ${num(D.qc.max_smd,3)}。未见明显分流异常。</p>
 <h3>为什么保留 6,562 条同值记录？</h3>
 <p>12 个字段完全相同的额外记录中，购买人数为零。原表没有客户 ID，字段相同无法认定为同一人。主分析按发布口径保留所有客户。</p>
 <div class="seg" id="dedup" role="group" aria-label="数据处理对比"><button data-stage="kept" aria-pressed="true">保留全样本</button><button data-stage="distinct" aria-pressed="false">按全字段去重</button></div>
 <div class="inset" id="dedupOut" aria-live="polite"></div>${inlineSQL('duplicates','核查两种口径')}
 <h3>其他一致性检查</h3><p>缺失记录 ${D.qc.missing_rows} 行，字段异常 ${D.qc.invalid} 行，购买但未访问 ${D.qc.purchase_no_visit} 行，消费金额与购买标记不一致 ${D.qc.amount_inconsistent} 行。共 ${num(D.qc.visits)} 人访问，${num(D.qc.buyers)} 人购买。</p>
 <p>原数据将郊区写为 Surburban，处理时统一映射为 suburban。金额转换为整数美分后汇总。</p>`],
 breakdown:['转化率拆解',`<h3>整体购买率 = 访问率 × 访客购买率</h3>
 <p>全部买家都有访问记录。用男装邮件作例子，把两组的指标分别相乘，可以还原各自的购买率。</p>
 <div class="t-wrap">${table(['组别','访问率','访客购买率','购买率'],M.map(r=>[NAMES[r.arm],pct(r.vr),pct(r.vc),pct(r.cr,3)]))}</div>
 <p>先替换访问率与先替换访客购买率会得到不同的分摊结果。对两种顺序取平均，可以将交叉项平分给两部分。</p>
 <div class="inset"><strong>访问率部分</strong><br>访问率之差 × 两组访客购买率均值<br>≈ +0.4691 个百分点<br><br><strong>访客购买率部分</strong><br>访客购买率之差 × 两组访问率均值<br>≈ +0.2114 个百分点</div>
 <p>两项相加约为 0.6805 个百分点。邮件本身会影响谁来访问，不能把分解比例当作两条独立因果路径。显示数值经四舍五入，计算使用原始精度。</p>${inlineSQL('path')}`],
 matching:['品类策略对照',`<h3>只改变一类客户的邮件</h3>
 <p>策略一给所有人发男装邮件。策略二对过去只买过女装的人改发女装邮件，其余人仍发男装邮件。这样就能精确界定两种方案的差异。</p>
 <div class="t-wrap">${table(['历史品类','全体占比','男装组购买率','女装组购买率'],D.policy.map(r=>[LABEL[r.grp],pct(r.weight),pct(r.men_cr,3),pct(r.women_cr,3)]))}</div>
 <p>用全体 64,000 人中的品类占比加权，统一男装预计每万人有 ${num(D.fixed.men_cr*10000,1)} 位买家，品类匹配约为 ${num(D.fixed.match_cr*10000,1)} 位。加权后总体比例与直接按组计算会略有差异。</p>
 <div class="inset"><strong>品类匹配减去统一男装</strong><br>每万人 ${signed(D.fixed.diff*10000)} 位买家<br>95% 区间为 ${num(D.fixed.lo*10000,1)} 至 ${num(D.fixed.hi*10000,1)} 人。</div>
 <p>只有占比 44.90% 的单女装客群发生切换。固定人群结构后，策略差的标准误等于该客群的购买率差标准误乘以其权重。区间覆盖零，无法确认额外细分有益。</p>${inlineSQL('rule')}`],
 interaction:['如何读客群差异',`<h3>行内看增量，行间看交互</h3><p>每一行都在同一类客户中比较两种策略。点表示每万名客户的购买率差，横线为单项 95% 置信区间，竖直实线代表没有差异。</p>
 <p>点离零越远，估计差异越大。横线越长，不确定性越大。某一层显著、另一层不显著，不能据此断言两层的效果不同。</p>
 <h3>六个维度，三组对照</h3>
 <p>用逆方差加权的异质性 Q 检验比较同一维度下各层绝对率差，再对 18 项检验做 Holm 校正。最小校正 p 值为 ${num(Math.min(...D.interaction.map(r=>r.holm)),3)}，尚未确认受益程度因客群而异。</p>
 <div class="inset">分群仅使用投放前的字段。购买间隔为距上次购买的月数，历史消费按发布者的金额分档合并，新客标记表示过去一年是否成为新客户。地区根据原始邮编类型分类。</div>${inlineSQL('segment')}`],
 model:['模型与留出验证',`<h3>谁会买，谁会因为邮件多买？</h3>
 <p>仅使用男装和不发邮件的 42,613 人，按组分层随机划分。训练集 ${num(D.split.train)} 人，留出集 ${num(D.split.test)} 人，其中 ${D.split.test_buyers} 人购买。</p>
 <p>在训练集分别拟合两组带 L2 正则的逻辑回归。仅用实验前特征，包括购买间隔、对数历史消费、品类、地区、新客及渠道。标准化参数只在训练集拟合。</p>
 <div class="inset"><b>购买概率排序</b>用预测的发信后购买概率。<br><b>增量排序</b>用预测的发信购买概率减去预测的不发购买概率，即双模型 T-Learner。<br><b>随机触达</b>按留出集全体购买率差乘触达比例。</div>
 <p>SQL 按预测分数分十档，先定名单，再比较名单内实际随机分配的两组购买率。名单内差值乘覆盖率和 10,000，得到每万名候选客户的预计增量。</p>
 <p>相对随机的差值区间计入名单与全体样本的重叠，条件于本次模型和划分。不同覆盖比例是探索结果，不用于宣布最优阈值。用连续 30 个种子重复划分作方向检查，包含本次划分。</p>${inlineSQL('model')}`],
 cost:['从增收到净增贡献',`<h3>先算能承担的单封成本</h3>
 <p>以不发邮件为基线，计算每名入组客户的销售额差。未购买者消费金额为零，分母中仍保留这些客户。</p>
 <div class="t-wrap">${table(['邮件组','人均增收','Bootstrap 95% 区间'],['10','20'].map(k=>{const e=getEffect(k);return [NAMES[e.test],usd(e.rev,3),usd(e.boot_lo,3)+' 至 '+usd(e.boot_hi,3)]}))}</div>
 <div class="inset"><b>单封保本成本</b> = 人均增收 × 贡献毛利率<br><b>净增贡献</b> = （单封保本成本 − 单封综合成本）× 发送人数</div>
 <p>每人一封，按固定贡献毛利率折算，单封综合成本可含发送、制作和优惠等尚未计入毛利的费用。请避免重复扣费。</p>
 <p>95% 区间由两组分别按客户重抽样 10,000 次取得。区间只反映增收估计的抽样不确定性，未考虑未来客群、成本或退订损失的变化。原表不提供真实毛利和成本，测算不能写成实际利润。</p><p>各金额独立四舍五入，合计按未取整数据计算。</p>`],
 plan:['下一轮实验设计',`<h3>先锁定目标，再确定样本量</h3><p>建议按客户随机 1∶1 分流，比较男装邮件与不发邮件。若已采用某一邮件，可把它选作基准，测算挑战版本所需人数。</p>
 <p>最小可检测提升用绝对百分点表示。历史基准购买率仅供规划，执行前应替换为近期值。样本量按两个独立比例的双侧正态近似计算，每组向上取整。</p>
 <div class="inset">设基准购买率为 p₀，目标为 p₁，均值为 m，差值为 d。<br>每组人数 ≈ [1.96 × √(2m(1−m)) + z × √(p₀(1−p₀)+p₁(1−p₁))]² / d²。<br>80% 功效对应 z ≈ 0.842，90% 对应 1.282。</div>
 <h3>决策规则</h3><p>完成预定入组，等每人满 14 天再检验。以购买率为主指标，按实际成本核算净增贡献，投放前确定可接受的退订、投诉上限。只有增量可信、贡献为正且风险指标达标时才扩大投放。</p><p>这里的样本量只保证购买率检验的目标功效，若要求同时验证净增贡献或非劣效界限，需另做样本量设计。</p>`]
 };
 if(key.startsWith('arm')){
  const r=M[+key.slice(-1)];
  methods[key]=[NAMES[r.arm],`<h3>两周内的实际表现</h3><div class="t-wrap">${table(['指标','观测值'],[['随机入组',num(r.n)+' 人'],['到站访问',num(r.v)+' 人'],['购买',num(r.b)+' 人'],['访问率',pct(r.vr)],['购买率',pct(r.cr,3)],['访客购买率',pct(r.vc)],['销售额',usd(r.sales)],['每入组客户销售额',usd(r.rpu,3)],['每位买家的消费额',usd(r.per_buyer)]])}</div><p>每位买家的消费额为总销售额除以买家数。订单笔数未知，无法计算每笔订单金额。</p>${inlineSQL('overall')}`]
 }
 if(!methods[key])return;
 txt('#methodLabel',methods[key][0]);html('#methodDetails',methods[key][1]);modal('#method');
 if(key==='quality'){
   function diff(stage){const s=D.duplicate_demo.filter(x=>x.stage===stage),r=s.find(v=>v.arm===1);
    html('#dedupOut',`合计 ${num(s.reduce((x,a)=>x+a.n,0))} 条记录，男装邮件购买率 ${pct(r.cr,3)}。<br>对比不发邮件，每万人约多 <strong>${num(r.diff*10000,1)} 位买家</strong>。${stage==='distinct'?'去重后分母缩小，增量被放大约 10.6%。此口径不用于决策。':'这是主分析口径。'}`)}
   switcher('#dedup','stage',diff);diff('kept')
 }
 if(key==='design')$('#lic').onclick=()=>saveFile('RETAIL_licenses.txt',$('#licenses').textContent)
}
