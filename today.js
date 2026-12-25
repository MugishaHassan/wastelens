'use strict'
const el=id=>document.getElementById(id),KEY='wastelens-today-v1'
const school=SchoolAudit.clean(schoolDays).map(r=>({date:r.date,n:r.n}))
const example={close:'13:00',pace:5,notice:15,cap:430,batch:5}
const pretty=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
const count=(n,one,many)=>n+' '+(n===1?one:many)
let mine={settings:{close:'13:00',pace:10,notice:20,cap:'',batch:10},log:[]},own=false,current=null,ready=[],saved=true
try{
 const s=JSON.parse(localStorage.getItem(KEY))
 if(s){Today.settings({...s.settings,cap:s.settings.cap===''?s.settings.batch:s.settings.cap});mine={settings:s.settings,log:s.log.map(r=>Meals.validate(r.date,r.n)),calls:s.calls&&Array.isArray(s.calls.ready)&&s.calls.ready.every(Number.isInteger)?s.calls:null}}
}catch{el('status').textContent='Your saved lunches could not be read. Open an exported file to restore them.'}
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(mine));saved=true}catch{saved=false}}
const FIELDS=['close','pace','notice','cap','batch']
const read=()=>Object.fromEntries(FIELDS.map(k=>[k,el(k).value]))
const log=()=>own?mine.log:school
const date=()=>own?el('dayMine').value:el('dayPick').value
function tray(){
 const total=current.limit/current.batch,cooked=current.start/current.batch
 el('tray').hidden=total>220;el('keyHeld').hidden=cooked===total
 el('tray').innerHTML=total>220?'':Array.from({length:total},(_,i)=>'<i class="'+(i<cooked?'':'held')+'"></i>').join('')
}
function draw(){
 el('setupError').textContent=''
 try{current=Today.plan(log(),date(),read())}
 catch(e){current=null;const blank=own&&el('cap').value==='';for(const id of ['advice','begin','begun','keyRow'])el(id).hidden=true;el('begin').onclick=null;el('tray').hidden=true;el('copy').disabled=el('printCard').disabled=true;el('callTitle').hidden=true;el('dayName').textContent='';el('setupError').textContent=blank?'':e.message;el('start').textContent='–';el('then').textContent=blank?'Enter how many portions you usually prepare.':'Check the settings below.';el('calls').innerHTML='';el('tray').innerHTML='';el('why').textContent='';el('answer').textContent='';return}
 el('keyRow').hidden=false;el('copy').disabled=el('printCard').disabled=false
 const p=current,back=p.reserve*p.batch
 el('dayName').textContent=pretty(p.date)
 el('start').textContent=p.start
 el('then').textContent=p.reserve?'Hold '+back+' back, ready to cook in '+count(p.reserve,'batch','batches')+' of '+p.batch+'.':'Cook everything at the start today.'
 el('callTitle').hidden=!p.reserve
 el('calls').innerHTML=p.calls.map(c=>'<li><b>'+Today.clock(c.by)+'</b>for '+c.batches+' more '+(c.batches===1?'batch':'batches')+'</li>').join('')
 el('why').textContent=p.learning?'Keep your usual amount for now. '+count(p.learning,'more recorded lunch','more recorded lunches')+' and WasteLens can suggest holding food back.'
  :!p.reserve?(p.notice<p.pace?'A batch takes longer than your warning time, so nothing can safely be held back.':'Earlier lunches point to the full amount, so there is nothing to hold.')
  :'The last '+count(p.used.length,p.sameDay?Meals.days[Meals.day(p.date)]:'lunch',p.sameDay?Meals.days[Meals.day(p.date)]+'s':'lunches')+' had '+p.used.map(r=>r.n).join(', ')+' people. The forecast is '+p.forecast+'. We hold back only what you can still cook in the last '+p.notice+' minutes.'
 el('advice').hidden=!p.suggest
 if(p.suggest){el('adviceText').textContent='Your usual '+p.limit+' looks high. The most people at these '+p.used.length+' lunches was '+p.highest+'.';el('lower').textContent='Plan for '+p.suggest+' instead'}
 tray();decide()
}
function decide(){
 if(!current)return
 const box=el('answer');let f
 el('begin').hidden=true
 el('begun').hidden=!ready.length;el('begunText').textContent='Already started: '+count(ready.length,'batch','batches')+', ready at '+ready.map(Today.clock).join(', ')+'.'
 try{f=Today.refill(current,{left:el('left').value,waiting:el('waiting').value,now:el('now').value,ready})}
 catch(e){box.className='answer';box.textContent='Enter the time, the portions left and the people still to serve.';return}
 box.className='answer'+(f.short?' warn':'')
 const times=f.ready.map(Today.clock).join(', ')
 const lost=count(f.short,'person','people')+' would go without. '
 const why=f.reason==='time'?'There is no time for another batch.':f.reason?'That uses everything held back.':''
 const head=f.start?'Start '+count(f.start,'batch','batches')+' now.':f.need?(current.reserve&&!f.free?'Nothing is left to cook.':f.reason==='time'?'It is too late to cook more.':'Nothing was held back today.'):'No refill needed.'
 const body=f.start?'Ready at '+times+'. '+(f.short?lost+why+' Offer them something else now, before they queue.':f.spare?'Everyone is covered, with '+f.spare+' to spare.':'Everyone is covered.')
  :f.need?lost+(f.reason==='time'?why:'')+' Offer them something else now, before they queue.':f.cooking?'The batches already cooking are enough.':'Anything started now would be left over.'
 box.innerHTML='<strong></strong><p></p>';box.firstChild.textContent=head;box.lastChild.textContent=body
 el('begin').hidden=!f.start;el('begin').textContent=f.start===1?'I have started it':'I have started them'
 el('begin').onclick=()=>{ready=ready.concat(f.ready);keep();decide();el('unstart').focus()}
}
function keep(){if(own){mine.calls={date:date(),ready};store()}}
function recall(){ready=own&&mine.calls&&mine.calls.date===date()?mine.calls.ready:[]}
el('unstart').onclick=()=>{ready=[];keep();decide();el('now').focus()}
el('lower').onclick=()=>{el('cap').value=current.suggest;el('cap').dispatchEvent(new Event('input'));el('cap').focus()}
function reveal(){
 const actual=school.find(r=>r.date===date()).n,p=current
 if(!p)return
 const need=Math.max(0,actual-p.start),add=Math.min(p.reserve,Math.ceil(need/p.batch)),total=p.start+add*p.batch
 const over=Math.max(0,total-actual),short=Math.max(0,actual-total),all=Math.max(0,p.limit-actual),gap=Math.max(0,actual-p.limit)
 const o=el('outcome');o.hidden=false;o.className='answer'+(short?' warn':'')
 o.innerHTML='<strong></strong><p></p>'
 o.firstChild.textContent=count(actual,'person','people')+' came to lunch.'
 o.lastChild.textContent=(add?'The kitchen needed '+count(add,'more batch','more batches')+'. ':'No refill was needed. ')
  +(short?(short===gap?short+' would still go without, the same as cooking all '+p.limit+' at the start. This day needed more than the usual amount.':short+' would go without, against '+gap+' if all '+p.limit+' were cooked at the start.')
  :over+' portions left over, against '+all+' if all '+p.limit+' were cooked at the start.'+(over===all?' Holding back made no difference.':''))+' This assumes refills arrive on time.'
}
function table(){
 const rows=mine.log.slice(-6).reverse()
 el('logTable').innerHTML=rows.length?'<table><thead><tr><th>Lunch</th><th>People asking for food</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+pretty(r.date)+'</td><td>'+r.n+'</td></tr>').join('')+'</tbody></table><p class="small">'+count(mine.log.length,'lunch','lunches')+' recorded'+(saved?' in this browser.':'. This browser cannot save them, so export before you leave.')+'</p>':''
 el('undo').disabled=el('save').disabled=!mine.log.length
}
function fill(s){for(const k of FIELDS)el(k).value=s[k]}
function mode(value){
 own=value
 el('mine').setAttribute('aria-pressed',own);el('demo').setAttribute('aria-pressed',!own)
 el('dayMine').parentElement.hidden=!own;el('dayPick').parentElement.hidden=own
 el('record').hidden=!own;el('reveal').hidden=own;el('outcome').hidden=true
 el('afterTitle').textContent=own?'After lunch, record the count':'Were we right?'
 el('status').textContent=own?'Using your own numbers.':'Using recorded diner counts from a school in Finland. The kitchen times and the 430 usual portions are our examples, not the school’s own.'
 fill(own?mine.settings:example)
 if(own){
  if(!el('dayMine').value)el('dayMine').value=localDay()
  const d=new Date();el('now').value=Today.clock(d.getHours()*60+d.getMinutes());el('left').value='';el('waiting').value=''
  recall();table()
 }else{ready=[];el('now').value='12:45';el('left').value=0;el('waiting').value=24}
 draw()
}
el('dayPick').innerHTML=school.slice(-20).map(r=>'<option value="'+r.date+'">'+pretty(r.date)+'</option>').join('')
el('dayPick').value='2025-03-19'
el('demo').onclick=()=>mode(false);el('mine').onclick=()=>mode(true)
for(const k of FIELDS)el(k).oninput=()=>{
 el('outcome').hidden=true;draw()
 if(own&&current){mine.settings=read();store()}
}
el('dayPick').onchange=()=>{
 const p=Today.plan(school,date(),read()),n=school.find(r=>r.date===date()).n
 ready=[];el('outcome').hidden=true;el('left').value=Math.max(0,p.start-n);el('waiting').value=Math.max(0,n-p.start);draw()
}
el('dayMine').onchange=()=>{recall();draw()}
for(const k of ['now','left','waiting'])el(k).oninput=decide
el('show').onclick=reveal
el('printCard').onclick=()=>print()
el('copy').onclick=async()=>{
 if(!current)return
 const text=Today.message(current,pretty(current.date))
 try{await navigator.clipboard.writeText(text);el('copied').textContent='Copied. Paste it into a text or WhatsApp message.'}
 catch{el('copied').textContent=text}
}
el('logForm').onsubmit=e=>{
 e.preventDefault();el('logError').textContent=''
 try{
  const [a,b]=['served','missed'].map(k=>Meals.validate(date(),el(k).value).n)
  const row=Meals.validate(date(),a+b)
  if(date()>localDay())throw Error('Record a lunch after it has been served.')
  mine.log=mine.log.filter(r=>r.date!==row.date).concat(row).sort((x,y)=>x.date.localeCompare(y.date))
  store();el('served').value=el('missed').value='';table();draw()
  el('status').textContent='Saved '+row.n+' for '+pretty(row.date)+'.'
 }catch(err){el('logError').textContent=err.message}
}
el('undo').onclick=()=>{
 const r=mine.log[mine.log.length-1]
 if(!confirm('Remove '+pretty(r.date)+' ('+r.n+' people)?'))return
 mine.log.pop();store();table();draw()}
el('save').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['date,demand\n'+mine.log.map(r=>r.date+','+r.n).join('\n')+'\n'],{type:'text/csv'}))
 a.download='my-lunches.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
el('open').onclick=()=>el('file').click()
el('file').onchange=async e=>{
 el('logError').textContent=''
 const file=e.target.files[0];if(!file)return
 try{
  if(file.size>150000)throw Error('Choose a file under 150 KB.')
  const rows=Meals.csv(await file.text())
  if(mine.log.length&&!confirm('Replace the '+mine.log.length+' lunches recorded here?'))return
  mine.log=rows;store();table();draw()
 }catch(err){el('logError').textContent=err.message}
 finally{e.target.value=''}
}
mode(mine.log.length>0||mine.settings.cap!=='')
