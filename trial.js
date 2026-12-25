'use strict'
// Paired records refer only to one kitchen, one menu and one stream.
// Work with pooled mass and pooled diners, never an unweighted mean across days.
function compareTrials(pairs){
 function stats(side){
  const sum=k=>pairs.reduce((s,p)=>s+p[side][k],0)
  return {grams:1000*sum('kg')/sum('served'),miss:sum('miss'),served:sum('served')}
 }
 const usual=stats(0),test=stats(1)
 const blocked=pairs.some(([a,b])=>b.miss>0||a.miss>0)
 const improved=pairs.filter(([a,b])=>a.kg*b.served>b.kg*a.served).length
 return {usual,test,blocked,improved}
}
function readPairs(text,menu,stream){
 const lines=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/)
 if(lines.shift()!=='menu,stream,pair,service,date,served,missed,kg'||!lines.length||lines.length%2||lines.length>2000)throw Error('Choose a complete pairs export with up to 1,000 pairs.')
 const used=new Set()
 const results=[]
 for(const [i,line] of lines.entries()){
  const fields=line.split(',')
  const [m,s,id,side,date,served,miss,kg]=fields
  if(m!==menu||s!==stream)throw Error('Choose the matching menu and waste stream first. Never mix kitchens.')
  if(fields.length!==8||id!==String(1+Math.floor(i/2))||side!==(i%2?'Trial':'Usual')||used.has(date)||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||
   !/^[1-9]\d{0,4}$/.test(served)||!/^\d{1,5}$/.test(miss)||!/^\d{1,5}(\.\d{1,3})?$/.test(kg)||Math.max(+served,+miss,+kg)>10000)throw Error('Check pair order, unique dates and amounts on line '+(i+2)+'.')
  used.add(date)
  if(i%2===0)results.push([])
  results.at(-1).push({date,served:+served,miss:+miss,kg:+kg})
 }
 return results
}
function trialPanel(){
 const form=$('pairForm'),items=[],days=new Set()
 const fields=[['date','Service date','date'],['served','Diners served','number'],['miss','Requests missed','number'],['kg','Waste (kg)','number']]
 const titles=['Usual service','Changed service']
 $('measureFields').innerHTML=titles.map((t,i)=>'<fieldset><legend>'+t+'</legend>'+fields.map(([k,label,type])=>'<label for="pair'+i+k+'">'+label+'</label><input required id="pair'+i+k+'" name="'+i+k+'" type="'+type+'" '+(type==='date'?'min="2000-01-01" max="2099-12-31"':'min="'+(k==='served'?1:0)+'" max="10000" step="'+(k==='kg'?'0.001':'1')+'"')+'>').join('')+'</fieldset>').join('')
 const context=()=>'Menu '+$('pick').value+' · '+$('stream').selectedOptions[0].textContent
 const rows=()=>items.flatMap((p,i)=>p.map((a,j)=>[i+1,j?'Trial':'Usual',a.date,a.served,a.miss,a.kg]))
 const render=()=>{
  $('resumePair').disabled=!!items.length
  $('trialRows').innerHTML=tab(['Pair','Service','Date','Served','Missed','kg'],rows())
  $('trialOutput').hidden=!items.length
  $('pick').disabled=!!items.length||!$('pick').options.length
  for(const id of ['stream','fileBtn','resetData'])$(id).disabled=!!items.length
  if(!items.length)return
  const {usual,test,blocked,improved}=compareTrials(items)
  $('pairSummary').className='note'+(blocked?' bad':'')
  const decision=blocked?'Stop and investigate missed requests before any change.':items.length<3?'Measure at least three comparable pairs before reviewing a pattern.':'Review portions, menu changes and refill delays with staff. This comparison cannot establish the cause.'
  const f=x=>x.grams.toFixed(1)+' g per diner across '+x.served+' visits'
  $('pairSummary').innerHTML='<b>'+context()+'</b><p>Usual · '+f(usual)+'<br>Changed · '+f(test)+'</p><p>Lower waste per diner in '+improved+' of '+items.length+' pairs. Missed requests · '+usual.miss+' usual, '+test.miss+' changed.</p><b>'+decision+'</b>'
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(items.length>=1000){$('pairError').textContent='Export these 1,000 pairs and start a new record.';return}
  if(!$('pick').value)return
  const data=new FormData(form)
  const pair=[0,1].map(i=>Object.fromEntries(fields.map(([k])=>[k,k==='date'?data.get(i+k):Number(data.get(i+k))])))
  if(pair[0].date===pair[1].date||pair.some(r=>days.has(r.date))){$('pairError').textContent='Use two different service dates that have not already been recorded.';return}
  items.push(pair);pair.forEach(r=>days.add(r.date));form.reset();$('pairError').textContent='';render()
  $('pairSummary').scrollIntoView({block:'center'})
 }
 $('resumePair').onclick=()=>$('pairFile').click()
 $('pairFile').onchange=async()=>{
  const file=$('pairFile').files[0];if(!file)return
  try{
   if(file.size>200000)throw Error('Use a paired export smaller than 200 KB.')
   const pairs=readPairs(await file.text(),$('pick').value,$('stream').value)
   if(items.length)throw Error('Export current entries and clear them before resuming.')
   items.push(...pairs)
   pairs.flat().forEach(r=>days.add(r.date))
   $('pairError').textContent='Resumed '+items.length+' pairs. Add new dates below.'
   render()
  }catch(e){$('pairError').textContent=e.message}
  $('pairFile').value=''
 }
 $('undoPair').onclick=()=>{items.pop().forEach(a=>days.delete(a.date));$('pairError').textContent='';render()}
 $('clearPairs').onclick=()=>{if(confirm('Clear these paired measurements? Export them first if needed.')){items.length=0;days.clear();$('pairError').textContent='';form.reset();render()}}
 $('savePairs').onclick=()=>download('menu-comparison.csv',[['menu','stream','pair','service','date','served','missed','kg'],...rows().map(r=>[$('pick').value,$('stream').value,...r])])
}
if(typeof module!=='undefined'){module.exports=compareTrials;module.exports.readPairs=readPairs}
else trialPanel()
