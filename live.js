'use strict'
// The WasteLens rule. Heat a tray as soon as it is almost certain to be needed. Keep the others cold.
// Each class that eats changes the odds. A tray still in doubt waits until the last safe minute, and goes in if it will probably feed someone.
const Live=(()=>{
 // Chosen on one Finnish school and half of the Nantes canteens. The other half is only for marking.
 const RULE=Object.freeze({
  recent:8,   // earlier lunches to learn from, same weekday when possible
  least:5,    // with fewer lunches than this, heat everything as usual. The same number is needed to look at one weekday only
  strange:.5, // a lunch with less than this share of the usual people was a strike or a trip, not a quiet day
  order:.05,  // ignore a change in the meals ordered up to this size
  spread:.09, // how far today may drift from a recent lunch
  odd:.1,     // share of lunches that look like nothing recent: a trip, a virus, a match
  vary:.12,   // how much a class differs from its usual size on the day
  care:10,    // one person without food counts as much as ten meals left over
  certain:.85,// heat a tray without waiting once it is this likely to be needed
  pair:2,     // two or more at a time, so that the cook is not called for every single tray
  sure:.9,    // plan for a fairly busy lunch when working out when food runs out
  slack:.25,  // plan for every tray to take this much longer than it should
  answer:2,   // plan for the cook to need these minutes to answer a call
  spare:3,    // and keep these minutes in hand, unless the kitchen asks for more
  batch:3,    // trays due within these minutes of each other go in together
  lost:.03,   // share of the meals served that nobody taps, until a kitchen's own leftovers show how many it is there
  quiet:.02,  // below this chance of needing more, stop
  most:.4})   // never hold back more than this share of the meals
 const day=d=>new Date(d+'T12:00:00Z').getUTCDay()
 const middle=a=>[...a].sort((x,y)=>x-y)[a.length>>1]
 const normal=rows=>{const least=RULE.strange*middle(rows.slice(-RULE.recent).map(r=>r.n));return rows.filter(r=>r.n>=least).slice(-RULE.recent)}
 function recent(log,date){
  const prior=log.filter(r=>r.date<date).sort((a,b)=>a.date<b.date?-1:1)
  if(prior.length<RULE.least)return []
  const same=prior.filter(r=>day(r.date)===day(date))
  return normal(same.length>=RULE.least?same:prior)
 }
 // How many to expect after each of those lunches. More meals ordered than on that day means more people are coming, so its count
 // grows with the order. Never the other way round. Where nobody wrote the old order down, it was at most a fifth above the busiest day.
 function expect(rows,meals){
  const top=1.2*Math.max(0,...rows.map(r=>r.n))
  return rows.map(r=>Math.round(r.n*Math.max(1,meals/(r.meals||top)/(1+RULE.order))))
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
 // The chance that more than x people eat.
 const chance=(v,x)=>{let q=0;for(let i=0;i<v.n.length;i++)if(v.n[i]>x)q+=v.w[i];return q}
 // Cold trays worth heating: each must be expected to feed people more than it wastes, ten to one.
 function wanted(v,supply,tray,most){
  let k=0
  for(;k<most;k++){const base=supply+k*tray;let g=0
   for(let i=0;i<v.n.length;i++){const eat=Math.max(0,Math.min(tray,v.n[i]-base));g+=v.w[i]*(RULE.care*eat-(tray-eat))}
   if(g<=0)break}
  return k
 }
 const slow=k=>k.cook*(1+RULE.slack)+RULE.answer
 const spare=k=>k.spare??RULE.spare
 const loads=(k,from)=>Math.max(0,Math.floor((k.close-spare(k)-from)/slow(k)+1e-9))
 // If nobody can watch the line, because the phone broke or was forgotten, all cold trays go in at one minute that the cook wrote down
 // before lunch. It leaves time for every load, and it is early enough for the busiest of the recent lunches.
 function alone(k,cold,counts){
  if(!cold||!counts.length)return null
  const first=k.meals-cold*k.tray,most=Math.max(...counts),end=k.close-spare(k)-Math.ceil(cold/k.oven)*slow(k)
  return Math.max(k.open,Math.floor(Math.min(end,most>first?k.open+(k.close-k.open)*first/most-slow(k)-spare(k):Infinity)))
 }
 function plan(k,counts,here=1){
  if(!counts.length)return {first:k.meals,cold:0,why:'new'}
  const v=look(prior(counts,here)),slots=loads(k,k.open),most=Math.min(slots*k.oven,Math.floor(k.meals*RULE.most/k.tray));let cold=0
  while(cold<most&&chance(v,k.meals-(cold+1)*k.tray)<RULE.certain)cold++
  return {first:k.meals-cold*k.tray,cold,why:cold?'line':!slots?'slow':!most?'big':'sure'}
 }
 // Each cold tray has its own last safe minute. s: now, seen, share (part that has eaten), cooked (trays in the oven included),
 // cold trays left, ready (finish times of the trays in the oven)
 function call(k,v,s,next=1){
  const oven=s.ready.filter(t=>t>s.now).sort((a,b)=>a-b),free=oven.length<k.oven?s.now:oven[oven.length-k.oven]
  const need=chance(v,s.cooked),base={need,want:0,n:0,by:null,out:null,low:v.low,high:v.high,cooked:s.cooked}
  if(!s.cold)return {...base,say:'none'}
  const fits=Math.floor((k.close-1-free)/k.cook)*k.oven
  if(fits<=0)return {...base,say:'late'}
  if(need<RULE.quiet)return {...base,say:'stop'}
  // On a busy day, the minute when the food runs out if j more trays are heated.
  const out=j=>{const have=s.cooked+j*k.tray;return v.busy>have&&s.share<1?s.now+(k.close-s.now)*Math.max(0,have-s.seen)/(v.busy-s.seen):null}
  const want=wanted(v,s.cooked,k.tray,Math.min(s.cold,fits)),end=k.close-spare(k)
  if(!want)return {...base,say:'wait',out:out(0)}
  const by=j=>{const o=out(j);return Math.min(end-Math.ceil((want-j+oven.length)/k.oven)*slow(k),o==null?Infinity:o-slow(k)-spare(k))}
  let n=0,e=0;const most=k.oven-oven.length;if(by(0)<s.now+next)while(n<want&&n<most&&by(n)<s.now+next+RULE.batch)n++
  // Almost certain to be needed: waiting would save nothing, and an oven that stops later can no longer spoil it.
  while(e<want&&e<most&&chance(v,s.cooked+e*k.tray)>=RULE.certain)e++
  if(e>n&&(e>=Math.min(RULE.pair,want)||e===most))n=e
  const o=out(0),empty=o!=null&&o-slow(k)-spare(k)<=end-Math.ceil((want+oven.length)/k.oven)*slow(k)
  return {...base,say:n?'start':'wait',want,n,due:by(0)<s.now+next,by:Math.max(by(0),free),out:o,empty}
 }
 // What the cook is asked to do now. A call stays up until it is answered. Only two things take it away:
 // it is too late for a tray to be ready, or the line has shown that no more food is needed.
 // up: the call already on the screen, {n, t}, or null. The answer adds n, the trays to put in now.
 function ask(k,v,s,up){
  const c=call(k,v,s),room=Math.min(s.cold,k.oven-s.ready.filter(t=>t>s.now).length)
  if(up&&room>0&&c.say!=='late'&&c.say!=='stop')return {...c,say:'start',want:Math.max(c.want,up.n),n:Math.min(Math.max(up.n,c.n),room),since:up.t}
  return c.n?{...c,since:s.now}:c
 }
 // classes: {size, state:'todo'|'done'|'away', n: people counted, or null when a class ate and nobody counted}
 // share: part of today's crowd that was counted. through: part that has eaten, counted or not.
 // A class that should have been by now, but was not tapped, counts as eaten and not counted. late: which ones.
 function progress(classes,k,now){
  const late=[];let come=0,been=0
  for(const c of classes)if(c.state!=='away'){come++;if(c.state==='done')been++}
  if(k){const due=Math.floor(come*Math.min(1,Math.max(0,(now-k.open)/Math.max(1,k.close-k.open-4))))-1;for(let i=0;i<classes.length&&been+late.length<due;i++)if(classes[i].state==='todo')late.push(i)}
  let all=0,here=0,through=0,known=0,seen=0
  classes.forEach((c,i)=>{all+=c.size;if(c.state==='away')return;here+=c.size;if(c.state==='done'||late.includes(i))through+=c.size;if(c.state==='done'&&c.n!=null){known+=c.size;seen+=c.n}})
  const part=x=>here?Math.min(1,x/here):1
  return {seen,groups:Math.max(1,come),here:all?here/all:1,share:part(known),through:part(through),late}
 }
 // One look at the lunch. My kitchen, the replay and the test on real canteens all decide with this.
 // s: now, cooked, cold, ready. up: the call already on the screen, or null. k.lost: meals served for each one tapped, less one.
 let last={}
 function now(k,counts,classes,s,up){
  const q=progress(classes,k,s.now),p={...q,seen:q.seen*(1+(k.lost||0))},key=counts.join()+'|'+p.here;if(last.key!==key)last={key,prior:prior(counts,p.here)}
  const view=look(last.prior,p),gone=p.seen+(p.through-p.share)*view.likely // counted, and a fair share of today's likely total for the rest
  return {p,view,call:ask(k,view,{...s,seen:gone,share:p.through},up)}
 }
 return {RULE,middle,normal,recent,expect,prior,look,chance,wanted,alone,plan,call,ask,progress,now}
})()
if(typeof module!=='undefined')module.exports=Live
