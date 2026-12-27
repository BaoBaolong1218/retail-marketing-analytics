function buildExperiment(){
 const labels={cr:['购买率',r=>pct(r.cr,3),'购买人数 ÷ 全部入组客户数'],vr:['访问率',r=>pct(r.vr),'访问人数 ÷ 全部入组客户数'],rpu:['人均销售额',r=>usd(r.rpu),'销售额 ÷ 全部入组客户数']};
 const opts=PAIRS.map(k=>`<option value="${k}">${codePair(k)}</option>`).join('');
 html('#compare',opts);html('#groupCompare',opts);
 function plot(metric='cr'){
  const [label,fmt,note]=labels[metric];
  const max={cr:.016,vr:.20,rpu:1.60}[metric];
  const tick=x=>metric==='rpu'?usd(x,1):pct(x,metric==='cr'?2:0);
  const lead=['C','A','B'];
  html('#armChart',M.map(r=>{
   const hint=metric==='rpu'?usd(r.sales)+' ÷ '+num(r.n):num(r[metric==='vr'?'v':'b'])+' / '+num(r.n)+' 人';
   return `<button class="arm arm-${r.arm}" data-arm="${r.arm}" aria-label="${NAMES[r.arm]}，${label} ${fmt(r)}，查看详细数据"><span class="arm-name"><i>${lead[r.arm]}</i>${NAMES[r.arm]}</span><span class="arm-mid"><span class="track"><span style="width:${r[metric]/max*100}%"></span></span><small>${hint}</small></span><strong>${fmt(r)}</strong></button>`
  }).join('')+`<div class="axis-row"><div>${Array.from({length:5},(_,i)=>'<span>'+tick(max*i/4)+'</span>').join('')}</div></div>`);
  txt('#metricNote',note);
  $$('.arm').forEach(b=>b.onclick=()=>openMethod('arm'+b.dataset.arm));
 }
 function contrast(pair){
  const r=getEffect(pair),val=r.per10k, low=r.lo*10000, high=r.hi*10000;
  const range=`<div class="confidence"><div class="axis-line"><div class="ci-length" style="left:${low}%;width:${high-low}%"></div><i style="left:${val}%"></i></div><div class="ends"><span>0</span><span>25</span><span>50</span><span>75</span><span>100 人</span></div></div>`;
  html('#contrast',`<div class="contrast-inner"><div class="main-effect"><strong>${signed(val,0)}</strong>人<span>每万名客户</span><button class="crowd-link" id="crowdOpen" aria-label="打开万人对照点阵图"><i class="dot-key"></i> 看点阵</button></div>
  <div class="ci-key">95% 置信区间 <b>${num(low)} 至 ${num(high)} 人</b></div>${range}
  <div class="contrast-sub"><div><span>购买率差</span><strong>${signed(r.delta*100,3)} <small>个百分点</small></strong></div><div><span>Holm 校正后</span><strong>p ${pval(r.holm)}</strong></div></div></div>`)
  $('#crowdOpen').onclick=()=>crowdOpen(pair)
 }
 plot();switcher('#metricSwitch','metric',plot);contrast('10');$('#compare').onchange=e=>contrast(e.target.value);
 const cols=['组别','入组','访问','购买','访问率','购买率','访客购买率','销售额','人均销售额'];
 const rows=M.map(r=>[NAMES[r.arm],num(r.n),num(r.v),num(r.b),pct(r.vr),pct(r.cr,3),pct(r.vc),usd(r.sales),usd(r.rpu)]);
 html('#numbers',table(cols,rows));
 $('#armCsv').onclick=()=>downloadCSV('RETAIL_arms.csv',cols,M.map(r=>[NAMES[r.arm],r.n,r.v,r.b,pct(r.vr,4),pct(r.cr,5),pct(r.vc,4),r.sales,r.rpu]));
 html('#tests',table(['比较','绝对差（百分点）','95% 区间（百分点）','Holm p 值','人均增收','增收 95% 区间'],PAIRS.map(k=>{const r=getEffect(k);return [codePair(k),signed(r.delta*100,4),num(r.lo*100,3)+' 至 '+num(r.hi*100,3),r.holm<.00001?r.holm.toExponential(2):num(r.holm,6),usd(r.rev,3),usd(r.boot_lo,3)+' 至 '+usd(r.boot_hi,3)]})));
}
function buildPath(){
 let arm=1,focus=0;
 const tags=['访问率变化','访客购买率变化'];
 const circle=(r,deg)=>[180+r*Math.sin(deg*Math.PI/180),180-r*Math.cos(deg*Math.PI/180)];
 function plot(){
  const c=M[0],t=M[arm],e=getEffect(''+arm+'0'),sh=e.share;
  const arcs=[sh,1-sh],values=[e.visit_part,e.vc_part],metrics=['vr','vc'];
  const lines=Array.from({length:144},(_,i)=>{
   const active=i<Math.round(sh*144),f=active===!focus;
   const a=circle(f?130:139,i*2.5),b=circle(164,i*2.5);
   return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${active?'#f46646':'#e5c9a9'}" stroke-opacity="${f?1:.62}" stroke-width="${f?3.8:2.8}" style="animation-delay:${i*3}ms"/>`;
  }).join('');
  html('#ring',`<circle cx="180" cy="180" r="176" stroke="#ffffff27" fill="none" stroke-dasharray="1.8 5.9"/>${lines}`);
  txt('#dialTitle',tags[focus]);html('#dialValue',num(arcs[focus]*100,1)+'<small>%</small>');txt('#dialSub','对应每万人约 '+num(values[focus]*10000)+' 位买家');
  html('#pathRows',metrics.map((metric,i)=>`<button data-slice="${i}" aria-pressed="${i===focus}" class="factor f${i}"><span class="factor-title"><i></i>${tags[i]}<b>${pct(arcs[i],1)}</b></span><span class="factor-nums"><span>${pct(c[metric])}</span>${icon('right')}<strong>${pct(t[metric])}</strong></span><span class="factor-diff">${signed((t[metric]-c[metric])*100,2)} 个百分点</span></button>`).join(''));
  txt('#pathNote',`与不发邮件相比，${NAMES[arm]}每万人约多 ${num(e.per10k)} 位买家。按两种替换顺序取平均，访问率变化对应约 ${num(e.visit_part*10000)} 人，访客购买率变化对应约 ${num(e.vc_part*10000)} 人。访客构成也可能改变，这一拆解只描述差异。`);
 }
 plot();
 switcher('#pathSwitch','path',a=>{arm=+a;focus=0;plot()});
 switcher('#pathRows','slice',k=>{const byKey=$('#pathRows').contains(document.activeElement)&&document.activeElement.matches(':focus-visible');focus=+k;plot();if(byKey)$$('.factor')[focus].focus({preventScroll:true})});
}
function buildSegments(){
 let dim='pref',pair='10',selected='both';
 html('#dimSwitch',Object.entries(GROUPS).map(([k,a])=>`<button data-dim="${k}" aria-pressed="${dim===k}">${a[0]}</button>`).join(''));
 function detail(){
  const e=getEffect(pair,selected),group=D.metrics.filter(r=>r.grp===selected);
  const n=group.reduce((a,r)=>a+r.n,0);
  const special=dim==='pref'&&pair==='10'&&selected==='both';
  const note=special?'点估计较高，但总共只有 6,448 人。扩大样本后再验证优先触达的价值。':e.lo<=0&&e.hi>=0?'区间覆盖零，当前数据仍允许正向或负向效果。':'该层区间未跨零。判断不同客群间的差异，还要看整体交互检验。';
  const rates=pair.split('').map(a=>{const r=group.find(g=>g.arm===+a);return `<div class="spot-rate"><span>${NAMES[a]}</span><span>${r.b} / ${num(r.n)}</span><b>${pct(r.cr,3)}</b></div>`}).join('');
  html('#spotlight',`<div class="spot-heading"><h3>${LABEL[selected]}</h3><span>${num(n)} 人 · 三组合计</span></div><div class="spot-big">${signed(e.per10k,1)}<small> 人 / 万人</small></div>${rates}<p>${note}</p>`);
  press('#forest','grp',selected);
 }
 function plot(){
  const rows=GROUPS[dim].slice(1).map(grp=>getEffect(pair,grp));
  const minimum=Math.min(-10,...rows.map(e=>e.lo*1e4)),maximum=Math.max(10,...rows.map(e=>e.hi*1e4));
  const step=(maximum-minimum)>215?75:(maximum-minimum)>120?50:25;
  const left=Math.floor(minimum/step)*step,right=Math.ceil(maximum/step)*step;
  const x=value=>(value-left)*100/(right-left);
  let tick='',grid='';
  for(let i=left;i<=right;i+=step){
   tick+=`<span class="${i===0?'origin':''}" style="left:${x(i)}%">${i}</span>`;
   grid+=`<i class="gridline ${i===0?'zero':''}" style="left:${x(i)}%"></i>`;
  }
  html('#forest',rows.map(e=>`<button class="forest-row" data-grp="${e.grp}" aria-pressed="${selected===e.grp}"><span class="fore-label">${LABEL[e.grp]}</span><span class="fore-track">${grid}<span class="whisker" style="left:${x(e.lo*1e4)}%;width:${x(e.hi*1e4)-x(e.lo*1e4)}%"></span><i class="estimate" style="left:${x(e.per10k)}%"></i></span><span class="fore-value"><b>${signed(e.per10k,1)}</b><small>${num(e.lo*1e4,1)} 至 ${num(e.hi*1e4,1)}</small></span></button>`).join('')+`<div class="forest-row scale"><span></span><span>${tick}</span><span></span></div>`);
  const t=D.interaction.find(t=>t.dim===dim&&t.test==pair[0]&&t.base==pair[1]);
  html('#groupNote',`点击各行看分组明细。层间差异检验 p ${pval(t.p)}，18 次比较校正后 p ${pval(t.holm)}。<button class="inline" data-method="interaction">如何解读？</button>`);
  detail()
 }
 switcher('#dimSwitch','dim',k=>{dim=k;selected=k==='pref'?'both':GROUPS[k][1];plot()});
 $('#groupCompare').onchange=e=>{pair=e.target.value;plot()};
 switcher('#forest','grp',k=>{selected=k;detail()});
 $('#segmentSQL').onclick=()=>{
   const q=D.examples.segment.query.replace('男装组人数','实验组人数').replace('对照组人数','参照组人数').replace('历史品类',GROUPS[dim][0]).replace("dim='pref'","dim='"+dim+"'").replace('test=1 AND base=0','test='+pair[0]+' AND base='+pair[1]);
   openLab('segment',q)
 };
 plot()
}
