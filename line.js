'use strict'
// One lunch, minute by minute. The total is real. The order, the minutes and the class sizes are invented here.
// The replay, the challenge and the test on real canteens all run this same code.
const LineLive=typeof module!=='undefined'?require('./live.js'):Live
const Line=(()=>{
 const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
 const gauss=r=>Math.sqrt(-2*Math.log(r()+1e-12))*Math.cos(6.283185307*r())
 const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
 function split(w,n){
  const s=w.reduce((a,b)=>a+b,0)||1,x=w.map(v=>v/s*n),f=x.map(Math.floor);let left=n-f.reduce((a,b)=>a+b,0)
  for(const [,i] of x.map((v,i)=>[v-f[i],i]).filter(q=>w[q[1]]>0).sort((a,b)=>b[0]-a[0]).slice(0,left))f[i]++
  return f
 }
 // The usual size of each class at this canteen, about 22 children each.
 function school(name,usual){const r=rng(hash(name)),g=Math.max(3,Math.round(usual/22));return Array.from({length:g},()=>.75+.5*r())}
 // Share today's real total between the classes. away: on a quiet day whole classes are missing, otherwise every class is a little smaller.
 function classes(base,n,usual,seed,away,noise=.12){
  const r=rng(seed),w=base.map(x=>x*Math.exp(noise*gauss(r))),size=usual/base.length
  if(away&&n<usual){let gone=usual-n;const ix=[...w.keys()];while(gone>=size*.9&&ix.length>1){w[ix.splice(Math.floor(r()*ix.length),1)[0]]=0;gone-=size}}
  return split(w,n)
 }
 // o.rule: 'live', 'all' (heat everything first), 'low' (heat more when it looks low), 'best' (knows the total), 'hand' (a person decides, o.hold trays held back),
 // 'recount' (after each class, divide the people so far by the share of the classes that has eaten, and heat for that number and one spare tray)
 // o.stop: [a, b], the oven stops a minutes after the doors open, for b minutes, and every tray in it is that much later.
 // o.answer: minutes between the call and the trays going in. o.count: 'all' classes are counted, or 'none', when the cook only taps them.
 // o.dead: minutes after the doors open when the phone stops. From then on the cook only has the time written down before lunch.
 // o.miss: share of the meals served that nobody counts. o.lost: the share that WasteLens allows for. o.learned: it has worked that out
 // from the leftovers of the lunches before this one, at which just as many were missed. o.tap: minutes before a class that has eaten is tapped.
 function lunch(k,counts,sizes,o={}){
  const {rule='live',slow=0,stop=null,dead=null,shares=null,told='before',rush=0,seed=1,answer=2,count='all',miss=0,tap=0,learned=false}=o,G=sizes.length,slot=(k.close-k.open-4)/G,n=sizes.reduce((a,b)=>a+b,0),times=[],upto=[0]
  // Classes come evenly, or with rush: some take far longer than others to come through.
  const ends=[];if(rush){const r=rng(seed),w=sizes.map(()=>Math.exp(rush*gauss(r))),all=w.reduce((a,b)=>a+b,0);let at=0;for(const x of w)ends.push(k.open+(k.close-k.open-4)*(at+=x)/all)}
  const from=i=>rush?i?ends[i-1]:k.open:k.open+i*slot,to=i=>rush?ends[i]:k.open+(i+1)*slot
  sizes.forEach((m,i)=>{for(let j=0;j<m;j++)times.push(Math.min(k.close-.5,rush?from(i)+(to(i)-from(i))*(j+.5)/m:k.open+slot*(i+(j+.5)/m)));upto.push(upto[i]+m)})
  const part=shares||sizes.map(()=>1),here0=told==='before'?part.reduce((a,s,i)=>a+(sizes[i]?s:0),0)/part.reduce((a,b)=>a+b,0):1
  const p=rule==='all'?{first:k.meals,cold:0}:rule==='hand'?{first:k.meals-o.hold*k.tray,cold:o.hold}:LineLive.plan(k,counts,here0)
  const by=rng(seed+5),tapped=m=>{let c=0;for(let j=0;j<m;j++)if(by()>=miss)c++;return c},noted=miss?sizes.map(tapped):sizes
  const before=learned?counts.reduce((a,b)=>a+b,0):0,lost=learned?before/tapped(before)-1:o.lost||0
  const alone=dead==null?null:LineLive.alone(k,p.cold,counts)
  const s={k,n,sizes,times,slot,first:p.first,held:p.cold,now:k.open-1,stock:p.first,cooked:p.first,cold:p.cold,ovens:[],came:0,queue:[],done:0,calls:[],rings:0,waits:0,waitMin:0,view:null,say:null,why:null,asked:0,began:0,over:false,cook:k.cook,up:null}
  // What the cook has tapped so far. An absent class is marked before lunch, when its turn passes ('seen') or never.
  const taps=()=>{const been=i=>i<s.done&&to(i)+tap<=s.now;return part.map((size,i)=>!sizes[i]&&(told==='before'||told==='seen'&&been(i))?{size,state:'away',n:0}:been(i)?{size,state:'done',n:count==='all'?noted[i]:null}:{size,state:'todo',n:0})}
  // Staff tap a tray when it comes out, so the app plans the rest of lunch on the slowest tray it has timed.
  const look=()=>LineLive.now({...k,cook:s.cook,lost},counts,taps(),{now:s.now,cooked:s.cooked,cold:s.cold,ready:s.ovens.filter(x=>!x.out).map(x=>Math.max(s.now+1,x.from+s.cook))},s.up)
  const inOven=()=>{let c=0;for(const x of s.ovens)if(x.end>s.now)c++;return c}
  const canStart=()=>!s.over&&s.cold>0&&inOven()<k.oven
  function start(){if(!canStart())return false;s.cold--;s.cooked+=k.tray;s.calls.push(s.now);let end=s.now+k.cook+slow;if(stop){const a=k.open+stop[0],b=a+stop[1];if(s.now<b&&end>a)end+=b-Math.max(a,s.now)}s.ovens.push({from:s.now,end:end<=k.close?end:Infinity});return true}
  function live(){
   if(!counts.length)return
   for(;;){
    const l=look(),c=l.call;s.view=l.view;s.say=c
    if(!c.n){s.up=null;return}
    if(!s.up){s.up={n:c.n,t:s.now};s.asked=c.n;s.rings++}
    if(s.now<s.up.t+answer)return
    s.why=c;s.up=null;for(let i=0;i<c.n&&start();i++)s.began++
   }
  }
  function decide(){
   if(rule==='low')return s.now>k.open+4&&s.now+k.cook<=k.close-1&&s.stock+inOven()*k.tray-s.queue.length<=s.came/Math.max(1,s.now-k.open)*(k.cook+1)
   if(rule==='recount'){
    let been=0,seen=0,due=0,all=0;for(const c of taps()){all+=c.size;if(c.state==='away')continue;due+=c.size;if(c.state==='done'&&c.n!=null){been+=c.size;seen+=c.n}}
    return counts.length>0&&s.done>0&&s.now+k.cook<=k.close-1&&(been?seen/been*due:LineLive.middle(counts)*due/all)+k.tray>s.cooked
   }
   return rule==='best'&&s.now+k.cook<=k.close-1&&n>s.cooked
  }
  function step(){
   if(s.over)return s
   s.now++
   for(const x of s.ovens)if(!x.out&&x.end<=s.now){x.out=true;s.cook=Math.max(s.cook,x.end-x.from);s.stock+=k.tray;while(s.queue.length&&s.stock){s.waits++;s.waitMin+=s.now-s.queue.shift();s.stock--}}
   while(s.came<times.length&&times[s.came]<=s.now){if(s.stock&&!s.queue.length)s.stock--;else s.queue.push(times[s.came]);s.came++}
   while(s.done<G&&to(s.done)<=s.now)s.done++
   s.began=s.asked=0;if(rule==='live'&&dead!=null&&s.now>=k.open+dead){while(s.now>=alone&&s.now+k.cook<=k.close-1&&start())s.began++}else if(rule==='live')live();else if(rule!=='all'&&rule!=='hand')while(decide()&&start())s.began++
   if(s.now>=k.close)s.over=true
   return s
  }
  s.step=step;s.start=start;s.canStart=canStart;s.see=()=>s.view=counts.length?look().view:null
  s.run=()=>{while(!s.over)step();return s.result()}
  s.result=()=>({first:p.first,heated:s.cooked,left:s.cooked-(s.came-s.queue.length),short:s.queue.length,cold:s.cold,calls:s.calls.length,rings:s.rings,waits:s.waits,waitMin:s.waitMin})
  return s
 }
 return {rng,gauss,hash,split,school,classes,lunch}
})()
if(typeof module!=='undefined')module.exports=Line
