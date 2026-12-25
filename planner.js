'use strict'
const $=id=>document.getElementById(id),money=n=>'UGX '+Math.abs(n).toLocaleString('en-US')
const storeKey='wastelens-v1', sample=()=>({log:Meals.sample(),type:'Fictional sample'})
let state=sample(),temporary=false
try{
 const saved=JSON.parse(localStorage.getItem(storeKey))
 if(saved&&Array.isArray(saved.log))state={log:saved.log.map(x=>Meals.validate(x.date,x.n)),type:saved.type}
}catch{temporary=true}
$('weekday').innerHTML=Meals.days.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')
$('weekday').value='5'
const config=()=>['weekday','batch','cost','usual','policy','shift'].map(id=>Number($(id).value))
const dateFmt=date=>new Date(date+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
function table(headers,rows){
 return '<thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody>'
}
function invalid(){
 return ['batch','cost','usual'].some(id=>!$(id).value||!$(id).validity.valid)
}
function plan(){
 const [weekday,batch,cost,usual,weight,shift]=config()
 $('delta').textContent=(shift>0?'+':'')+shift+'%'
 const reserve=Number($('reserve').value)
 $('day').textContent=Meals.days[weekday]+' · Forecast only'
 $('cap').value=''
 $('available').value=String(reserve)
 $('rush').value=String(Math.min(10000,usual))
 for(const b of document.querySelectorAll('[data-page=cover]'))b.disabled=invalid()||!state.log.length
 $('error').textContent=invalid()?'Use whole numbers. Batch 1–200, unit cost 1–1,000,000 and usual count 0–20,000.':''
 for(const b of document.querySelectorAll('[data-page=test],#print'))b.disabled=invalid()
 $('source').textContent=state.type+' · '+state.log.length+' recorded days'+(temporary?' · Unsaved session, export to keep changes':'')
 if(invalid()||!state.log.length){
  for(const id of ['batchText','budget','chart','marker','exposure'])$(id).replaceChildren()
  $('qty').textContent='—';$('impact').textContent=invalid()?'Check your settings.':'Add records in Meal log to get a plan.'
  return
 }
 const match=state.log.filter(r=>Meals.day(r.date)===weekday)
 const pool=match.length<3
 const recent=(pool?state.log:match).slice(-8)
 const counts=recent.map(r=>Math.round(r.n*(100+shift)/100))
 const {q,short,extra,days}=Meals.choose(counts,batch,weight)
 $('qty').dataset.raw=q
 $('qty').textContent=q.toLocaleString('en-US')
 $('batchText').textContent=q/batch+' batch'+(q/batch===1?'':'es')+' of '+batch
 $('budget').textContent=money(q*cost)+' estimated cost'
 if(reserve)$('budget').textContent+=' · Hold ingredients for '+reserve*batch+' more'
 $('marker').textContent='Line at '+q+' meals'
 const max=Math.max(q,...counts,1)
 $('chart').innerHTML=recent.map((r,i)=>'<div class="hist"><span title="'+r.date+'">'+dateFmt(r.date)+'</span><div class="rail" aria-hidden="true"><b class="'+(counts[i]>q?'hot':'')+'" style="width:'+counts[i]*100/max+'%"></b><i style="left:'+q*100/max+'%"></i></div><strong>'+counts[i]+'</strong></div>').join('')
 $('exposure').textContent=(pool?'Limited data. Using recent days across all weekdays. ':'Latest '+counts.length+' '+Meals.days[weekday]+' records. ')+(shift?'Counts adjusted by '+shift+'%. ':'')+'Across these scenarios, '+extra+' extra and '+short+' unmet meals.'
 const change=usual-q
 $('impact').innerHTML='<strong>'+(change?Math.abs(change)+' '+(change>0?'fewer':'more')+' meals than your usual '+usual:'Same as your usual count')+'</strong>'+money(change*cost)+(change>0?' less':change<0?' more':' difference')+' per service. Short on '+days+' of '+counts.length+' scenarios.'
 if(reserve){
  const after=Meals.totals(counts.map(n=>[q+Meals.topup(q,n,batch,reserve),n]),weight)
  $('impact').innerHTML='<strong>After on-demand batches · '+after.days+' of '+counts.length+' scenarios short</strong>'+after.extra+' extra and '+after.short+' unmet meals in total. Up to '+money(reserve*batch*cost)+' additional cost per service.'
  $('exposure').textContent+=' Before on-demand batches.'
 }
}
function replay(){
 const reserve=Number($('reserve').value)
 const [,batch,cost,usual,w]=config(),{daily,plan:p,base:b,first,normal}=Meals.replay(state.log,batch,w,usual,reserve)
 $('testInfo').textContent=daily.length+' days scored · '+(state.log.length-daily.length)+' warm-up days · Batches of '+batch+' · Missed meal weight '+w+'×'
 const series=(title,r)=>[title,r.cooked,r.extra,r.short,r.days,r.loss]
 const rows=[series('Usual '+usual,normal),series('WasteLens',first)]
 if(reserve)rows.push(series('Usual + top-ups',b),series('WasteLens + top-ups',p))
 $('totals').innerHTML=table(['Method','Meals cooked','Leftovers','Unmet meals','Short days','Penalty'],rows)
 $('caveat').textContent=(reserve?'The comparison below the table gives both methods up to '+reserve+' extra batches as requests arrive. Assumes enough time, ingredients and staff. ':'')+'Penalty = leftovers + '+w+' × unmet meals. Costs exclude labour, fuel and storage.'
 const delta=b.cooked-p.cooked
 const diff=(v,n)=>Math.abs(v)+(v>0?' fewer ':v<0?' more ':' change in ')+n
 $('verdict').textContent=daily.length?diff(b.extra-p.extra,'leftovers')+', '+diff(b.short-p.short,'unmet meals')+'. '+money(delta*cost)+(delta>0?' lower':delta<0?' higher':' difference in')+' modelled cooking cost. '+(p.short>b.short?'Warning — the plan misses more requests. Increase the weight or keep a reserve.':'Review every shortage with staff.'):'Need four or more records on the same weekday to replay a day.'
 $('evidence').innerHTML=table(['Date','Demand','Proposed','Top-up','Extra','Unmet','Usual unmet'],daily.map(r=>[r.date,r.n,r.q,r.added,r.extra,r.short,Math.max(0,r.n-usual-r.usualAdded)]))
 const worst=daily.slice().sort((a,b)=>b.short-a.short)[0]
 $('worst').textContent=worst?.short?'Review '+worst.date+' first. '+worst.n+' requests, '+worst.q+' planned and '+worst.added+' added. Covering the remaining '+worst.short+' would have taken '+Math.ceil(worst.short/batch)+' more batches.':''
}
function log(){
 $('records').innerHTML=table(['Date','Day','Requested','Action'],state.log.map((x,i)=>[x.date,Meals.days[Meals.day(x.date)],x.n,'<button data-remove="'+i+'" aria-label="Remove '+x.date+'">Remove</button>']).reverse())
}
function save(type,records,txt){
 state={type,log:records}
 try{localStorage.setItem(storeKey,JSON.stringify(state));temporary=false}catch{temporary=true}
 $('message').textContent=txt;plan();log()
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button)return
 const {page,remove}=button.dataset
 if(page){
  for(const el of document.querySelectorAll('.panel'))el.hidden=page!==el.id
  for(const el of document.querySelectorAll('nav button'))el.setAttribute('aria-pressed',el.dataset.page===page)
  if(page==='test')replay()
  if(page==='cover')serviceCheck()
  if(page==='log')log()
  $(page).focus({preventScroll:true});window.scrollTo(0,0)
 }
 if(remove!==undefined){
  const r=state.log[Number(remove)]
  if(confirm('Remove '+r.date+'?'))save(edited(),state.log.filter(x=>x!==r),'Record removed.')
 }
})
function edited(){return state.type.includes('sample')?'Edited sample':'Local records'}
$('form').onsubmit=e=>{
 e.preventDefault()
 try{
  const r=Meals.validate($('date').value,$('demand').value)
  const kept=state.log.filter(v=>v.date!==r.date)
  if(kept.length>=3000)throw Error('Limit of 3,000 days reached.')
  if(kept.length<state.log.length&&!confirm('Replace demand for '+r.date+'?'))return
  save(edited(),[...kept,r].sort((a,b)=>a.date.localeCompare(b.date)),'Saved '+r.date+'.')
  $('form').reset()
 }catch(err){$('message').textContent=err.message}
}
$('new').onclick=()=>{if(confirm('Clear the current log? Export first to keep a copy.'))save('Local records',[],'Ready for your first date.')}
$('sample').onclick=()=>{if(confirm('Replace current log with sample data?'))save(sample().type,Meals.sample(),'Loaded the fictional sample.')}
$('load').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 const file=$('file').files[0];if(!file)return
 try{
  if(file.size>150000)throw Error('Choose a CSV smaller than 150 KB.')
  const rows=Meals.csv(await file.text())
  if(confirm('Replace the log with '+rows.length+' imported days?'))save('Imported records',rows,'CSV loaded.')
 }catch(err){$('message').textContent=err.message}
 $('file').value=''
}
$('download').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([['date,demand',...state.log.map(x=>x.date+','+x.n)].join('\n')],{type:'text/csv'}))
 a.download='wastelens.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('print').onclick=()=>window.print()
$('restore').onclick=()=>{for(const [k,v] of Object.entries({weekday:5,batch:5,cost:2200,usual:200,policy:3,shift:0,reserve:0}))$(k).value=v;plan()}
document.querySelector('#plan .controls').oninput=plan
plan()
