'use strict'
const $=id=>document.getElementById(id)
const original=SchoolAudit.clean(schoolDays)
let log=original,run,windows,segments,flatRows,report
function setup(rows){
 const cut=rows.length-20
 const next=SchoolAudit.holdout(rows,cut)
 const blocks=[]
 for(let i=cut;i>=20 && blocks.length<6;i-=20)blocks.unshift(SchoolAudit.holdout(rows.slice(0,i+20),i))
 run=next;windows=blocks;log=rows;selected=rows===original?2:0
 $('scope').textContent='Test the last 20 lunches after '+cut+' earlier days. '+(rows===original?'Diner counts are recorded.':'Demand comes from your log.')+' All four plans are simulations.'
 source();draw()
}
function delta(a,b,word){
 return a===b?'the same '+word:Math.abs(a-b)+(a>b?' more ':' fewer ')+word
}
let records=original,visible=[],selected=2
const num=(x,digits=0)=>x.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits})
const tab=(heads,rows)=>'<thead><tr>'+heads.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody>'
function download(name,lines){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(new Blob([lines.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function trace(){
 const r=visible[selected], f=flatRows[selected]
 for(const cell of document.querySelectorAll('[data-i]'))cell.setAttribute('aria-pressed',Number(cell.dataset.i)===selected)
 const bar=x=>{
  const gap=Math.max(0,x.n-x.total),den=Math.max(1,x.n,x.total)
  return '<div class="tray" aria-hidden="true">'+[x.start,x.add,gap].map((v,i)=>v?'<span class="'+['start','arrived','out'][i]+'" style="width:'+100*v/den+'%"></span>':'').join('')+'</div><b>'+x.start+'</b> ready + <b>'+x.add+'</b> on time · '+(gap?gap+' uncovered':(x.total-x.n)+' surplus')+
   (x.uncalled||x.late?'<p class="small">Of '+x.need+' refill portions needed, '+x.called+' ordered by cutoff · '+x.late+' ordered but late · '+x.uncalled+' never ordered.</p>':'')
 }
 $('decision').innerHTML='<h3>'+r.date+' · '+Meals.days[Meals.day(r.date)]+' · '+r.n+' to cover</h3><p>Earlier counts: '+r.used.map(x=>x.n).join(', ')+'. Forecast '+r.q+' · total limit '+r.fixed+'.</p><p><strong>Forecast split</strong></p>'+bar(r)+'<p><strong>Constant reserve</strong></p>'+bar(f)
}
let watch=null,refresh=null
function stamp(){
 const seconds=Math.max(0,Math.ceil((performance.now()-watch)/1000))
 $('clock').textContent=Math.floor(seconds/60)+' min '+seconds%60+' sec'
 return seconds
}
function readDrill(){
 const values=$('times').value.trim().split(',').map(x=>x.trim())
 if(values.length>8||values.some((v,i)=>!/^\d{1,5}$/.test(v)||+v<1||+v>86400||i&&+v<=+values[i-1]))return []
 return values.map(Number)
}
function endDrill(){
 clearInterval(refresh);watch=null
 $('times').readOnly=false;$('startWatch').disabled=false;$('finishWatch').disabled=true;$('lap').disabled=true
}
$('startWatch').onclick=()=>{
 if($('times').value&&!confirm('Replace the current drill with new timings?'))return
 $('times').value='';$('times').readOnly=true;watch=performance.now()
 $('startWatch').disabled=true;$('finishWatch').disabled=false;$('lap').disabled=false
 stamp();refresh=setInterval(stamp,500);draw()
}
$('lap').onclick=()=>{
 const seconds=stamp(),seen=readDrill()
 if(seconds<1||seconds>86400||seconds<=seen.at(-1))return
 seen.push(seconds);$('times').value=seen.join(', ')
 if(seen.length===8)endDrill()
 draw()
}
$('finishWatch').onclick=()=>{stamp();endDrill();draw()}
$('times').oninput=()=>{$('clock').textContent='';draw()}
$('exportDrill').onclick=()=>download('kitchen-drill.csv',[['batch','elapsed_seconds','portions_ready'],...readDrill().map((t,i)=>[i+1,t,(i+1)*5])])
let shifts=[],shiftLabel='entered'
function showShifts(held){
 const size=shifts.length,fiction=shiftLabel==='fictional'
 $('drillBody').hidden=!size
 $('demoDrills').hidden=!!size;$('openDrills').hidden=!!size
 $('addDrill').disabled=!readDrill().length||watch!==null||size>=100||fiction
 $('newDrill').hidden=fiction
 $('addStatus').textContent=fiction?'Clear sample shifts before adding your own.':size===100?'Export and clear before adding more shifts.':''
 if(!size)return
 const {rows,safe,good,robust,worst,weakest,held:limit}=DrillBook.results(shifts,held,run,SchoolAudit)
 const cutoff=rows.find(r=>r.ready===weakest)
 $('drillSummary').className='note'+(good<size?' bad':'')
 $('drillSummary').innerHTML='<strong>'+(fiction?'Fictional shifts':'Entered timings')+' · '+good+' of '+size+' matched fixed coverage</strong><p>With up to '+(limit*5)+' portions held, the largest gap was '+worst+' places. The fixed plan leaves '+run.base.short+' uncovered.</p>'
 $('drillGrid').innerHTML=tab(['Shift','Seconds left','Batch completion (seconds)','Ready','Uncovered','Surplus'],rows.map((r,i)=>[i+1,r.minutes*60,r.times.join(' · '),r.ready+' of '+r.times.length,r.short,num(r.extra)]))
 $('tradeCost').textContent=safe<limit?'Hold at most '+safe*5+' portions to fit every recorded shift. On the shift with the largest gap, this changes uncovered places from '+worst+' to '+robust.short+' and adds '+num(robust.extra-cutoff.extra)+' surplus portions by the cutoff.'+(cutoff.late?' If all '+cutoff.late+' late portions are finished and unused, the change in total excess is '+num(robust.extra-cutoff.extra-cutoff.late)+' portions ('+num(robust.extra)+' versus '+num(cutoff.extra+cutoff.late)+').':''):'All recorded shifts can finish the current reserve. '+robust.short+' places are still uncovered at full capacity.'
 $('applyDrills').hidden=safe>=limit
 $('applyDrills').textContent='Test a reserve of '+safe*5
 $('applyDrills').onclick=()=>{$('hold').value=safe;draw();$('drillSummary').scrollIntoView({block:'center'})}
 $('saveDrills').onclick=()=>download('shift-comparison.csv',[['source','minutes','elapsed_seconds','ready_batches','current_uncovered','limited_uncovered','current_surplus','limited_surplus','late_requested','max_excess','limited_change_if_late_unused'],...rows.map(r=>[shiftLabel,r.minutes,r.times.join(' '),r.ready,r.short,robust.short,r.extra,robust.extra,r.late,r.extra+r.late,robust.extra-r.extra-r.late])])
}
function displayBook(){
 $('shiftStatus').textContent=''
 if(!shifts.length)shiftLabel='entered'
 showShifts(+$('hold').value)
}
$('demoDrills').onclick=()=>{shifts=DrillBook.sample.slice();shiftLabel='fictional';displayBook()}
$('removeDrill').onclick=()=>{shifts.pop();displayBook()}
$('clearDrills').onclick=()=>{if(shiftLabel==='fictional'||confirm('Clear all entered shifts from this tab?')){shifts=[];displayBook()}}
$('newDrill').onclick=()=>{$('delay').value='observed';draw();$('times').focus();$('drill').scrollIntoView({block:'center'})}
$('addDrill').onclick=()=>{
 const times=readDrill()
 if(!times.length||watch!==null||shifts.length>=100||shiftLabel==='fictional')return
 shifts.push({minutes:+$('minutes').value,times});displayBook()
 $('addDrill').disabled=true
 $('reliability').scrollIntoView({block:'center'})
}
$('openDrills').onclick=()=>$('drillInput').click()
$('drillInput').onchange=async()=>{
 const file=$('drillInput').files[0];if(!file)return
 try{
  if(file.size>40000)throw Error('Use a small comparison CSV.')
  const list=DrillBook.parse(await file.text())
  if(shifts.length)throw Error('Clear the current comparison first.')
  shifts=list.items;shiftLabel=list.label;displayBook()
  $('shiftStatus').textContent='Timings restored. Results recalculated using the current reserve and demand log.'
 }catch(e){$('shiftStatus').textContent=e.message}
 $('drillInput').value=''
}
function draw(){
 const held=Number($('hold').value),delay=$('delay').value,observed=delay==='observed',timed=delay==='timed'||observed
 const pace=+$('pace').value,minutes=+$('minutes').value
 const times=readDrill()
 const flow=DrillBook.rolling(Math.min(held,Math.floor(run.fixed/5)),minutes,pace,+$('interval').value)
 $('spacing').textContent=$('interval').value
 const called=delay==='timed'?flow.calls.filter(t=>t<=minutes).length:held
 $('timeline').textContent=flow.calls.length?'Planned calls at minutes '+flow.calls.join(', ')+'. Possible finishes at '+flow.finishes.join(', ')+'. Cutoff at '+minutes+'.'+(called<flow.calls.length?' Skip calls after cutoff.':''):'No batches held back.'
 const ready=observed?times.filter(t=>t<=minutes*60).length:delay==='late'?0:timed?flow.ready:held
 $('drill').hidden=!observed;$('perBatch').hidden=observed
 $('drillMsg').textContent=times.length?times.length+(times.length===1?' batch recorded. ':' batches recorded. ')+ready+' ready by the cutoff.':'Enter increasing whole seconds or time a drill. Until then no refill is credited.'
 $('exportDrill').disabled=!times.length
 const safe=Math.min(held,ready,run.fixed/5)
 $('guard').hidden=safe>=Math.min(held,run.fixed/5)
 if(!$('guard').hidden){
  const current=SchoolAudit.split(run,held,5,3,false,ready).totals
  const next=SchoolAudit.split(run,safe).totals
  $('limit').textContent='Hold back '+safe*5+' instead of '+Math.min(held*5,run.fixed)+' to fit this timing. In the replay, surplus changes from '+num(current.extra)+' to '+num(next.extra)+' and uncovered places from '+current.short+' to '+next.short+'.'
  $('fitReserve').onclick=()=>{$('hold').value=safe;draw();$('hold').focus()}
 }
 showShifts(held)
 $('timed').hidden=!timed
 $('left').textContent=minutes
 $('duration').textContent=pace
 $('throughput').textContent=(observed?'At the drill pace, up to ':'With one station, up to ')+Math.min(run.fixed,held*5,ready*5)+' reserved portions arrive in time.'+(observed?' Replay uses the logged finish times.':+$('interval').value?' Requests arrive separately in this simulation.':' All requests arrive at the start.')
 $('batches').textContent=held+' × 5'
 const pair=r=>[false,true].map(flat=>SchoolAudit.split(r,held,5,3,flat,ready))
 const [s,flat]=pair(run),t=s.totals,f=run.base,b=flat.totals
 visible=s.rows;flatRows=flat.rows
 for(const row of [...visible,...flatRows])Object.assign(row,DrillBook.cutoff(row,called))
 const shift=f.extra-t.extra,unmet=t.short-f.short
 $('difference').closest('.hero').classList.toggle('late',!!unmet)
 $('difference').textContent=num(unmet||shift)
 $('headline').textContent=unmet?'more diner places uncovered':'fewer surplus portions in the model'
 $('impact').textContent=(unmet?'Refills fall short. '+t.short+' uncovered instead of '+f.short+'.':'Same coverage as preparing '+run.fixed+' upfront · '+t.short+' places still uncovered.')
 $('trade').innerHTML='Refill days with the forecast split: <strong>'+s.rushes+'</strong>. With a constant reserve: <strong>'+flat.rushes+'</strong>. The split leaves <strong>'+delta(t.extra,b.extra,'surplus portions')+'</strong>.'
 const extra=t.extra-b.extra,saved=flat.rushes-s.rushes
 const oneDay=s.rushes===1?' All forecast refills fall on '+visible.find(r=>r.need).date+'.':''
 const equal=t.short===b.short
 const difference=equal&&extra>0&&saved>0?'Both leave '+t.short+' uncovered. The forecast uses '+num(extra)+' extra surplus portions to avoid '+saved+' refill day'+(saved===1?'':'s')+' ('+num(extra/saved,1)+' per day avoided).':!equal?'Coverage differs. The forecast leaves '+t.short+' uncovered against '+b.short+' with a constant reserve. Check coverage before comparing surplus.':'Both leave '+t.short+' places uncovered.'
 $('tradeoff').textContent=difference+oneDay
 const row=(title,x,refills)=>[title,num(x.cooked),num(x.extra),num(x.short),refills]
 $('plans').innerHTML=tab(['Plan','Cooked','Surplus','Uncovered','Refill days'],[row('Fixed · '+run.fixed,f,0),row('Forecast only',run.model,0),row('Reserve · '+flatRows[0].start,b,flat.rushes),row('Forecast split',t,s.rushes)])
 $('result').className='note'+(unmet?' bad':'')
 $('result').textContent=unmet?'Reject this split. It leaves '+unmet+' more uncovered than the fixed plan. Reduce the reserve or prepare the full order.':held?'The split protects the fixed plan’s coverage under these assumptions. '+(t.short?'Review the '+t.days+' short days before any trial.':'Verify refill timing before changing service.'):'Nothing is held back. Both plans match the fixed order.'
 $('compare').textContent='Surplus counts portions above demand. Uncovered counts missing portions. Refill days count days needing an extra batch, even if it arrives late.'
 $('warning').textContent='Hold up to '+Math.min(held*5,run.fixed)+' portions. The forecast split starts with '+Math.max(0,run.fixed-held*5)+' to '+run.fixed+'. The constant reserve starts with '+flatRows[0].start+' every day.'
 const tile=(r,i)=>'<button data-i="'+i+'" class="'+(r.total<r.n?'deficit':'')+'"><small>'+r.date.slice(5)+'</small>'+(r.total>r.n?'+':'')+(r.total-r.n)+'</button>'
 $('cells').innerHTML=visible.map(tile).join('')
 const rail=(label,rows)=>'<strong>'+label+'</strong>'+rows.map((r,i)=>'<button class="'+(r.need?'refill':'')+'" aria-label="'+label+' '+r.date+', refill '+r.need+' portions" data-i="'+i+'">'+(i+1)+'</button>').join('')
 $('rail').innerHTML=rail('Forecast split',visible)+rail('Fixed reserve',flatRows)
 const failed=x=>x.reduce((a,r)=>a+Math.max(0,r.n-r.start),0)
 $('risk').innerHTML='If every refill misses lunch, the forecast split leaves <strong>'+failed(visible)+'</strong> uncovered and the constant reserve leaves <strong>'+failed(flatRows)+'</strong>. Both have the same capacity.'
 const unfinished=rows=>rows.reduce((sum,r)=>sum+r.late,0)
 const skipped=rows=>rows.reduce((sum,r)=>sum+r.uncalled,0)
 const pending=unfinished(visible),other=unfinished(flatRows)
 $('lateFood').textContent=(pending||other)
  ?'At cutoff, '+pending+' requested portions missed the line under the split and '+other+' under the constant reserve. If all are finished and unused, total excess rises to '+num(pending+t.extra)+' and '+num(other+b.extra)+' respectively. Late batches cannot cover missed diners.'
  :'All requested portions arrive by the cutoff. No late batches to count.'
 if(skipped(visible)||skipped(flatRows))$('lateFood').textContent+=' Calls after cutoff are skipped. Unordered portions: '+skipped(visible)+' under the split and '+skipped(flatRows)+' under the constant reserve. They cannot become leftovers.'
 $('showNeed').disabled=!flat.rushes
 segments=windows.map(r=>{
  const [x,y]=pair(r)
  return [r.test[0].date,r.fixed,r.base.extra-x.totals.extra,x.rushes,y.rushes,x.totals.short-r.base.short,y.totals.short-r.base.short,x.totals.extra,y.totals.extra,x.totals.extra-y.totals.extra]
 })
 const shifts=segments.map(row=>row[2]),good=segments.filter(row=>row[5]===0).length
 $('periods').textContent='At this timing, the forecast split matched fixed coverage in '+good+' of '+segments.length+' windows. Surplus fell by '+Math.min(...shifts)+' to '+Math.max(...shifts)+' portions per 20 lunches.'
 const counter=segments.find(row=>row[5]===row[6]&&row[3]===row[4]&&row[9]>0)
 $('against').hidden=!counter
 $('against').textContent=counter?'When the simpler plan wins · From '+counter[0]+', a constant reserve leaves '+num(counter[9])+' fewer surplus portions ('+num(counter[8])+' versus '+num(counter[7])+') with the same total coverage and the same '+counter[3]+' refill days. Compare both plans before choosing.':''
 const heads=['From','Fixed','Surplus cut','Split refill days','Reserve refill days','Split extra gaps','Reserve extra gaps','Split surplus','Reserve surplus','Split minus reserve']
 $('validation').innerHTML=tab(heads,segments)
 report=[heads,...segments]
 $('historyNote').textContent='Each row tests 20 consecutive service days. Earlier days set the fixed plan. Cuts and extra gaps are relative to that plan. A positive last column means the split leaves more surplus at cutoff than a constant reserve. Late food is separate. Equal coverage by design requires refills to arrive in time.'
 trace()
}
function source(){
 $('source').textContent=(!$('weigh').hidden?records!==original:log!==original)?'Your CSV · '+($('weigh').hidden?log:records).length+' days · Local session':'Western Finland · 155 school days · Aug 2024 – Apr 2025'
}
function weigh(){
 source()
 const k=$('stream').value,stats=SchoolAudit.metric(records,k),rank=SchoolAudit.menus(records,k)
 $('weighed').textContent=stats.count?num(stats.total,2)+' kg across '+stats.count+' days':'No weights in this stream'
 $('mass').textContent=stats.count?num(stats.grams,1)+' g per diner · '+num(stats.diners)+' recorded visits · '+(records.length-stats.count)+' missing measurement(s).':'Choose another stream or file.'
 $('menuBars').innerHTML=rank.slice(0,5).map(r=>'<div class="bar"><strong>Menu '+r.menu+'</strong><div><span style="width:'+r.grams*100/Math.max(rank[0].grams,.001)+'%"></span></div><b>'+num(r.grams,1)+' g</b></div>').join('')||'<p>No menus with three measured days yet.</p>'
 $('pick').innerHTML=rank.map(r=>'<option value="'+r.menu+'">Menu '+r.menu+' · '+r.count+' days</option>').join('')
 checkRanks(k)
 $('pick').disabled=!rank.length
 inspect()
}
function checkRanks(key){
 const blocks=rankHistory(records,key,SchoolAudit),last=blocks.at(-1)
 $('rankPanel').hidden=!last
 if(!last)return
 const groups=blocks.filter(r=>r.usable)
 const hit=groups.filter(r=>r.high.grams>r.rest.grams).length
 const measure=r=>num(r.grams,1)+' g over '+r.count+' days'
 const holds=last.usable&&last.high.grams>last.rest.grams
 $('rankHeadline').className='note'+(holds?'':' bad')
 $('rankHeadline').textContent=last.usable?(holds?'Higher in this group. ':'The ranking did not hold. ')+'In the last 20 days, previously flagged menus averaged '+measure(last.high)+' per diner. Other menus averaged '+measure(last.rest)+' per diner.':'Too little comparable history for the final 20 days.'
 $('rankContext').textContent='The flagged group had a higher average in '+hit+' of '+groups.length+' comparable windows. '+(records===original?'The last window included an intervention. ':'')+'This is a check on group averages. Weigh the same menu again before drawing conclusions.'
 $('rankRows').innerHTML=tab(['From','Earlier top five','Flagged g/diner','Other g/diner'],blocks.map(r=>[r.from,r.ids.join(' · ')||'None',r.usable?num(r.high.grams,1):'Skip',r.usable?num(r.rest.grams,1):'Skip']))
 $('rankDownload').onclick=()=>download('menu-groups.csv',[['stream','start','end','earlier_days','menu_ids','comparable','flagged_days','flagged_kg','flagged_visits','other_days','other_kg','other_visits'],...blocks.map(r=>[key,r.from,r.through,r.prior,r.ids.join(' '),Number(r.usable),r.high.count,r.high.total,r.high.diners,r.rest.count,r.rest.total,r.rest.diners])])
}
function inspect(){
 const k=$('stream').value,menu=Number($('pick').value)
 const rows=records.filter(r=>r.menu===menu&&r[k]!==null)
 $('visits').innerHTML=rows.length?'<table>'+tab(['Date','Diners','kg','g per diner'],rows.map(r=>[r.date,r.n,num(r[k],3),num(r[k]*1000/r.n,1)]))+'</table>':''
 const m=SchoolAudit.metric(rows,k)
 $('trial').textContent=!rows.length?'Record the same menu on at least three days.':k==='ks'?'Keep the planned portions available. Test smaller serving-tray refills, record refill delays and weigh what remains in the kitchen.':'Offer a choice of portion sizes with unrestricted seconds. Weigh what returns on plates. Check whether pupils who want more can get it.'
 $('pairs').hidden=!rows.length
 $('pairForm').reset()
 $('pairError').textContent=''
 $('pairContext').textContent='Menu '+menu+' · '+$('stream').selectedOptions[0].textContent
 $('baseline').textContent=rows.length?'Menu '+menu+' · '+$('stream').selectedOptions[0].textContent+' · '+num(m.grams,1)+' g per diner over '+rows.length+' recorded days.':'No menu baseline selected.'
 $('blank').innerHTML=Array.from({length:4},()=>'<tr><td>________</td><td>'+(menu||'—')+'</td><td>_____</td><td>_____</td><td>_____</td><td>____________</td></tr>').join('')
}
function mode(scale){
 $('replay').hidden=scale;$('weigh').hidden=!scale
 $('goScale').setAttribute('aria-pressed',scale);$('goReplay').setAttribute('aria-pressed',!scale)
 source();window.scrollTo(0,0)
}
$('goReplay').onclick=()=>mode(false);$('goScale').onclick=()=>mode(true)
$('cells').onclick=$('rail').onclick=e=>{const b=e.target.closest('button');if(b){selected=Number(b.dataset.i);trace();if(b.closest('#rail'))$('decision').scrollIntoView({block:'center'})}}
$('showNeed').onclick=()=>{const i=visible.findIndex(r=>r.need);selected=i>=0?i:flatRows.findIndex(r=>r.need);trace();$('decision').scrollIntoView({block:'center'})}
$('minutes').oninput=$('pace').oninput=$('interval').oninput=draw
$('stagger').onclick=()=>{
 $('delay').value='timed';$('minutes').value=15;$('pace').value=5;$('interval').value=6;$('hold').value=3
 draw()
 $('interval').focus()
}
$('exportWindows').onclick=()=>download('comparison.csv',report)
$('loadLog').onclick=()=>$('logFile').click()
$('logFile').onchange=async()=>{
 const file=$('logFile').files[0];if(!file)return
 try{
  if(file.size>200000)throw Error('Choose a CSV under 200 KB.')
  const data=Meals.csv(await file.text())
  if(data.length<40)throw Error('Include at least 40 service days.')
  setup(data);$('logMsg').textContent='Imported '+data.length+' days.';window.scrollTo(0,0)
 }catch(e){$('logMsg').textContent=e.message+' Current log unchanged.'}
 $('logFile').value=''
}
$('logTemplate').onclick=()=>download('fictional-log.csv',[['date','demand'],...Meals.sample().map(r=>[r.date,r.n])])
$('restoreLog').onclick=()=>{setup(original);$('logMsg').textContent='Restored.';window.scrollTo(0,0)}
$('hold').oninput=draw;$('delay').onchange=()=>{if(watch!==null)endDrill();draw()}
$('reset').onclick=()=>{if(watch!==null)endDrill();$('hold').value=3;$('delay').value='ok';$('minutes').value=12;$('pace').value=5;$('interval').value=0;selected=log===original?2:0;draw()}
$('print').onclick=$('printScale').onclick=()=>window.print()
$('download').onclick=()=>download('service-replay.csv',[['date','demand','fixed','forecast','reserve_batches','timing','minutes','pace','drill_seconds','split_start','split_required','split_delivered','split_uncovered','split_surplus','constant_start','constant_required','constant_delivered','constant_uncovered','constant_surplus','earlier_dates','split_missed_cutoff','constant_missed_cutoff','split_max_excess','constant_max_excess','split_ordered','constant_ordered','split_ordered_late','constant_ordered_late','split_not_ordered','constant_not_ordered','call_interval_min','split_finish_min','constant_finish_min'],...visible.map((x,i)=>{
 const f=flatRows[i],timed=$('delay').value==='timed'
 return [x.date,x.n,x.fixed,x.q,$('hold').value,$('delay').value,timed||$('delay').value==='observed'?$('minutes').value:'',timed?$('pace').value:'',$('delay').value==='observed'?readDrill().join(' '):'',x.start,x.need,x.add,x.short,x.extra,f.start,f.need,f.add,f.short,f.extra,x.used.map(r=>r.date).join(' '),x.need-x.add,f.need-f.add,x.extra+x.late,f.extra+f.late,x.called,f.called,x.late,f.late,x.uncalled,f.uncalled,timed?$('interval').value:'',...[x,f].map(r=>timed?DrillBook.rolling(r.called/5,+$('minutes').value,+$('pace').value,+$('interval').value).finishes.join(' '):'')]
})])
$('stream').onchange=weigh;$('pick').onchange=inspect
$('fileBtn').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 const file=$('file').files[0];if(!file)return
 try{
  if(file.size>250000)throw Error('Use a CSV under 250 KB.')
  records=SchoolAudit.csv(await file.text());$('error').textContent='Local measurements loaded for this tab.';weigh()
 }catch(e){$('error').textContent=e.message}
 $('file').value=''
}
$('template').onclick=()=>download('example-measurements.csv',[['date','menu','kitchen_kg','plate_kg','diners'],['2026-09-01',1,2.5,4,110],['2026-09-08',1,3,4.1,105],['2026-09-15',1,2,3,108]])
$('resetData').onclick=()=>{records=original;$('error').textContent='';weigh()}
setup(original);weigh()
