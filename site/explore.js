// 同一对照下先画基准购买数，再画增量。仅表示汇总数量，不对应个体轨迹。
let zoom=true, animation=0;
// 固定种子让缩放和更换主题时各点的相对位置保持一致。
const dotPositions=(()=>{
 const order=Uint16Array.from({length:10000},(_,i)=>i);
 let seed=20080320;
 for(let i=order.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=Math.floor(seed/4294967296*(i+1));
  [order[i],order[j]]=[order[j],order[i]]
 }
 return order
})();
function crowdOpen(pair){
 zoom=true;
 $('#crowdPair').value=pair;
 press('#zoomSwitch','zoom',1);
 modal('#crowd');
 paintCrowd()
}
function paintCrowd(){
 const pair=$('#crowdPair').value,r=getEffect(pair);
 const base=Math.round(M[r.base].cr*1e4),total=Math.round(M[r.test].cr*1e4);
 const delta=total-base, size=zoom?Math.ceil(Math.sqrt(total)):100;
 const canvas=$('#dotmap'),ctx=canvas.getContext('2d'),width=canvas.width;
 const step=width/size;
 canvas.setAttribute('aria-label',`折算每万人，${NAMES[r.base]}约 ${base} 人购买，${NAMES[r.test]}约 ${total} 人购买，两者相差约 ${delta} 人。`);
 html('#crowdNumbers',`<span class="crowd-label">${NAMES[r.test]}预计买家</span><div class="crowd-total">${total}<small> 人 / 万人</small></div><div class="crowd-row"><i></i>${NAMES[r.base]}基准 <strong>${base} 人</strong></div><div class="crowd-row"><i></i>新增买家 <strong>+${delta} 人</strong></div>${zoom?'':`<div class="crowd-row"><i></i>未购买 <strong>${num(10000-total)} 人</strong></div>`}<p>购买率相对提升 <b>${pct(r.relative,1)}</b>。每万人新增买家的 95% 区间为 ${num(r.lo*10000)} 至 ${num(r.hi*10000)} 人。</p>`);
 const dot=(i,radius)=>{
   // 固定排列，不产生新观测，也不使用真实客户身份。
   const k=zoom?i:dotPositions[i];
   const x=(k%size+.5)*step,y=(Math.floor(k/size)+.5)*step;
   ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,2*Math.PI)
 };
 cancelAnimationFrame(animation);
 const bg=document.createElement('canvas');bg.width=width;bg.height=width;
 const start=performance.now();
 ctx.clearRect(0,0,width,width);
 if(!zoom){
   ctx.fillStyle='#dcd6cb';ctx.beginPath();
   for(let k=total;k<10000;k++)dot(k,step*.255);
   ctx.fill()
 }
 ctx.fillStyle='#373632';ctx.beginPath();
 for(let k=0;k<base;k++)dot(k,step*(zoom ? .323 : .44));
 ctx.fill();
 bg.getContext('2d').drawImage(canvas,0,0);
 function draw(t){
  ctx.clearRect(0,0,width,width);ctx.drawImage(bg,0,0);
  const fraction=reduceMotion.matches?1:Math.min(1,(t-start)/580);
  ctx.fillStyle='#c73c26';ctx.beginPath();
  for(let k=base;k<total;k++){
   const q=Math.min(1,Math.max(.01,(fraction*1.25-(k-base)/delta)*4));
   dot(k,step*(zoom ? .33 : .485)*(1-(1-q)**3));
  }
  ctx.fill();if(fraction<1)animation=requestAnimationFrame(draw)
 }
 draw(start)
}
function buildExplore(){
 html('#crowdPair',$('#compare').innerHTML);
 $('#crowdPair').onchange=paintCrowd;
 switcher('#zoomSwitch','zoom',v=>{zoom=v==='1';paintCrowd()});
 $('#crowd').addEventListener('close',()=>cancelAnimationFrame(animation));
 $('#seeLiftSQL').onclick=()=>{
  const pair=$('#crowdPair').value;$('#crowd').close();
  const [test,base]=pair.split('').map(Number);
  const order=base===0?'arm':'arm DESC';
  const statement=D.examples.lift.query.replace('ORDER BY arm) AS c0','ORDER BY '+order+') AS c0')
    .replace('FROM rates\n)','FROM rates WHERE arm IN ('+base+','+test+')\n)');
  openLab('lift',statement)
 };
 const hero=$('.hero'),pics=$('#photographs');
 if(!reduceMotion.matches&&matchMedia('(hover:hover) and (pointer:fine) and (min-width:1000px)').matches){
  hero.addEventListener('pointermove',e=>{
   const box=hero.getBoundingClientRect(),x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;
   pics.style.transform=`translate3d(${-x*8}px,${-y*6}px,0) scale(1.014)`
  });
  hero.addEventListener('pointerleave',()=>{pics.style.transform='none'});
 }
 hero.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();cover(currentCover+(e.key==='ArrowLeft'?-1:1))
  }
 });
 $('#ring').addEventListener('click',e=>{
   const box=$('#ring').getBoundingClientRect(),x=e.clientX-box.left-box.width*.5,y=e.clientY-box.top-box.height*.5;
   const share=getEffect($('#pathSwitch [aria-pressed=true]').dataset.path+'0').share;
   const angle=(Math.atan2(x,-y)+Math.PI*2)%(Math.PI*2);
   const k=Math.hypot(x,y)/box.width<.3?1-Number($('#pathRows [aria-pressed=true]').dataset.slice):(angle/(Math.PI*2)<share?0:1);
   $$('.factor')[k].click()
 });
}
