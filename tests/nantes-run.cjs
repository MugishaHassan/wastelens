'use strict'
// Replays the real lunches with the shipped rule, on every processor core. Lunches after the schools closed for Covid in March 2020 are replayed too, but not counted in the test.
//   node tests/nantes-run.cjs [new|seen|all] [tray,minutes,oven,serving,spare] [options as JSON]   prints totals by school year
//   node tests/nantes-run.cjs check    runs the main test again and compares it with data/results.js
//   node tests/nantes-run.cjs same     plays every lunch through the code of My kitchen and compares each call with the replay
//   node tests/nantes-run.cjs year "LE BAUT|M/E" 2013 2013-09-09   makes data/replay.js: one school year, and the lunch that opens first
//   node tests/nantes-run.cjs write [name...]   works out data/results.js again (all cases take a few minutes)
const {fork}=require('child_process'),path=require('path'),os=require('os'),fs=require('fs')
const Live=require('../live.js'),Trial=require('../trial.js'),data=require('../data/nantes.js')
const sum=(a,b)=>{for(const k in b)if(b[k]&&typeof b[k]==='object')sum(a[k]??={},b[k]);else if(typeof b[k]==='number')a[k]=(a[k]||0)+b[k];else if(b[k])a[k]??=b[k];return a}
const args=process.argv.slice(2),MAIN='10,15,6,75',FILE=path.join(__dirname,'../data/results.js')
const CASES=[['main',MAIN,{covid:1}],['oven3','10,15,3,75',{}],['slow30','10,30,6,75',{}],['slow45','10,45,6,75',{}],['slow60','10,60,6,75',{}],['big20','20,30,6,90',{}],['busiest',MAIN,{order:'busiest'}],
 ['taps',MAIN,{count:'none'}],['answer5',MAIN,{answer:5}],['unknown',MAIN,{unknown:1}],['unmarked',MAIN,{told:'never'}],['present',MAIN,{present:1}],['uneven',MAIN,{noise:.24}],['unevenknown',MAIN,{noise:.24,vary:.24}],['uneven18',MAIN,{noise:.18}],['uneven18known',MAIN,{noise:.18,vary:.18}],['taplate',MAIN,{tap:5}],['miss',MAIN,{miss:.05,lost:.03}],['missknown',MAIN,{miss:.05,learned:1}],['misshand',MAIN,{miss:.05,add:.05,learned:1}],['first',MAIN,{lost:.03,vary:.3}],['last',MAIN,{last:2}],['late5',MAIN,{slow:5}],['stop',MAIN,{stop:[40,10]}],['stop20',MAIN,{stop:[40,20]}],
 ['dead0',MAIN,{dead:0}],['bad',MAIN,{answer:4,tap:3,miss:.03,slow:3,noise:.15,lost:.03}],['badknown','10,18,6,75',{answer:4,tap:3,miss:.03,noise:.15,learned:1}],
 // The school counts its children in the morning. The number is usually 5% or 10% off.
 ['told',MAIN,{tells:.05}],['told10',MAIN,{tells:.1}],['toldpresent',MAIN,{tells:.05,present:1}],
 // The habit of two cold trays every day: the cook acts one tray earlier, or the classes come more evenly.
 ['early',MAIN,{reserve:3}],['even',MAIN,{rush:0}]]
const WAYS={told:['live','every','count','counted'],early:['back'],even:['back']};WAYS.told10=WAYS.toldpresent=WAYS.told
// RULES=card node tests/nantes-run.cjs write   measures only these ways of cooking again and leaves the other results alone.
const ONLY=process.env.RULES?.split(',')
function renew(old,r,rules){for(const k in old)if(old[k].all){for(const w of rules)old[k][w]=r[k][w]}else renew(old[k],r[k],rules)}
if(process.send&&args[3]){
 const [half,kit,opt,part]=args,[tray,cook,oven,minutes,spare]=kit.split(',').map(Number),[i,of]=part.split('/').map(Number),o=JSON.parse(opt),out={}
 if(o.same){let calls=0,differ=0,first=null;Trial.lunches(data).filter(x=>x.half===half&&!x.strike).forEach((x,j)=>{if(j%of!==i||j%(o.stride||1))return;const [a,b]=same(x,{tray,cook,oven,minutes,spare},o);calls+=a.length;if(a.join()!==b.join()){differ++;first??=x.name+' '+x.date+' replay '+a+' kitchen '+b}});process.send({all:{calls,differ,first}});return}
 Trial.lunches(data).filter(x=>(half==='all'||x.half===half)&&(o.covid||!x.covid)).filter((x,j)=>j%(o.stride||1)===0).forEach((x,j)=>{if(j%of===i)Trial.add(out[(x.strike?'strike ':x.covid?'covid ':'')+x.year]??=Trial.blank(),x,{tray,cook,oven,minutes,spare},o,o.rules)})
 process.send(out)
}else main()
// The same lunch twice: the replay, and the code behind My kitchen with someone tapping. Returns both lists of minutes when a tray went in.
function same(x,kitchen,o){
 const Kitchen=require('../kitchen-core.js'),line=Trial.sizes(x,o),r=Trial.start(x,o.daily?'every':'live',kitchen,o,line),k=Trial.hours(x,kitchen),day={date:x.date,meals:x.meals,expect:r.k.told,open:k.open,cold:r.held,checked:k.open,events:[]}
 const set={...k,daily:!!o.daily,swing:Live.RULE.vary,groups:line.shares.map((size,i)=>({name:'Class '+(i+1),size}))}
 // My kitchen gets the lunches as they were, strikes included, and has to leave those out itself.
 const log=x.all.slice(0,x.upto).map(r=>({date:Trial.iso(r.d),n:r.n,meals:r.meals,tapped:r.n,missed:0}));const into=[],answer=o.answer??Trial.USUAL.answer
 line.sizes.forEach((n,i)=>{if(!n)day.events.push({t:k.open-1,k:'away',i})})
 while(!r.over){
  const was=r.done;r.step();const now=r.now
  into.forEach((t,i)=>{if(now===t+k.cook+(o.slow||0)&&now<=k.close)day.events.push({t:now,k:'out',i})})
  for(let i=was;i<r.done;i++)if(line.sizes[i])day.events.push({t:now,k:'ate',i,n:o.count==='none'?null:line.sizes[i]})
  for(;;){const c=Kitchen.due(set,log,day,now);day.checked=now;if(c)day.events.push(c);const m=Kitchen.model(set,log,day,now);if(!m.up||!m.call.n||now<m.up.t+answer)break;day.events.push({t:now,k:'in',n:m.call.n});for(let i=0;i<m.call.n;i++)into.push(now)}
 }
 return [r.calls,into]
}
function replay(half,kit,opt){
 const of=Math.max(1,Math.min(8,os.cpus().length-1)),total={}
 return Promise.all(Array.from({length:of},(_,i)=>new Promise((ok,no)=>fork(__filename,[half,kit,JSON.stringify(opt),i+'/'+of]).on('message',m=>sum(total,m)).on('exit',c=>c?no(Error('a part stopped')):ok())))).then(()=>{
  const years={},every={},covid={},strikes={};for(const y of Object.keys(total).sort()){if(y.startsWith('strike'))sum(strikes,total[y]);else if(y.startsWith('covid')){sum(covid,total[y]);if(y!=='covid 2019')years[y.slice(6)]=total[y]}else{years[y]=total[y];sum(every,total[y])}}
  // The parts finish in any order, so the last digits of added minutes differ. Whole minutes do not.
  for(const t of [...Object.values(years),every,covid,strikes])if(t.live)t.live.waitMin=Math.round(t.live.waitMin)
  return {years,every,covid,strikes}
 })
}
async function main(){
 if(args[0]==='same'){
  const t=(await replay('new',MAIN,{same:1,...JSON.parse(args[1]||'{}')})).years.all;console.log(t.differ?'DIFFERENT on '+t.differ+' lunches, first: '+t.first:'same ok: My kitchen put in the same '+t.calls.toLocaleString('en')+' trays at the same minutes as the replay')
  return process.exitCode=t.differ?1:0
 }
 if(args[0]==='year'){
  const lunches=Trial.lunches(data).filter(x=>x.name===args[1]&&x.year===+args[2]&&!x.strike).map(({name,date,meals,n,past,usual,lately})=>({name,date,meals,n,usual,lately,past:past.map(({n,meals})=>({n,meals}))})).map(x=>({...x,is:Trial.brief(x)}))
  return fs.writeFileSync(path.join(__dirname,'../data/replay.js'),'// One school year at one canteen, taken out of nantes.js so that the first page opens fast. is: how the lunch ended, worked out by Trial.brief.\nconst REPLAY='+JSON.stringify({name:args[1],first:args[3],others:Trial.others(lunches.find(x=>x.date===args[3]),1000),lunches})+'\nif(typeof module!=="undefined")module.exports=REPLAY\n')
 }
 if(args[0]==='check'){
  const was=require(FILE).main,now=await replay('new',MAIN,{covid:1});require('assert').deepEqual(now.every,was.every);require('assert').deepEqual(now.years,was.years)
  return console.log('nantes ok:',now.every.lunches.toLocaleString('en'),'lunches,',(100*(1-now.every.live.left/now.every.all.left)).toFixed(1)+'% fewer meals left over,',now.every.live.short-now.every.all.short,'more people short of',now.every.eaten.toLocaleString('en'))
 }
 if(args[0]==='write'){
  const out=args.length>1&&fs.existsSync(FILE)?require(FILE):{};for(const [name,kit,o] of CASES)if(args.length<2||args.includes(name)){const r=await replay('new',kit,ONLY?{...o,rules:ONLY}:name==='main'?o:{...o,rules:WAYS[name]||['low','live','recount','few','card','every','careful',...name==='present'?['back','once']:[]]});if(ONLY)renew(out[name],r,ONLY);else out[name]=name==='main'?r:{every:r.every};
   console.log(name)}
  return fs.writeFileSync(FILE,'// Written by: node tests/nantes-run.cjs write\nconst RESULTS='+JSON.stringify(out)+'\nif(typeof module!=="undefined")module.exports=RESULTS\n')
 }
 const [half='new',kit=MAIN,opt='{}']=args,r=await replay(half,kit,JSON.parse(opt)),f=x=>Math.round(x).toLocaleString('en')
 const row=(name,t)=>console.log(name.padEnd(8),f(t.lunches).padStart(8),'lunches',f(t.meals).padStart(11),'meals | left: all',f(t.all.left).padStart(9),'live',f(t.live.left).padStart(8),(-100*(1-t.live.left/t.all.left)).toFixed(1)+'%','low',f(t.low.left),'recount',f(t.recount.left),'best',f(t.best.left),'| extra short: live',f(t.live.short-t.all.short),(100*(t.live.short-t.all.short)/t.eaten).toFixed(3)+'%','low',f(t.low.short-t.all.short),'recount',f(t.recount.short-t.all.short),'card',f(t.card.left),(-100*(1-t.card.left/t.all.left)).toFixed(1)+'%',f(t.card.short-t.all.short),'| held',(t.live.held/t.lunches).toFixed(1),'heated',(t.live.calls/t.lunches).toFixed(1),'| waited',(100*t.live.waits/t.eaten).toFixed(2)+'%',(t.live.waitMin/(t.live.waits||1)).toFixed(1)+' min | calls',(t.live.rings/t.lunches).toFixed(2),'kept',(100*t.live.kept/t.lunches).toFixed(0)+'%')
 for(const y in r.years)row(y+'-'+(+y+1)%100,r.years[y]);row(half.toUpperCase(),r.every);if(r.strikes.lunches)row('strikes',r.strikes)
}
