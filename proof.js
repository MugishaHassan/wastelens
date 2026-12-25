'use strict'
;(()=>{
 const {$,num}=Stage,main=RESULTS.main.every,per=(a,b)=>100*a/b,fewer=t=>per(t.all.left-t.live.left,t.all.left),extra=(t,r='live')=>1e6*(t[r].short-t.all.short)/t.eaten
 const years=Object.entries(RESULTS.main.years),top=Math.max(...years.map(([,t])=>per(t.all.left,t.meals)))
 $('#years').innerHTML='<div class="dayhead" role="row"><span role="columnheader">School year</span><span role="columnheader">Cook everything</span><span role="columnheader">WasteLens</span></div>'+years.map(([y,t])=>{const a=per(t.live.left,t.meals),b=per(t.all.left,t.meals);return `<div class="row" role="row" title="${num(t.lunches)} lunches, ${num(t.meals)} meals ordered, ${fewer(t).toFixed(0)}% fewer left over"><span class="date" role="rowheader">${y} to ${(+y+1)%100}</span><span class="bell" aria-hidden="true" style="--a:${a/top*100}%;--b:${b/top*100}%"><i class="bar"></i><i class="dot usual"></i><i class="dot ours"></i></span><span class="n" role="cell">${b.toFixed(1)}</span><span class="n" role="cell">${a.toFixed(1)}</span></div>`}).join('')
 const KITCHENS={main:'Main test',rush:'The same, with rushes and lulls',oven10:'Ten trays at once',oven10rush:'Ten trays at once, with rushes and lulls',slow30:'30 minutes to heat, six trays at once, two-hour lunch',slow45:'45 minutes to heat, ten trays at once, two-hour lunch',big20:'Trays of 20, 30 minutes to heat, 90-minute lunch'}
 const TROUBLE={unknown:'Usual class sizes not known',unmarked:'Nobody marks the absent classes',uneven:'Class sizes swing twice as much',late3:'Every tray 3 minutes late',late6:'Every tray 6 minutes late'}
 const cut=(t,r)=>{const v=per(t.all.left-t[r].left,t.all.left);return (v>=0?'−':'+')+Math.abs(v).toFixed(0)+'%'}
 const lines=o=>Object.keys(o).map(n=>{const t=RESULTS[n].every;return `<tr><th scope="row">${o[n]}</th>${['live','low'].map(r=>`<td>${cut(t,r)}</td><td${extra(t,r)>1000?' class="bad"':''}>${num(extra(t,r))}</td>`).join('')}</tr>`}).join('')
 $('#cases').innerHTML=`<caption>Compared with heating everything first. "Without" is the extra people, out of every million, who found no meal left. Both ways heat the same trays before lunch.</caption><thead><tr><td></td><th scope="colgroup" colspan="2">WasteLens</th><th scope="colgroup" colspan="2">Heat more when it looks low</th></tr><tr><th scope="col">Kitchen</th><th scope="col">Left over</th><th scope="col">Without</th><th scope="col">Left over</th><th scope="col">Without</th></tr></thead><tbody>${lines(KITCHENS)}<tr class="rule"><th scope="rowgroup" colspan="5">When things go wrong in the main test</th></tr>${lines(TROUBLE)}</tbody>`

 // Run it all again: on several cores if the browser allows it, otherwise in small steps here.
 const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('The city data did not load. Check your connection and press again.'));document.head.append(s)})
 const work=(list,i,of,kit,o,tell)=>{let t=Trial.blank(),n=0;for(let j=i;j<list.length;j+=of){Trial.add(t,list[j],kit,o,['live','low']);if(++n%200===0){tell(t);t=Trial.blank()}}tell(t)}
 const merge=(a,b)=>{for(const k in b)if(typeof b[k]==='object')merge(a[k]??={},b[k]);else a[k]=(a[k]||0)+b[k];return a}
 let kit=Trial.KITCHEN,o={}
 const standard=()=>!o.rush&&Object.keys(Trial.KITCHEN).every(k=>kit[k]===Trial.KITCHEN[k])
 function show(t,done){
  $('#count').textContent=num(t.lunches)+' lunches';$('#bar').value=t.lunches
  $('#found').textContent=!t.lunches?'Loading the city data.':`Heating everything first left ${num(t.all.left)} meals over. WasteLens left ${num(t.live.left)}, ${fewer(t).toFixed(1)}% fewer, and ${num(t.live.short-t.all.short)} more people of ${num(t.eaten)} found no meal. Heating more when it looks low left ${num(t.low.left)}, and ${num(t.low.short-t.all.short)} found no meal.`+(done&&standard()?t.live.left===main.live.left&&t.live.short===main.live.short&&t.low.short===main.low.short&&t.lunches===main.lunches?' This matches the published result exactly.':' This does not match the published result. Please report it.':'')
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
  for(let i=0;i<list.length;){const stop=performance.now()+40;while(i<list.length&&performance.now()<stop)Trial.add(total,list[i++],kit,o,['live','low']);show(total);await new Promise(r=>setTimeout(r))}
 }
 $('#kit').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target.elements,b=$('#run');kit={};o=f.rush.checked?{rush:.5}:{}
  for(const n of ['tray','cook','oven','minutes']){const x=f[n],v=+x.value;x.toggleAttribute('aria-invalid',!(Number.isInteger(v)&&v>=+x.min&&v<=+x.max));if(x.hasAttribute('aria-invalid')){$('#found').textContent=`${x.parentNode.firstChild.textContent} must be a whole number from ${x.min} to ${x.max}.`;x.focus();return}kit[n]=v}
  b.disabled=true;b.textContent='Running';let total=Trial.blank();show(total)
  try{
   try{if(!location.protocol.startsWith('http'))throw Error('no workers');await onCores(total)}catch{total=Trial.blank();await here(total)}
   show(total,true);b.textContent='Run it again'
  }catch(x){$('#found').textContent=x.message;b.textContent='Run the test'}
  b.disabled=false
 })
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})
})()
