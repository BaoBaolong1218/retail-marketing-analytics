function buildModel(){
 const uptake=$('#coverage');
 function render(){
  const band=+uptake.value;
  const selected=k=>D.curve.find(x=>x.model===k&&x.band===band);
  const u=selected('uplift'),res=selected('response'),r=D.stability.find(x=>x.band===band&&x.model==='uplift');
  txt('#coverageN',band*10+'%');setRange(uptake);
  const mobile=window.innerWidth<610,w=mobile?354:624,h=mobile?222:246;
  const X=i=>33+(w-51)*i/10,Y=v=>h-32-(h-55)*v/70;
  const coords=(key,val)=>['M',X(0),Y(0),'L',...D.curve.filter(row=>row.model===key).map(r=>X(r.band)+' '+Y(r[val]))].join(' ');
  const path=(key,val,color,dash='')=>`<path d="${coords(key,val)}" stroke="${color}" stroke-width="${dash?1.6:2.6}" stroke-dasharray="${dash}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
  const dot=(value,color)=>`<circle cx="${X(band)}" cy="${Y(value)}" r="4.5" fill="${color}" stroke="#fffefa" stroke-width="1.8"/>`;
  html('#modelChart',`<svg role="img" aria-label="三种策略在不同覆盖比例下，每万名候选客户估计新增的买家人数" viewBox="0 0 ${w} ${h}">
   ${[0,20,40,60].map(y=>`<path d="M${X(0)} ${Y(y)}H${X(10)}" stroke="#d6d2c9" stroke-dasharray="3 4"/><text x="22" y="${Y(y)+4}" text-anchor="end" fill="#69635d" font-size="11">${y}</text>`).join('')}
   ${[0,2,4,6,8,10].map(x=>`<text x="${X(x)}" y="${h-9}" font-size="11" text-anchor="middle" fill="#69635d">${x*10}%</text>`).join('')}
   <path d="M${X(band)} 17V${Y(0)}" stroke="#a79b8c" stroke-width="1.2"/>
   ${path('uplift','random_gain','#56595a','4 5')}${path('response','gain','#aa7c4e')}${path('uplift','gain','#bc3523')}
   ${dot(u.random_gain,'#56595a')}${dot(res.gain,'#aa7c4e')}${dot(u.gain,'#bc3523')}
   ${Array.from({length:10},(_,i)=>`<rect x="${X(i+.5)}" y="5" width="${(w-51)/10}" height="${h-5}" data-step="${i+1}" fill="transparent" style="cursor:pointer"><title>覆盖 ${(i+1)*10}%</title></rect>`).join('')}
  </svg>`);
  const data=table(['触达策略','新增买家','较随机多增'],[['增量排序',num(u.gain,1),signed(u.extra,1)],['购买概率',num(res.gain,1),signed(res.extra,1)],['随机触达',num(u.random_gain,1),'—']]);
  const exp=band===10?'全部触达时，三种策略使用同一批客户，排序不再改变结果。':`增量排序相对随机触达的差值为 <b>${signed(u.extra,1)} 人</b>，95% 区间为 ${num(u.lo,1)} 至 ${num(u.hi,1)} 人，尚未显示稳定优势。`;
  const note=band===10?'这里展示的是留出集，增量会与全样本略有不同。':`含本次在内共 30 次划分，其中 ${r.positive} 次差值为正，中位数为 ${signed(r.median,1)} 人。划分间有重叠，只检查敏感性。`;
  html('#modelReport',`<strong>每万人约发 ${num(band*1000)} 封</strong>${data}<p>${exp}</p><small>${note}</small>`)
 }
 $('#modelChart').onclick=e=>{if(e.target.dataset.step){uptake.value=e.target.dataset.step;render()}};
 $('#modelSQL').onclick=()=>openLab('model',D.examples.model.query.replace('band IN (1,3,5,10)','band = '+Number(uptake.value)));
 onRange('coverage',render);render();
 window.addEventListener('resize',()=>{if($('#model').open)render()});
 $('#model').addEventListener('toggle',()=>{if($('#model').open)render()});
}
function buildBudget(){
 let arm=1;
 const inf=()=>({r:getEffect(String(arm)+'0'),n:+$('#volume').value,g:+$('#margin').value/100,c:+$('#cost').value/100});
 function render(){
  const {r,n,g,c}=inf();
  txt('#volumeN',num(n)+' 人');txt('#marginN',pct(g,0));txt('#costN',usd(c));
  const value=r.rev*g,net=(value-c)*n,lo=(r.boot_lo*g-c)*n,hi=(r.boot_hi*g-c)*n;
  const status=lo>0?'区间为正':hi<0?'区间为负':'区间跨零';
  html('#liveNet',`<span>预计净增贡献 <small>${status}</small></span><b>${usd(net,0,true)}</b>`);
  const verdict=lo>0?'可进入小规模验证':hi<0?'暂停投放，先降成本':net>0?'有盈利空间，暂缓扩大':'先降成本，再验证';
  press('.scenarios','fee',Math.round(c*100));
  const priceRow=(label,num)=>`<div class="rc-line"><span>${label}</span><b>${num}</b></div>`;
  html('#receipt',`<div class="rc-top"><b>RE<span>:</span>TAIL</b><span>情景测算 &nbsp; / &nbsp; USD</span></div>
  <div class="rc-head"><h3>${NAMES[arm]}</h3><span>${num(n)} 封</span></div>
  ${priceRow('预计新增买家',num(n*r.delta,1)+' 人')}
  ${priceRow('增量销售额',usd(n*r.rev,0))}
  ${priceRow('增量贡献毛利',usd(n*value,0))}
  ${priceRow('减去投放成本',usd(-n*c,0))}
  <div class="total"><span>预计净增贡献</span><strong>${usd(net,0,true)}</strong></div>
  <div class="interval">95% 区间 &nbsp; ${usd(lo,0)} 至 ${usd(hi,0)}</div>
  <div class="per"><span>单封保本成本 <b>${usd(value,3)}</b></span><em class="${lo>0?'safe':hi<0?'loss':'risk'}">${status}</em></div>
  <div class="barcode" aria-hidden="true"></div>`);
  const advice=lo>0?'按本次增收区间下限估算，贡献毛利仍能覆盖成本。建议先验证实际送达、退订和回款。':hi<0?'即使采用本次增收区间上限，贡献毛利也不足以覆盖成本。':`单封成本在 ${usd(r.boot_lo*g,3)} 至 ${usd(r.boot_hi*g,3)} 之间时，净增贡献区间跨过零。核实成本后再决定是否扩大。`;
  html('#advice',`<b>${verdict}。</b>${advice}`)
 }
 function refresh(){['volume','cost','margin'].forEach(k=>setRange($('#'+k)));press('#budgetSwitch','budget',arm);render()}
 switcher('#budgetSwitch','budget',x=>{arm=+x;render()});
 switcher('.scenarios','fee',x=>{$('#cost').value=x;refresh()});
 $('#resetBudget').onclick=()=>{arm=1;['volume','cost','margin'].forEach(k=>$('#'+k).value=$('#'+k).defaultValue);refresh()};
 ['volume','cost','margin'].forEach(k=>onRange(k,render));
 $('#costSql').onclick=()=>{const {n,g,c}=inf();openLab('cost',D.examples.cost.query.replace('0.30 AS',g.toFixed(2)+' AS').replace('0.20 AS',c.toFixed(2)+' AS').replace('10000 AS',n+' AS').replace('base=0 ORDER','base=0 AND test='+arm+' ORDER'))};
 refresh()
}
function buildPlan(){
 let power=.8;
 function render(){
  const mde=+$('#mde').value,baseline=+$('#baseline').value;
  const row=D.plans.find(r=>r.base===baseline&&Math.round(r.mde*10000)===mde&&r.power===power);
  txt('#mdeN',num(row.mde*100,2)+' 个百分点');
  const target=baseline===0?'男装邮件':'新版本邮件';
  html('#planOut',`<div class="plan-tag">${target} vs ${NAMES[baseline]} &nbsp; / &nbsp; 两组等量分流</div><div class="plan-number"><strong>${num(row.per_arm)}</strong> 人 / 组</div><p>按 ${pct(row.p0,3)} 的基准购买率，检出提升至 ${pct(row.p0+row.mde,3)} 所需样本约为 <b>${num(2*row.per_arm)} 人</b>。双侧显著性水平为 5%。</p>`);
 }
 switcher('#powers','power',k=>{power=+k;render()});$('#baseline').onchange=render;onRange('mde',render);render()
}
