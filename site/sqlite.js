// sql.js 只在独立 Worker 运行，所有文件嵌入 HTML，file:// 下也能使用。
function workerBody(){
 self.onmessage=async event=>{
  let db;
  try{
   const {query,wasm,data}=event.data;
   const code=query.trim().replace(/^(?:(?:--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)\s*)*/,'');
   if(!/^(select|with)\b/i.test(code))throw Error('请以 SELECT 或 WITH 开头，工作台只支持查询。');
   if(query.length>30000)throw Error('查询过长，请缩短后重试。');
   const engine=await initSqlJs({wasmBinary:wasm});
   db=new engine.Database(data);db.run('PRAGMA query_only=ON');
   let col=null,rows=[],truncated=false,bytes=0;
   for(const stmt of db.iterateStatements(query)){
    if(col!==null)throw Error('每次只能运行一条查询。');
    col=stmt.getColumnNames();
    while(stmt.step()){
     const row=stmt.get();
     if(rows.length>=500){truncated=true;break}
     bytes+=JSON.stringify(row).length;
     if(bytes>1e6)throw Error('结果太大，请减少列或使用 LIMIT 限制行数。');
     rows.push(row.map(x=>x instanceof Uint8Array?'[二进制]':x));
    }
   }
   if(!col)throw Error('请输入查询。');
   self.postMessage({col,rows,truncated});
  }catch(e){postMessage({error:e.message||String(e)})}
  finally{if(db)db.close()}
 }
}
let worker,workerUrl,limit,activeResult,baseQuery;
function stopQuery(){
 clearTimeout(limit);if(worker){worker.terminate();worker=null}
 $('#run').disabled=false;
}
function queryState(s,error=false){
 txt('#sqlStatus',s);$('#sqlStatus').classList.toggle('fail',error);
}
function clearResult(){
 activeResult=null;$('#downloadResult').disabled=true;html('#sqlResults','')
}
function runQuery(){
 stopQuery();clearResult();$('#run').disabled=true;
 queryState('正在本地运行…');
 const fail=m=>{stopQuery();queryState('查询未完成。'+m,true)};
 try{
  if(!workerUrl){
    const engine=new TextDecoder().decode(bin('engine64'));
    workerUrl=URL.createObjectURL(new Blob([engine,'\n;('+workerBody.toString()+')();'],{type:'application/javascript'}))
  }
  worker=new Worker(workerUrl);
  worker.onerror=e=>{e.preventDefault();fail(e.message||'请使用新版 Chrome 或 Edge 浏览器运行。')};
  worker.onmessage=e=>{
   stopQuery();const r=e.data;
   if(r.error){fail(r.error);return}
   activeResult=r;$('#downloadResult').disabled=false;
   queryState(r.truncated?'仅显示并导出前 500 行':'已完成，共 '+r.rows.length+' 行');
   html('#sqlResults',table(r.col,r.rows));$('#sqlResults').scrollTop=0;$('#sqlResults').scrollLeft=0
  };
  limit=setTimeout(()=>fail('已达到 8 秒上限，请简化查询。'),8000);
  const wasm=bin('wasm64'),data=bin('db64');
  worker.postMessage({query:$('#query').value,wasm,data},[wasm.buffer,data.buffer])
 }catch(e){fail(e.message)}
}
// 显色层仅负责阅读，编辑与选择始终由原生文本框处理。
function colorSQL(value){
 const token=/--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:''|[^'])*(?:'|$)|"(?:""|[^"])*(?:"|$)|\b[A-Za-z_][A-Za-z_0-9]*\b|\b\d+(?:\.\d+)?\b/g;
 const kw=/^(?:select|from|where|join|using|on|and|or|not|is|null|with|as|cast|case|when|then|else|end|over|partition|by|order|group|asc|desc|left|right|having|inner|cross|union|all|distinct|limit|offset|in|like|between|except|window|rows|unbounded|preceding|following|current|row|recursive|values|filter)$/i;
 const func=/^(?:sum|count|min|max|avg|total|rank|row_number|round|abs|printf|first_value|last_value|lag|lead|ntile|coalesce|nullif|sqrt|dense_rank|length|upper|lower)$/i;
 let out='',end=0;
 for(const m of value.matchAll(token)){
  const s=m[0];
  const type=s.startsWith('--')||s.startsWith('/*')?'comment':/^['"]/.test(s)?'text':kw.test(s)?'keyword':func.test(s)?'function':/^\d/.test(s)?'number':null;
  if(!type)continue;
  out+=esc(value.slice(end,m.index))+'<span class="sql-'+type+'">'+esc(s)+'</span>';
  end=m.index+s.length
 }
 return out+esc(value.slice(end))+'\n'
}
function followEditor(){
 const q=$('#query'),out=$('#sqlColor');
 out.style.width=q.clientWidth+'px';out.style.height=q.clientHeight+'px';
 out.scrollTop=q.scrollTop;out.scrollLeft=q.scrollLeft;$('#lines').scrollTop=q.scrollTop;
}
function lines(){
 const q=$('#query');
 txt('#lines',Array.from({length:q.value.split('\n').length},(_,i)=>i+1).join('\n'));
 html('#sqlColor',colorSQL(q.value));followEditor()
}
function loadQuery(sql){
 const q=$('#query');q.value=sql;q.scrollTop=0;q.scrollLeft=0;q.setSelectionRange(0,0);lines();runQuery()
}
function openLab(key='overall',custom=null){
 if($('#method').open)$('#method').close();
 $('#samples').value=key;
 baseQuery=custom??D.examples[key].query;
 $('.lab-help').open=false;
 modal('#lab');
 loadQuery(baseQuery)
}
function buildLab(){
 html('#samples',Object.entries(D.examples).map(([key,o],i)=>`<option value="${key}">0${i+1}　${o.title}</option>`).join(''));
 $('#samples').onchange=e=>{baseQuery=D.examples[e.target.value].query;loadQuery(baseQuery)};
 $('#restoreSql').onclick=()=>loadQuery(baseQuery);
 $('#query').addEventListener('input',()=>{lines();stopQuery();clearResult();queryState('已修改，点击运行或按 Ctrl + Enter')});
 $('#query').onscroll=followEditor;
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(followEditor).observe($('#query'));
 else window.addEventListener('resize',followEditor);
 $('#query').onkeydown=e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();runQuery()}};
 $('#copySql').onclick=async()=>{
   try{await navigator.clipboard.writeText($('#query').value)}
   catch(e){$('#query').select();if(!document.execCommand('copy')){queryState('已选中，请按 Ctrl + C 复制');return}}
   $('#copySql').innerHTML=icon('check')+' 已复制';setTimeout(()=>$('#copySql').innerHTML=icon('copy')+' 复制',1600)
 };
 $('#run').onclick=runQuery;
 $('#lab').addEventListener('close',stopQuery);
 $('#sqlDownload').onclick=()=>{
  const code=Object.entries(D.examples).map(([id,o])=>'-- @'+id+' '+o.title+'\n'+o.query).join('\n\n');
  saveFile('RETAIL_queries.sql',code+'\n','text/plain;charset=utf-8')
 };
 $('#dbDownload').onclick=()=>saveFile('RETAIL_demo.sqlite',bin('db64'),'application/vnd.sqlite3');
 $('#downloadResult').onclick=()=>{if(activeResult)downloadCSV('RETAIL_'+$('#samples').value+'.csv',activeResult.col,activeResult.rows)};
 document.addEventListener('click',e=>{
   const method=e.target.closest('[data-method]'),sql=e.target.closest('[data-sql]'),close=e.target.closest('[data-close]');
   if(close)close.closest('dialog').close();
   if(method)openMethod(method.dataset.method);
   if(sql)openLab(sql.dataset.sql)
 });
 $$('.modal').forEach(d=>d.addEventListener('click',e=>{
  if(e.target!==d)return;const r=d.getBoundingClientRect();
  if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)d.close()
 }))
}
