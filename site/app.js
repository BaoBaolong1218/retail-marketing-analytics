function navigation(){
 const nav=$('#nav'),menu=$('#menu'),items=$$('#nav a');
 function setMenu(show){
  nav.classList.toggle('open',show);
  menu.setAttribute('aria-expanded',show);menu.innerHTML=icon(show?'close':'menu')
 }
 menu.onclick=()=>setMenu(!nav.classList.contains('open'));
 document.addEventListener('click',e=>{if(!e.composedPath().includes(menu)&&nav.classList.contains('open'))setMenu(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open'))setMenu(false)});
 const sections=items.map(a=>$(a.hash));let ticking=false;
 function refresh(){
  const n=sections.reduce((last,t,i)=>t.getBoundingClientRect().top<Math.max(105,innerHeight*.29)?i:last,0);
  items.forEach((a,i)=>{a.classList.toggle('active',n===i);if(n===i)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
  $('.reading').style.transform='scaleX('+Math.min(1,Math.max(0,window.scrollY/(document.documentElement.scrollHeight-innerHeight)))+')';
  ticking=false
 }
 function scroll(){if(!ticking){ticking=true;requestAnimationFrame(refresh)}}
 window.addEventListener('scroll',scroll,{passive:true});window.addEventListener('resize',scroll);
 document.addEventListener('toggle',scroll,true);refresh();
 if('IntersectionObserver' in window&&!reduceMotion.matches){
  const observer=new IntersectionObserver(entries=>entries.forEach(e=>{
   if(e.isIntersecting){e.target.classList.add('seen');observer.unobserve(e.target)}
  }),{rootMargin:'0px 0px 10px 0px',threshold:.015});
  $$('.section .heading,.experiment-grid,.path-grid,.forest-box,.budget-grid,.plan,.model-fold').forEach(el=>{
   if(el.getBoundingClientRect().top>innerHeight){el.classList.add('reveal','js-ready');observer.observe(el)}
  })
 }
}
addIcons();buildHome();buildExperiment();buildPath();buildSegments();buildModel();buildBudget();buildPlan();buildLab();navigation();
buildShow();buildExplore();
