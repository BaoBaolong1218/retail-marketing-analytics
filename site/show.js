function buildShow(){
 const deck=$('#printDeck'),slides=$$('.sheet',deck),dialog=$('#show'),slot=$('#slideSlot');
 const width=620,height=245,x=k=>35+k*56.5,y=v=>207-2.88*v;
 let page=0;
 const poly=(key,val,color,dashed=false)=>`<polyline points="35,207 ${D.curve.filter(r=>r.model===key).map(r=>x(r.band)+','+y(r[val])).join(' ')}" fill="none" stroke="${color}" stroke-width="${dashed?2.25:3.5}" stroke-linejoin="round" stroke-dasharray="${dashed?'7 6':'none'}"/>`;
 html('.s-curve',`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="不同选人模型在留出集上的增量曲线，突出30%触达比例">
  ${[0,20,40,60].map(v=>`<path d="M35 ${y(v)}H600" stroke="#bdb7af" stroke-dasharray="4 5"/><text x="24" y="${y(v)+5}" text-anchor="end" font-size="14" fill="#574f47">${v}</text>`).join('')}
  ${[0,2,4,6,8,10].map(k=>`<text x="${x(k)}" y="232" text-anchor="middle" font-size="14" fill="#574f47">${10*k}%</text>`).join('')}
  <path d="M${x(3)} 22V207" stroke="#82766a"/><text x="${x(3)}" y="15" text-anchor="middle" font-size="14" fill="#835848">30%</text>
  ${poly('uplift','random_gain','#56595a',true)}${poly('response','gain','#aa7c4e')}${poly('uplift','gain','#bc3523')}
  <circle cx="${x(3)}" cy="${y(D.curve.find(c=>c.model==='uplift'&&c.band===3).gain)}" r="6" fill="#bc3523" stroke="white" stroke-width="1.5"/>
 </svg>`);
 slides.forEach((s,i)=>{
  const src=i===0?'数据取自 <a href="https://blog.minethatdata.com/2008/03/" target="_blank" rel="noopener noreferrer">Kevin Hillstrom，MineThatData（2008）</a>　 图片为 AI 生成示意':'RE:TAIL　 /　 Hillstrom 邮件实验复盘';
  $('.slide',s).insertAdjacentHTML('beforeend',`<div class="s-pagination"><span>${src}</span><b>0${i+1}　/　0${slides.length}</b></div>`)
 });
 html('#slideDots',slides.map((s,i)=>`<button data-slide="${i}" aria-label="第 ${i+1} 页"></button>`).join(''));
 function change(idx){
  page=Math.min(slides.length-1,Math.max(0,idx));slot.replaceChildren(slides[page].cloneNode(true));slot.scrollTop=0;
  press('#slideDots','slide',page);txt('#slideNumber','0'+(page+1)+' / 0'+slides.length);
  $('#slidePrev').disabled=page===0;$('#slideNext').disabled=page===slides.length-1;
 }
 switcher('#slideDots','slide',k=>change(+k));
 $('#slidePrev').onclick=()=>change(page-1);
 $('#slideNext').onclick=()=>change(page+1);
 let previousFull=false,idle;
 const expand=$('#expandShow');
 function showTools(){
  clearTimeout(idle);
  dialog.classList.remove('tools-away');
  if(dialog.classList.contains('immersive'))idle=setTimeout(()=>dialog.classList.add('tools-away'),2400)
 }
 function immerse(active){
  dialog.classList.toggle('immersive',active);
  expand.setAttribute('aria-pressed',String(active));
  expand.setAttribute('aria-label',active?'退出全屏':'全屏演示');
  expand.innerHTML=active?'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M10 4v6H4m10-6v6h6M4 14h6v6m4 0v-6h6"/></svg>':icon('expand');
  showTools()
 }
 function shrink(){
  immerse(false);
  if(!previousFull&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 }
 function toggleSize(){
  if(dialog.classList.contains('immersive')){shrink();return}
  // 浏览器不提供系统全屏时仍可铺满整个网页。
  immerse(true);
  if(!document.fullscreenElement&&document.fullscreenEnabled&&document.documentElement.requestFullscreen)
   document.documentElement.requestFullscreen().then(()=>{
    if(!dialog.open||!dialog.classList.contains('immersive'))shrink()
   }).catch(()=>{})
 }
 expand.onclick=toggleSize;
 ['pointermove','pointerdown','focusin'].forEach(evt=>dialog.addEventListener(evt,showTools,{passive:true}));
 document.addEventListener('fullscreenchange',()=>{if(dialog.open&&!document.fullscreenElement)immerse(false)});
 dialog.addEventListener('cancel',e=>{if(dialog.classList.contains('immersive')){e.preventDefault();shrink()}});
 $$('[data-show]').forEach(btn=>btn.onclick=()=>{previousFull=!!document.fullscreenElement;immerse(false);modal('#show');change(0)});
 dialog.addEventListener('close',()=>{shrink();slot.replaceChildren()});
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Tab')showTools();
  if(e.key.toLowerCase()==='f'&&!e.altKey&&!e.metaKey&&!e.ctrlKey){e.preventDefault();toggleSize();return}
  if(['ArrowRight','PageDown','ArrowLeft','PageUp','End','Home'].includes(e.key)){
    e.preventDefault();change(e.key==='Home'?0:e.key==='End'?slides.length-1:page+(['ArrowRight','PageDown'].includes(e.key)?1:-1))
  }
 });
 swipe(slot,d=>change(page+d));
 $('#print').onclick=()=>window.print()
}
