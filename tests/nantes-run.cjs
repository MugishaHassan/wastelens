'use strict'
// Replays the real lunches with the shipped rule, on every processor core.
//   node tests/nantes-run.cjs [new|seen|all] [tray,minutes,oven,serving] [options as JSON]   prints totals by school year
//   node tests/nantes-run.cjs check    runs the main test again and compares it with data/results.js
//   node tests/nantes-run.cjs write [name...]   works out data/results.js again (all cases take about 90 seconds)
const {fork}=require('child_process'),path=require('path'),os=require('os'),fs=require('fs')
const Trial=require('../trial.js'),data=require('../data/nantes.js')
const sum=(a,b)=>{for(const k in b)if(typeof b[k]==='object')sum(a[k]??={},b[k]);else a[k]=(a[k]||0)+b[k];return a}
const args=process.argv.slice(2),MAIN='10,15,3,75',FILE=path.join(__dirname,'../data/results.js')
const CASES=[['main',MAIN,{}],['rush',MAIN,{rush:.5}],['oven10','10,15,10,75',{}],['oven10rush','10,15,10,75',{rush:.5}],['slow30','10,30,6,120',{}],['slow45','10,45,10,120',{}],['big20','20,30,3,90',{}],
 ['unknown',MAIN,{unknown:1}],['unmarked',MAIN,{told:'never'}],['uneven',MAIN,{noise:.24}],['late3',MAIN,{slow:3}],['late6',MAIN,{slow:6}]]
if(process.send&&args[3]){
 const [half,kit,opt,part]=args,[tray,cook,oven,minutes]=kit.split(',').map(Number),[i,of]=part.split('/').map(Number),o=JSON.parse(opt),out={}
 Trial.lunches(data).filter(x=>half==='all'||x.half===half).filter((x,j)=>j%(o.stride||1)===0).forEach((x,j)=>{if(j%of===i)Trial.add(out[(x.strike?'strike ':'')+x.year]??=Trial.blank(),x,{tray,cook,oven,minutes},o)})
 process.send(out)
}else main()
function replay(half,kit,opt){
 const of=Math.max(1,Math.min(8,os.cpus().length-1)),total={}
 return Promise.all(Array.from({length:of},(_,i)=>new Promise((ok,no)=>fork(__filename,[half,kit,JSON.stringify(opt),i+'/'+of]).on('message',m=>sum(total,m)).on('exit',c=>c?no(Error('a part stopped')):ok())))).then(()=>{
  const years={},every={},strikes={};for(const y of Object.keys(total).sort()){if(y.startsWith('strike'))sum(strikes,total[y]);else{years[y]=total[y];sum(every,total[y])}}
  // The parts finish in any order, so the last digits of added minutes differ. Whole minutes do not.
  for(const t of [...Object.values(years),every,strikes])if(t.live)t.live.waitMin=Math.round(t.live.waitMin)
  return {years,every,strikes}
 })
}
async function main(){
 if(args[0]==='check'){
  const was=require(FILE).main,now=await replay('new',MAIN,{});require('assert').deepEqual(now.every,was.every);require('assert').deepEqual(now.years,was.years)
  return console.log('nantes ok:',now.every.lunches.toLocaleString('en'),'lunches,',(100*(1-now.every.live.left/now.every.all.left)).toFixed(1)+'% fewer meals left over,',now.every.live.short-now.every.all.short,'more people short of',now.every.eaten.toLocaleString('en'))
 }
 if(args[0]==='write'){
  const out=fs.existsSync(FILE)?require(FILE):{};for(const [name,kit,o] of CASES)if(args.length<2||args.includes(name)){const r=await replay('new',kit,o);out[name]=name==='main'?r:{every:r.every};console.log(name)}
  return fs.writeFileSync(FILE,'// Written by: node tests/nantes-run.cjs write\nconst RESULTS='+JSON.stringify(out)+'\nif(typeof module!=="undefined")module.exports=RESULTS\n')
 }
 const [half='new',kit=MAIN,opt='{}']=args,r=await replay(half,kit,JSON.parse(opt)),f=x=>Math.round(x).toLocaleString('en')
 const row=(name,t)=>console.log(name.padEnd(8),f(t.lunches).padStart(8),'lunches',f(t.meals).padStart(11),'meals | left: all',f(t.all.left).padStart(9),'live',f(t.live.left).padStart(8),(-100*(1-t.live.left/t.all.left)).toFixed(1)+'%','low',f(t.low.left),'best',f(t.best.left),'| extra short: live',f(t.live.short-t.all.short),(100*(t.live.short-t.all.short)/t.eaten).toFixed(3)+'%','low',f(t.low.short-t.all.short),(100*(t.low.short-t.all.short)/t.eaten).toFixed(2)+'%','| held',(t.live.held/t.lunches).toFixed(1),'heated',(t.live.calls/t.lunches).toFixed(1),'| waited',(100*t.live.waits/t.eaten).toFixed(2)+'%',(t.live.waitMin/(t.live.waits||1)).toFixed(1)+' min')
 for(const y in r.years)row(y+'-'+(+y+1)%100,r.years[y]);row(half.toUpperCase(),r.every);if(r.strikes.lunches)row('strikes',r.strikes)
}
