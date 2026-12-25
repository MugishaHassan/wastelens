'use strict'
// The WasteLens rule. Cook first what your quietest recent lunch needed. Keep the other trays cold.
// Then let the lunch line decide, at the last safe minute, whether each cold tray is needed.
const Live=(()=>{
 // Chosen on one Finnish school and half of the Nantes canteens. The other half is only for marking.
 const RULE=Object.freeze({
  recent:8,   // earlier lunches to learn from, same weekday when possible
  least:5,    // with fewer lunches than this, cook everything as usual
  spread:.09, // how far today may drift from a recent lunch
  odd:.1,     // share of lunches that look like nothing recent: a trip, a virus, a match
  vary:.15,   // how much a class differs from its usual size on the day
  care:10,    // one person without food counts as much as ten meals left over
  sure:.95,   // plan for a fairly busy lunch when working out when food runs out
  slack:.2,   // plan for every tray to take this much longer than it should
  margin:4,   // and keep these minutes spare at the end
  quiet:.02,  // below this chance of needing more, stop
  most:.4})   // never hold back more than this share of the meals
 const day=d=>new Date(d+'T12:00:00Z').getUTCDay()
 function recent(log,date){
  const prior=log.filter(r=>r.date<date).sort((a,b)=>a.date<b.date?-1:1)
  if(prior.length<RULE.least)return []
  const same=prior.filter(r=>day(r.date)===day(date))
  return (same.length>=3?same:prior).slice(-RULE.recent).map(r=>r.n)
 }
 // How likely each final count is before anyone arrives. here: share of the school that is in today.
 function prior(counts,here=1){
  const c=counts.map(x=>x*here),mid=c.reduce((a,b)=>a+b,0)/c.length,width=Math.max(4,mid*RULE.spread)
  const step=Math.max(1,Math.round(mid/100)),lo=Math.floor(Math.max(0,Math.min(mid*.3,Math.min(...c)-3*width))),hi=Math.ceil(Math.max(...c)+3*width)
  const size=Math.floor((hi-lo)/step)+1,n=new Float64Array(size),w=new Float64Array(size),flat=RULE.odd*c.length*width*2.5066/(hi-lo+1)
  for(let i=0;i<size;i++){n[i]=lo+i*step;let v=flat;for(const x of c){const z=(n[i]-x)/width;v+=(1-RULE.odd)*Math.exp(-.5*z*z)}w[i]=v}
  return {n,w}
 }
 // Update that with the line so far. seen: people served. share: part of today's crowd that has been through.
 function look(p,{seen=0,share=0,groups=1}={}){
  const w=new Float64Array(p.n.length);let total=0
  for(let i=0;i<w.length;i++){const n=p.n[i];if(n<seen)continue
   let v=p.w[i];if(share>0){const s=n*share*(1-share)*(1+n/groups*RULE.vary*RULE.vary)+2,d=seen-n*share;v*=Math.exp(-.5*d*d/s)/Math.sqrt(s)}
   w[i]=v;total+=v}
  // More people than any count we planned for: everyone still to come follows the pace so far.
  if(!(total>0)){const n=Math.max(seen,share>0?Math.round(seen/share):seen);return {n:Float64Array.of(n),w:Float64Array.of(1),low:n,likely:n,high:n,busy:n}}
  const q=[.1,.5,.9,RULE.sure],out=[];let sum=0,j=0
  for(let i=0;i<w.length;i++){w[i]/=total;sum+=w[i];while(j<4&&sum>=q[j]-1e-12)out[j++]=p.n[i]}
  while(j<4)out[j++]=p.n[p.n.length-1]
  return {n:p.n,w,low:out[0],likely:out[1],high:out[2],busy:out[3]}
 }
 // Cold trays worth heating: each must be expected to feed people more than it wastes, ten to one.
 function wanted(v,supply,tray,most){
  let k=0
  for(;k<most;k++){const base=supply+k*tray;let g=0
   for(let i=0;i<v.n.length;i++){const eat=Math.max(0,Math.min(tray,v.n[i]-base));g+=v.w[i]*(RULE.care*eat-(tray-eat))}
   if(g<=0)break}
  return k
 }
 const slow=k=>k.cook*(1+RULE.slack)
 const loads=(k,from)=>Math.max(0,Math.floor((k.close-RULE.margin-from)/slow(k)+1e-9))
 function plan(k,counts,here=1){
  if(!counts.length)return {first:k.meals,cold:0}
  const spare=Math.ceil((k.meals-Math.min(...counts)*here)/k.tray)
  const cold=Math.max(0,Math.min(loads(k,k.open)*k.oven,Math.floor(k.meals*RULE.most/k.tray),spare))
  return {first:k.meals-cold*k.tray,cold}
 }
 // s: now, seen, share, cooked (trays in the oven included), cold trays left, ready (finish times of trays in the oven)
 function call(k,v,s,next=1){
  const oven=s.ready.filter(t=>t>s.now).sort((a,b)=>a-b),free=oven.length<k.oven?s.now:oven[oven.length-k.oven]
  let need=0;for(let i=0;i<v.n.length;i++)if(v.n[i]>s.cooked)need+=v.w[i]
  const base={need,want:0,by:null,out:null}
  if(!s.cold)return {...base,say:'none'}
  if(free+k.cook>k.close-1)return {...base,say:'late'}
  if(need<RULE.quiet)return {...base,say:'stop'}
  const out=v.busy>s.cooked&&s.share<1?s.now+(k.close-s.now)*Math.max(0,s.cooked-s.seen)/(v.busy-s.seen):null
  const want=wanted(v,s.cooked,k.tray,Math.min(s.cold,Math.max(1,loads(k,free)*k.oven)))
  const last=k.close-RULE.margin-Math.ceil((Math.max(1,want)+oven.length)/k.oven)*slow(k)
  if(!want)return {...base,say:'wait',out,by:last}
  const empty=out==null?Infinity:out-slow(k)-RULE.margin,by=Math.min(last,empty)
  return {...base,say:Math.max(by,free)<s.now+next&&free<=s.now?'start':'wait',want,by:Math.max(by,free),out,empty:empty<=last}
 }
 // classes: {size, state:'todo'|'done'|'away', n}
 function progress(classes){
  let all=0,here=0,done=0,seen=0,groups=0
  for(const c of classes){all+=c.size;if(c.state==='away')continue;here+=c.size;groups++;if(c.state==='done'){done+=c.size;seen+=c.n}}
  return {seen,groups:Math.max(1,groups),here:all?here/all:1,share:here?Math.min(1,done/here):1}
 }
 return {RULE,recent,prior,look,wanted,plan,call,progress}
})()
if(typeof module!=='undefined')module.exports=Live
