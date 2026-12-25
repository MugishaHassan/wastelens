'use strict'
// Replays every real lunch with the shipped rule. Runs in Node and in the browser.
const TL=typeof module!=='undefined'?require('./live.js'):Live,TN=typeof module!=='undefined'?require('./line.js'):Line
const Trial=(()=>{
 const START=Date.UTC(2011,0,1),iso=n=>new Date(START+n*864e5).toISOString().slice(0,10),weekday=n=>new Date(START+n*864e5).getUTCDay()
 const middle=a=>[...a].sort((x,y)=>x-y)[a.length>>1]
 const KITCHEN={tray:10,cook:15,oven:3,minutes:75}
 // half: 'seen' canteens helped choose the settings, 'new' ones never did.
 function lunches(data){
  const out=[],city={}
  for(const name in data.canteens){
   const a=data.canteens[name],half=TN.hash(name)%2?'new':'seen',days={},all=[];let d=0
   for(let i=0;i<a.length;i+=3){
    d+=a[i];const w=weekday(d),same=days[w]??=[],meals=a[i+1],n=a[i+2]
    if(all.length>=TL.RULE.least){const counts=(same.length>=3?same:all).slice(-TL.RULE.recent);out.push({name,half,d,date:iso(d),meals,n,counts,usual:middle(counts)})}
    if(same.length>=3){const c=city[d]??=[0,0];c[0]+=n;c[1]+=middle(same.slice(-8))}
    same.push(n);all.push(n)
   }
  }
  // Strikes and closures across the whole city are announced ahead, so kitchens already plan for them.
  for(const x of out){const c=city[x.d];x.strike=!!c&&c[0]<.7*c[1];x.year=+x.date.slice(0,4)-(+x.date.slice(5,7)<8?1:0)}
  return out
 }
 function sizes(x,o={}){
  const base=TN.school(x.name,x.usual),r=TN.rng(TN.hash(x.name)+1)
  return {shares:o.unknown?null:base.map(b=>b*(1+.05*TN.gauss(r))),sizes:TN.classes(base,x.n,x.usual,TN.hash(x.name+x.date),TN.hash(x.date+x.name)%2===1,o.noise)}
 }
 function one(x,rule,kitchen=KITCHEN,o={},line=sizes(x,o)){
  const k={meals:x.meals,tray:kitchen.tray,cook:kitchen.cook,oven:kitchen.oven,open:720,close:720+kitchen.minutes}
  return TN.lunch(k,x.counts,line.sizes,{rule,shares:line.shares,slow:o.slow||0,told:o.told||'before',rush:o.rush||0,seed:TN.hash(x.date+x.name)}).run()
 }
 const blank=()=>({lunches:0,meals:0,eaten:0,all:{left:0,short:0},low:{left:0,short:0},live:{left:0,short:0,cold:0,calls:0,held:0,waits:0,waitMin:0},best:{left:0,short:0}})
 function add(t,x,kitchen,o,rules=['low','live','best']){
  const line=sizes(x,o);t.lunches++;t.meals+=x.meals;t.eaten+=x.n;t.all.left+=Math.max(0,x.meals-x.n);t.all.short+=Math.max(0,x.n-x.meals)
  for(const rule of rules){const r=one(x,rule,kitchen,o,line),q=t[rule];q.left+=r.left;q.short+=r.short;if(rule==='live'){q.cold+=r.cold;q.calls+=r.calls;q.held+=r.cold+r.calls;q.waits+=r.waits;q.waitMin+=r.waitMin}}
  return t
 }
 return {KITCHEN,lunches,sizes,one,blank,add,iso}
})()
if(typeof module!=='undefined')module.exports=Trial
