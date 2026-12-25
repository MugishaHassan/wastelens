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
 // o.rule: 'live', 'all' (cook everything first), 'low' (cook more when it looks low), 'best' (knows the total), 'hand' (a person decides, o.hold trays held back)
 function lunch(k,counts,sizes,o={}){
  const {rule='live',slow=0,shares=null,told='before',rush=0,seed=1}=o,G=sizes.length,slot=(k.close-k.open-4)/G,n=sizes.reduce((a,b)=>a+b,0),times=[],upto=[0]
  // Classes come evenly, or with rush: some take far longer than others to come through.
  const ends=[];if(rush){const r=rng(seed),w=sizes.map(()=>Math.exp(rush*gauss(r))),all=w.reduce((a,b)=>a+b,0);let at=0;for(const x of w)ends.push(k.open+(k.close-k.open-4)*(at+=x)/all)}
  const from=i=>rush?i?ends[i-1]:k.open:k.open+i*slot,to=i=>rush?ends[i]:k.open+(i+1)*slot
  sizes.forEach((m,i)=>{for(let j=0;j<m;j++)times.push(Math.min(k.close-.5,rush?from(i)+(to(i)-from(i))*(j+.5)/m:k.open+slot*(i+(j+.5)/m)));upto.push(upto[i]+m)})
  const part=shares||sizes.map(()=>1),here0=told==='before'?part.reduce((a,s,i)=>a+(sizes[i]?s:0),0)/part.reduce((a,b)=>a+b,0):1
  const p=rule==='all'?{first:k.meals,cold:0}:rule==='hand'?{first:k.meals-o.hold*k.tray,cold:o.hold}:LineLive.plan(k,counts,here0)
  const s={k,n,sizes,times,slot,first:p.first,held:p.cold,now:k.open-1,stock:p.first,cooked:p.first,cold:p.cold,ovens:[],came:0,queue:[],done:0,calls:[],waits:0,waitMin:0,view:null,say:null,why:null,began:0,over:false,cook:k.cook}
  let known=-1,share=0,was=-1,base=null
  function see(){
   if(known===s.done)return
   known=s.done;let here=0,through=0,all=0,g=0
   for(let i=0;i<G;i++){all+=part[i];if(!sizes[i]&&(told==='before'||told==='seen'&&i<s.done))continue;here+=part[i];g++;if(i<s.done)through+=part[i]}
   if(here!==was){was=here;base=LineLive.prior(counts,here/all)}
   share=here?Math.min(1,through/here):1;s.view=LineLive.look(base,{seen:upto[s.done],share,groups:Math.max(1,g)})
  }
  const inOven=()=>{let c=0;for(const x of s.ovens)if(x.end>s.now)c++;return c}
  const canStart=()=>!s.over&&s.cold>0&&inOven()<k.oven
  function start(){if(!canStart())return false;s.cold--;s.cooked+=k.tray;s.calls.push(s.now);const end=s.now+k.cook+slow;s.ovens.push({from:s.now,end:end<=k.close?end:Infinity});return true}
  // Staff tap a tray when it comes out, so the app plans the rest of lunch on the slowest tray it has timed.
  function decide(){
   if(rule==='live'){see();s.say=LineLive.call(s.cook===k.cook?k:{...k,cook:s.cook},s.view,{now:s.now,seen:upto[s.done],share,cooked:s.cooked,cold:s.cold,ready:s.ovens.filter(x=>!x.out).map(x=>Math.max(s.now+1,x.from+s.cook))});return s.say.say==='start'}
   if(rule==='low')return s.now>k.open+4&&s.now+k.cook<=k.close-1&&s.stock+inOven()*k.tray-s.queue.length<=s.came/Math.max(1,s.now-k.open)*(k.cook+1)
   return rule==='best'&&s.now+k.cook<=k.close-1&&n>s.cooked
  }
  function step(){
   if(s.over)return s
   s.now++
   for(const x of s.ovens)if(!x.out&&x.end<=s.now){x.out=true;s.cook=Math.max(s.cook,x.end-x.from);s.stock+=k.tray;while(s.queue.length&&s.stock){s.waits++;s.waitMin+=s.now-s.queue.shift();s.stock--}}
   while(s.came<times.length&&times[s.came]<=s.now){if(s.stock&&!s.queue.length)s.stock--;else s.queue.push(times[s.came]);s.came++}
   while(s.done<G&&to(s.done)<=s.now)s.done++
   s.began=0;if(rule!=='all'&&rule!=='hand')while(decide()){if(!s.began)s.why=s.say;if(!start())break;s.began++}
   if(s.now>=k.close)s.over=true
   return s
  }
  s.step=step;s.start=start;s.canStart=canStart;s.see=()=>{see();return s.view};s.share=()=>share
  s.run=()=>{while(!s.over)step();return s.result()}
  s.result=()=>({first:p.first,heated:s.cooked,left:s.cooked-(s.came-s.queue.length),short:s.queue.length,cold:s.cold,calls:s.calls.length,waits:s.waits,waitMin:s.waitMin})
  return s
 }
 return {rng,gauss,hash,split,school,classes,lunch}
})()
if(typeof module!=='undefined')module.exports=Line
