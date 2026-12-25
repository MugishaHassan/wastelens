'use strict'
// The cook's decision for one lunch. Uses the same optimizer and capacity rule as the school replay.
const TodayMeals=typeof module!=='undefined'?require('./engine.js'):Meals
const Today=(()=>{
 const NEEDED=5
 const mins=text=>{
  const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(text||'')
  if(!m)throw Error('Enter a time such as 13:00.')
  return m[1]*60+ +m[2]
 }
 const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
 function whole(v,lo,hi,name){
  if(!/^\d+$/.test(String(v))||+v<lo||+v>hi)throw Error(name+' must be a whole number from '+lo+' to '+hi+'.')
  return +v
 }
 function settings(s){
  const batch=whole(s.batch,1,100,'Portions per batch')
  const cap=whole(s.cap,batch,10000,'Portions you usually prepare')
  const close=mins(s.close)
  if(close<240)throw Error('Enter a serving end time after 04:00.')
  return {batch,cap,pace:whole(s.pace,1,60,'Minutes per batch'),notice:whole(s.notice,0,120,'Minutes of warning'),close}
 }
 function plan(log,date,raw,most=3){
  const s=settings(raw)
  TodayMeals.validate(date,0)
  const limit=Math.floor(s.cap/s.batch)*s.batch
  const prior=log.filter(r=>r.date<date).sort((a,b)=>a.date.localeCompare(b.date))
  const base={date,limit,...s,prior:prior.length}
  // Too little history. Never cut a kitchen's usual amount on a guess.
  if(prior.length<NEEDED)return {...base,learning:NEEDED-prior.length,start:limit,reserve:0,used:[],forecast:null,calls:[]}
  const same=prior.filter(r=>TodayMeals.day(r.date)===TodayMeals.day(date))
  const used=(same.length>=3?same:prior).slice(-8)
  const forecast=TodayMeals.choose(used.map(r=>r.n),s.batch,3).q
  const held=Math.min(most,Math.floor(s.notice/s.pace),limit/s.batch)
  const start=Math.min(limit,Math.max(limit-held*s.batch,forecast))
  const reserve=(limit-start)/s.batch
  const calls=Array.from({length:reserve},(_,i)=>({batches:reserve-i,by:s.close-(reserve-i)*s.pace}))
  // Holding back cannot fix a usual amount that is far above every recent lunch. Say so, and let the cook decide.
  const most8=Math.max(forecast,...used.map(r=>r.n)),lower=(Math.ceil(most8/s.batch)+held)*s.batch
  const suggest=limit-lower>=Math.max(2*s.batch,limit*.1)?lower:null
  return {...base,suggest,highest:Math.max(...used.map(r=>r.n)),learning:0,start,reserve,used,forecast,calls,sameDay:same.length>=3}
 }
 function refill(p,{left,waiting,now,ready=[]}){
  // ready: finish times of held batches already started. Unfinished ones will feed people; finished ones are in portions left.
  left=whole(left,0,10000,'Portions left');waiting=whole(waiting,0,10000,'People still to serve')
  const at=mins(now),cooking=ready.filter(t=>t>at).length
  const need=Math.max(0,waiting-left-cooking*p.batch),free=Math.max(0,p.reserve-ready.length),from=Math.max(at,...ready)
  const wanted=Math.ceil(need/p.batch),time=Math.max(0,Math.floor((p.close-from)/p.pace))
  const start=Math.min(wanted,time,free)
  const short=Math.max(0,need-start*p.batch)
  return {need,wanted,time,start,short,cooking,free,spare:Math.max(0,start*p.batch-need),
   ready:Array.from({length:start},(_,i)=>from+(i+1)*p.pace),reason:!short?null:time<free?'time':'reserve'}
 }
 function message(p,name){
  const lines=['Lunch '+name,'Cook '+p.start+' portions first.']
  if(p.reserve){
   lines.push('Keep '+p.reserve*p.batch+' back ('+p.reserve+' x '+p.batch+').','Serving ends '+clock(p.close)+'.')
   for(const c of p.calls)lines.push('Last call for '+c.batches+' more: '+clock(c.by))
  }
  if(p.suggest)lines.push('Check first: the usual '+p.limit+' looks high. The most at recent lunches was '+p.highest+'.')
  return lines.join('\n')
 }
 return {NEEDED,mins,clock,plan,refill,message,settings}
})()
if(typeof module!=='undefined')module.exports=Today
