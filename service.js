'use strict'
function serviceCheck(){
 const [,batch,cost,usual,w]=config()
 const reserve=Number($('available').value)
 const max=$('cap').value===''?null:Number($('cap').value)
 const q=Number($('qty').dataset.raw),n=Number($('rush').value)
 const invalidInput=!$('cap').validity.valid||!$('rush').validity.valid||!$('rush').value
 $('safePrint').disabled=invalidInput
 if(invalidInput){
  $('safe').textContent='Use a whole number from 0 to 10,000 for each count.'
  $('race').replaceChildren();$('historyNote').textContent='';return
 }
 const proposed=Meals.protectedCount(q,batch,usual,reserve,max)
 const exhausted=max!==null&&n>max
 const first=exhausted?Meals.protectedCount(q,batch,usual,reserve,null):proposed
 const missed=Math.max(0,n-first-batch*reserve)
 const warning=exhausted?'Simulated demand exceeds your limit. The table falls back to the unknown-limit plan.':''
 const rows=[['Usual',usual],['Forecast',q],['Protected',first]].map(([name,start])=>{
  const added=Meals.topup(start,n,batch,reserve)
  const result=Meals.impact(start+added,n,w)
  return [name,start,added,result.extra,result.short]
 })
 $('safe').innerHTML='<p class="notice">'+warning+'</p><div class="readout"><h2>'+first+' meals now · '+reserve*batch+' in reserve</h2><p>'+first/batch+' batches of '+batch+' now. '+money(first*cost)+' for the first round, with up to '+money(reserve*batch*cost)+' more if needed.</p></div>'+
 '<p><b>'+n+' requests</b> · '+(missed?'<span class="notice">'+missed+' unmet. Arrange '+Math.ceil(missed/batch)+' more batches or another source.</span>':'All covered in this scenario.')+'</p>'+
 '<p class="small">'+(max===null?'No verified limit.':('Entered limit '+max+'.'))+' Forecast '+q+'. Usual '+usual+'. This assumes every promised batch is ready on time.</p>'
 $('race').innerHTML=table(['Method','Start','Top-up','Extra','Unmet'],rows)
 const {daily,base,plan:p}=Meals.replay(state.log,batch,w,usual,reserve)
 const g=Meals.totals(daily.map(r=>{
  const v=Meals.protectedCount(r.q,batch,usual,reserve)
  return [v+Meals.topup(v,r.n,batch,reserve),r.n]
 }),w)
 $('historyNote').textContent=daily.length?'On '+daily.length+' days the protected plan missed '+g.short+' requests, versus '+base.short+' for usual and '+p.short+' for forecast. It left '+g.extra+' extra portions, versus '+base.extra+' for usual and '+p.extra+' for forecast.':'Need more records for a historical comparison.'
}
$('cover').oninput=serviceCheck
$('forget').onclick=()=>{$('cap').value='';serviceCheck()}
$('safePrint').onclick=()=>window.print()
