'use strict'
;(()=>{
 const {$,num}=Stage,main=RESULTS.main.every,per=(a,b)=>100*a/b,fewer=t=>per(t.all.left-t.live.left,t.all.left),extra=(t,r='live')=>1e6*(t[r].short-t.all.short)/t.eaten
 const years=Object.entries(RESULTS.main.years),top=Math.max(...years.map(([,t])=>per(t.all.left,t.meals)))
 $('#years').innerHTML='<div class="dayhead" role="row"><span role="columnheader">School year</span><span role="columnheader">Heat all first</span><span role="columnheader">WasteLens</span></div>'+years.map(([y,t])=>{const a=per(t.live.left,t.meals),b=per(t.all.left,t.meals);return `<div class="row" role="row" title="${num(t.lunches)} lunches, ${num(t.meals)} meals ordered, ${fewer(t).toFixed(0)}% fewer left over"><span class="date" role="rowheader">${y} to ${(+y+1)%100}</span><span class="bell" aria-hidden="true" style="--a:${a/top*100}%;--b:${b/top*100}%"><i class="bar"></i><i class="dot usual"></i><i class="dot ours"></i></span><span class="n" role="cell">${b.toFixed(1)}</span><span class="n" role="cell">${a.toFixed(1)}</span></div>`}).join('')
 // The main test, five ways. The last one shows how much any forecast could save at most.
 const WAYS=[['all','Heat everything first'],['low','By eye: heat more when it looks low'],['recount','With a pencil: count again after each class'],['live','WasteLens'],['best','If the cook knew the number']]
 $('#ways').innerHTML='<caption>The main test, five ways. The last four keep the same trays cold at the start.</caption><thead><tr><td></td><th scope="col">Hot meals left over</th><th scope="col">More people without lunch</th></tr></thead><tbody>'+WAYS.map(([k,name])=>`<tr${k==='live'?' class="us"':''}><th scope="row">${name}</th><td>${num(main[k].left)}</td><td${extra(main,k)>1000?' class="bad"':''}>${num(main[k].short-main.all.short)}</td></tr>`).join('')+'</tbody>'
 const KITCHENS={main:'Main test',steady:'A steady line, no rushes',oven3:'Three trays at once',oven10:'Ten trays at once',slow30:'30 minutes to heat',slow45:'45 minutes to heat',slow60:'60 minutes to heat',big20:'Trays of 20, 30 minutes to heat, 90-minute lunch',busiest:'No orders: cook as many as on the busiest recent day'}
 const TROUBLE={answer5:'The cook takes 5 minutes to answer',taps:'Classes are tapped, but nobody counts',taplate:'Every tap comes 5 minutes late',miss:'1 meal in 20 is never tapped',missknown:'The same, once WasteLens has learned it',unknown:'Usual class sizes not known',unmarked:'Nobody marks the absent classes',uneven:'Class sizes swing twice as much',last:'The last class is twice its usual size',late5:'Every tray 5 minutes late',stop:'The oven stops for 10 minutes',dead0:'The phone stops when the doors open',bad:'A bad day: late answers, late taps, slow trays, 3 meals in 100 never tapped',badknown:'The same habits, once WasteLens has learned them'}
 const cut=(t,r)=>{const v=per(t.all.left-t[r].left,t.all.left);return Math.abs(v)<.5?'0%':(v>0?'−':'+')+Math.abs(v).toFixed(0)+'%'}
 const lines=o=>Object.keys(o).map(n=>{const t=RESULTS[n].every;return `<tr><th scope="row">${o[n]}</th>${['live','recount'].map(r=>`<td>${cut(t,r)}</td><td${extra(t,r)>1000?' class="bad"':''}>${num(extra(t,r))}</td>`).join('')}</tr>`}).join('')
 $('#cases').innerHTML=`<caption>Compared with heating everything first. "Without" is how many more people in every million found no meal left. Both ways heat the same trays before lunch.</caption><thead><tr><td></td><th scope="colgroup" colspan="2">WasteLens</th><th scope="colgroup" colspan="2">With a pencil</th></tr><tr><th scope="col">Kitchen</th><th scope="col">Left over</th><th scope="col">Without</th><th scope="col">Left over</th><th scope="col">Without</th></tr></thead><tbody>${lines(KITCHENS)}<tr class="rule"><th scope="rowgroup" colspan="5">The main test, when things go wrong</th></tr>${lines(TROUBLE)}</tbody>`

 // Run it all again: on several cores if the browser allows it, otherwise in small steps here.
 const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('The city data did not load. Check your connection and press again.'));document.head.append(s)})
 const work=(list,i,of,kit,o,tell)=>{let t=Trial.blank(),n=0;for(let j=i;j<list.length;j+=of){Trial.add(t,list[j],kit,o,['live','recount']);if(++n%200===0){tell(t);t=Trial.blank()}}tell(t)}
 const merge=(a,b)=>{for(const k in b)if(typeof b[k]==='object')merge(a[k]??={},b[k]);else a[k]=(a[k]||0)+b[k];return a}
 let kit=Trial.KITCHEN,o={}
 const standard=()=>o.rush===Trial.USUAL.rush&&o.answer===Trial.USUAL.answer&&Object.keys(Trial.KITCHEN).every(k=>kit[k]===Trial.KITCHEN[k])
 function show(t,done){
  $('#count').textContent=num(t.lunches)+' lunches';$('#bar').value=t.lunches
  $('#found').textContent=!t.lunches?'Loading the city data.':`Heating everything first left ${num(t.all.left)} meals over. WasteLens left ${num(t.live.left)}, ${fewer(t).toFixed(1)}% fewer, and ${num(t.live.short-t.all.short)} more people of ${num(t.eaten)} found no meal. With a pencil it was ${num(t.recount.left)}, and ${num(t.recount.short-t.all.short)}.`+(done&&standard()?t.live.left===main.live.left&&t.live.short===main.live.short&&t.recount.left===main.recount.left&&t.lunches===main.lunches?' This matches the published result exactly.':' This does not match the published result. Please report it.':'')
 }
 function onCores(total){
  const n=Math.max(2,Math.min(8,(navigator.hardwareConcurrency||4)-1)),at=f=>JSON.stringify(new URL(f,location.href).href)
  const code=`importScripts(${['live.js','line.js','trial.js','data/nantes.js'].map(at).join()});const merge=0,work=${work};onmessage=e=>{const list=Trial.lunches(NANTES).filter(x=>x.half==='new'&&!x.strike);work(list,...e.data,t=>postMessage(t));postMessage(null)}`
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'})),team=[]
  return Promise.all(Array.from({length:n},(_,i)=>new Promise((ok,no)=>{const w=new Worker(url);team.push(w);w.onerror=e=>{e.preventDefault();no(Error('no workers'))};w.onmessage=e=>{if(!e.data)return ok();merge(total,e.data);show(total)};w.postMessage([i,n,kit,o])}))).finally(()=>{team.forEach(w=>w.terminate());URL.revokeObjectURL(url)})
 }
 async function here(total){
  if(typeof NANTES==='undefined')await script('data/nantes.js')
  const list=Trial.lunches(NANTES).filter(x=>x.half==='new'&&!x.strike)
  for(let i=0;i<list.length;){const stop=performance.now()+40;while(i<list.length&&performance.now()<stop)Trial.add(total,list[i++],kit,o,['live','recount']);show(total);await new Promise(r=>setTimeout(r))}
 }
 $('#kit').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target.elements,b=$('#run');kit={};o={rush:f.rush.checked?Trial.USUAL.rush:0}
  for(const n of ['tray','cook','oven','minutes','answer']){const x=f[n],v=+x.value;x.toggleAttribute('aria-invalid',!(Number.isInteger(v)&&v>=+x.min&&v<=+x.max));if(x.hasAttribute('aria-invalid')){$('#found').textContent=`${x.parentNode.firstChild.textContent} must be a whole number from ${x.min} to ${x.max}.`;x.focus();return}(n==='answer'?o:kit)[n]=v}
  b.disabled=true;b.textContent='Running';let total=Trial.blank();show(total)
  try{
   try{if(!location.protocol.startsWith('http'))throw Error('no workers');await onCores(total)}catch{total=Trial.blank();await here(total)}
   show(total,true);b.textContent='Run it again'
  }catch(x){$('#found').textContent=x.message;b.textContent='Run the test'}
  b.disabled=false
 })
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})
})()
