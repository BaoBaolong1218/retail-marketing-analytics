'use strict';
const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>[...p.querySelectorAll(s)];
const D=JSON.parse($('#payload').textContent);
const NAMES=['不发邮件','男装邮件','女装邮件'];
const PAIRS=['10','20','12'];
const GROUPS={pref:['历史品类','men','women','both'],recent:['购买间隔','r1','r2','r3','r4'],valband:['历史消费','h1','h2','h3'],channel:['购买渠道','web','phone','multi'],tenure:['新客标记','new','prior'],area:['居住区域','urban','suburban','rural']};
const LABEL={all:'全体客户',men:'只买男装',women:'只买女装',both:'两类都买',r1:'1–3 个月',r2:'4–6 个月',r3:'7–9 个月',r4:'10–12 个月',h1:'低于 $100',h2:'$100 至不足 $350',h3:'至少 $350',phone:'电话',web:'网站',multi:'多渠道',new:'一年内新客',prior:'其他老客',urban:'城区',suburban:'郊区',rural:'乡村'};
const M=D.metrics.filter(x=>x.dim==='all').sort((a,b)=>a.arm-b.arm);
const getEffect=(pair='10',grp='all')=>D.comparisons.find(r=>r.grp===grp&&String(r.test)+r.base===pair);
const E=getEffect(), reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const num=(x,d=0)=>Number(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(x,d=2)=>num(x*100,d)+'%', signed=(x,d=1)=>x>0?'+'+num(x,d):x<0?'−'+num(-x,d):num(x,d);
const usd=(x,d=2,plus=false)=>(x<0?'−':x>0&&plus?'+':'')+'$'+num(Math.abs(x),d);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const html=(s,v)=>$(s).innerHTML=v;
const txt=(s,v)=>$(s).textContent=v;
const pval=x=>x<.001?'&lt; 0.001':'= '+num(x,3);
const codePair=p=>NAMES[+p[0]]+' vs '+NAMES[+p[1]];
const icons={
play:'<circle cx="12" cy="12" r="9.3"/><path d="M10 8.5 15.5 12 10 15.5Z" fill="currentColor" stroke-width="1"/>',
code:'<path d="m7 6-6 6 6 6m10-12 6 6-6 6m-3.5-15-3 18"/>',
menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',downRight:'<path d="M5 5l14 14m-11 0h11V8"/>',
upRight:'<path d="M5 19 19 5M7 5h12v12"/>',up:'<path d="M12 21V3m-7 7 7-7 7 7"/>',
right:'<path d="M3 12h18m-7-7 7 7-7 7"/>',left:'<path d="M21 12H3m7-7-7 7 7 7"/>',
shield:'<path d="M12 2 3.5 5.4v5.2c0 5.6 3.6 9 8.5 11.4 4.9-2.4 8.5-5.8 8.5-11.4V5.4zM8 11.7l2.7 2.7 5.4-5.4"/>',
chevron:'<path d="m5 9 7 7 7-7"/>',close:'<path d="M5 5l14 14M5 19 19 5"/>',plus:'<path d="M12 3v18M3 12h18"/>',
download:'<path d="M12 2v14m-5.5-5.5L12 16l5.5-5.5M3 16v5h18v-5"/>',
reset:'<path d="M4 4v6h6M4 10a8.3 8.3 0 1 1 .5 6"/>',
trend:'<path d="M2 18 9 11l4 4 9-10M15 5h7v7"/>',
info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-5m0-3v-.2"/>',
print:'<path d="M6 8V3h12v5m0 9h3V8H3v9h3m0-4h12v8H6zM17.5 11h1"/>',
copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
expand:'<path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6"/>',
flip:'<path d="M3.5 9A9 9 0 0 1 19 6l1.8 2M21 3v5.5h-5.5M20.5 15A9 9 0 0 1 5 18l-1.8-2M3 21v-5.5h5.5"/>',
people:'<circle cx="9" cy="7" r="3.5"/><path d="M2 20v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M16 4a3.5 3.5 0 0 1 0 6.5m2 3a5.7 5 0 0 1 4 4.5v2"/>',
bars:'<path d="M4 20V11m7 9V4m7 16V8" stroke-width="2.4"/>',
bag:'<path d="M4 8h16l1 13H3L4 8ZM8 10V6a4 4 0 0 1 8 0v4"/>',
coin:'<circle cx="12" cy="12" r="9.5"/><path d="M15 8.3C13.3 7 9 7 9 9.6c0 3.1 6 1.5 6 4.6 0 2.6-4.2 2.8-6.3 1.2M12 6v12"/>',
check:'<path d="m4 12 5 5L20 6"/>',mail:'<path d="M2 5h20v14H2zM2 5l10 8L22 5"/>'
};
const icon=n=>`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||''}</svg>`;
function addIcons(el=document){$$('i[data-i]',el).forEach(i=>i.outerHTML=icon(i.dataset.i))}
function press(selector,attr,key){$$(selector+' [data-'+attr+']').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[attr]===String(key))))}
function switcher(parent,key,callback){
 $(parent).addEventListener('click',e=>{const b=e.target.closest('[data-'+key+']');if(!b)return;press(parent,key,b.dataset[key]);callback(b.dataset[key])});
}
function table(headers,rows){return `<table><thead><tr>${headers.map(c=>'<th scope="col">'+esc(c)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(c=>'<td>'+esc(c??'NULL')+'</td>').join('')+'</tr>').join('')}</tbody></table>`}
function saveFile(name,data,type='text/plain;charset=utf-8'){
 const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);
}
function downloadCSV(name,columns,rows){
 const field=v=>{let val=String(v??'');if(typeof v==='string'&&/^[\s]*[=+@-]/.test(val)&&!/^[-+][\d.,%]+$/.test(val))val="'"+val;return '"'+val.replaceAll('"','""')+'"'};
 saveFile(name,'\uFEFF'+[columns,...rows].map(r=>r.map(field).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
function setRange(input){input.style.setProperty('--q',100*(+input.value-Number(input.min))/(Number(input.max)-Number(input.min))+'%')}
function onRange(id,callback){const input=$('#'+id);input.addEventListener('input',()=>{setRange(input);callback()});setRange(input)}
function swipe(el,action){
 let x0,y0;el.addEventListener('touchstart',e=>{if(e.touches.length===1){x0=e.touches[0].clientX;y0=e.touches[0].clientY}else{x0=null}}, {passive:true});
 el.addEventListener('touchend',e=>{if(x0==null)return;let dx=x0-e.changedTouches[0].clientX,dy=y0-e.changedTouches[0].clientY;if(Math.abs(dx)>55&&Math.abs(dx)>1.45*Math.abs(dy))action(dx>0?1:-1);x0=null},{passive:true});
}
let currentCover=0;
const stories=[
 [$('#heroStory').innerHTML,'查看实验证据','#experiment'],
 ['<h1>拆开购买增量，<br>访问占 <em class="wide">68.9%</em>。</h1><p>男装邮件组的访问率比不发邮件组高 <b>7.66 个百分点</b>。<br>每万人多出的 68 位买家中，约 47 位对应访问率变化。</p>','查看转化拆解','#path'],
 ['<h1>毛利率三成，<br>每封上限 <em class="long">$0.23</em>。</h1><p>男装邮件每人增收约 <b>$0.77</b>，按 30% 贡献毛利率估算。<br>单封成本若超过保本线，增量毛利就难以覆盖成本。</p>','测算投放回报','#budget']
];
function cover(index){
 currentCover=(index+3)%3;
 const [content,go,href]=stories[currentCover];
 $$('.pic').forEach((el,i)=>el.classList.toggle('on',i===currentCover));
 press('.rails','hero',currentCover);txt('#heroNo','0'+(currentCover+1));
 const text=$('#heroStory');text.classList.remove('enter');text.innerHTML=content;
 void text.offsetHeight;text.classList.add('enter');
 txt('#heroGo span',go);$('#heroGo').href=href;
}
function buildHome(){
 const cards=[
  ['people','实验客户',num(D.qc.n), '人','三组随机分配','不发 21,306 人，男装 21,307 人，女装 21,387 人。'],
  ['bars','购买率绝对提升',signed(E.delta*100,3),'个百分点','两组购买率之差','267 ÷ 21,307 减去 122 ÷ 21,306，再乘 100。'],
  ['trend','购买率相对提升','+'+pct(E.relative,1),'','用对照组作分母','男装组购买率除以不发组购买率，再减去 1。'],
  ['coin','人均销售额增量',usd(E.rev,2,true),'','含未购买客户','男装组 $1.42 减去不发组 $0.65。人均增收不等于利润。']
 ];
 html('#cards',cards.map(([ic,label,v,u,title,desc])=>`<button class="stat" aria-pressed="false" title="点击翻转，查看计算口径"><span class="flip"><span class="face flipfront"><span class="caption">${icon(ic)}${label}</span><span class="flipvalue">${v}<small>${u}</small></span><span class="turn">${icon('flip')}</span></span><span class="face flipback" aria-hidden="true"><strong>${title}</strong><span>${desc}</span></span></span></button>`).join(''));
 $$('.stat').forEach((s,i)=>{const alt=cards[i];s.setAttribute('aria-label',alt[1]+alt[2]+alt[3]+'，翻转查看口径');s.onclick=()=>{
  const f=s.getAttribute('aria-pressed')!=='true';s.setAttribute('aria-pressed',f);
  $('.flipback',s).setAttribute('aria-hidden',!f);$('.flipfront',s).setAttribute('aria-hidden',f);
  s.setAttribute('aria-label',f?alt[4]+'。'+alt[5]+' 点击翻回':alt[1]+alt[2]+alt[3]+'，翻转查看口径');
 }});
 switcher('.rails','hero',k=>cover(+k));$('#nextCover').onclick=()=>cover(currentCover+1);$('#backCover').onclick=()=>cover(currentCover-1);
 swipe($('.hero'),d=>cover(currentCover+d));
}
