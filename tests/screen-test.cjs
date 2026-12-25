'use strict'
// The pages in a real browser: replay, challenge, a cook's whole lunch, the proof rerun, offline use, phones, accessibility.
// Needs Chrome and: npm install playwright-core axe-core     Then: node tests/screen-test.cjs [part]
const assert=require('assert'),http=require('http'),fs=require('fs'),path=require('path'),root=path.join(__dirname,'..')
const {chromium}=require('playwright-core'),axe=fs.readFileSync(require.resolve('axe-core'),'utf8')
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}
// Chrome without a screen has no speaker, so the test counts the beeps instead.
const SPEAKER=()=>{window.beeps=0;const node=()=>({connect:x=>x,frequency:{},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},start(){window.beeps++},stop(){}});window.AudioContext=class{currentTime=0;destination={};resume(){}createOscillator(){return node()}createGain(){return node()}}}
const only=process.argv[2],problems=[]
const server=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':TYPES[path.extname(f).slice(1)]||'text/plain'});r.end(b)})})
const text=(p,s)=>p.locator(s).first().innerText(),wait=(p,s,t,ms=8000)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,t],{timeout:ms})
// axe never finishes while the pretend clock is paused, so let it run for a moment.
async function check(p,name){
 await p.clock.resume().catch(()=>{});await p.evaluate(axe);const bad=await p.evaluate(()=>axe.run(document,{resultTypes:['violations'],rules:{'color-contrast':{enabled:true}}}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))))
 assert(!bad.length,name+' accessibility: '+bad.join(' ; '));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' scrolls sideways')
}
const parts={
 async replay(b,base){
  const p=await b.page(1280,800);await p.goto(base);assert.equal(await text(p,'#say'),'Heat 29 trays. Keep 9 cold.');await check(p,'start')
  await p.clock.install();await p.click('#acts button');await p.clock.runFor(60000);assert.equal(await text(p,'#say'),'2 trays stayed cold');assert.match(await text(p,'#why'),/347 people came. Nobody went without. 12 hot meals were left over, not 32/)
  const rows=await p.$$eval('.way',w=>w.map(r=>[r.querySelector('.tag').textContent,...[...r.querySelectorAll('p b')].map(x=>x.textContent)]));assert.deepEqual(rows,[['Cook everything first','32','0'],['Cook more when it looks low','0','28'],['WasteLens','12','0']]);await check(p,'end')
  assert.match(await text(p,'#sum'),/left 759 meals over 18 lunches. WasteLens left 389 and nobody went without.*left 123, but ran out on 10 of the 18 days and 234 children/)
  await p.fill('#slide','18');assert.match(await text(p,'#say'),/^Heat 3 trays now$/);assert.equal(await text(p,'#now'),'12:17');assert.equal(await p.getAttribute('#call','class'),'call hot');await check(p,'call')
  for(let i=0;i<=76;i++)await p.evaluate(i=>WasteLens.go(i),i)
  await p.click('#days button:nth-of-type(6)');await wait(p,'#where','22 November');await p.click('#other summary');await p.waitForFunction(()=>document.querySelectorAll('#pick-school option').length>40);await p.selectOption('#pick-school',{index:3});await p.selectOption('#pick-day',{index:5});assert.doesNotMatch(await text(p,'#where'),/Agenets/)
 },
 async challenge(b,base){
  const p=await b.page(1280,800);await p.goto(base+'#play');await p.clock.install();assert.equal(await text(p,'#say'),'You run the kitchen');await check(p,'challenge')
  await p.fill('#hold',String(+(await p.getAttribute('#hold','max'))-9));await p.click('[data-do=begin]');for(let i=0;i<4;i++){await p.clock.runFor(4000);if(await p.isEnabled('#heat'))await p.click('#heat')}
  await p.clock.runFor(60000);assert.match(await text(p,'#say'),/WasteLens/);assert.match(await text(p,'#why'),/people came\. You had .* went without\. WasteLens: \d+ and \d+\. Cooking everything/);await check(p,'challenge end')
  await p.click('[data-do=watch]');await p.clock.runFor(1000);assert.equal(await p.$$eval('.way',w=>w.length),3)
 },
 async cook(b,base){
  // Friday 8 January 2027, a cook sets up at 11:40 and serves lunch from 12:00.
  const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,11,40)});await p.goto(base+'kitchen.html');await check(p,'set up')
  await p.fill('[name=tray]','0');await p.click('form .solid');assert.match(await text(p,'#oops'),/whole number from 1 to 500/);await p.fill('[name=tray]','10')
  await p.fill('[name=close]','12:05');await p.click('form .solid');assert.match(await text(p,'#oops'),/at least 15 minutes/);await p.fill('[name=close]','13:15')
  await p.fill('[name=groups]','no number');await p.click('form .solid');assert.match(await text(p,'#oops'),/a comma and the usual number/);await p.fill('[name=groups]',Array.from({length:10},(_,i)=>`P${i+1} <b>, 22`).join('\n'))
  await p.fill('[name=past]','212, 205');await p.click('form .solid');assert.match(await text(p,'#oops'),/at least 5/);await p.fill('[name=past]','212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid')
  assert.equal(await p.$$eval('.taps b b',x=>x.length),0,'names are shown as text');await p.fill('#meals','240');await p.press('#meals','Tab');assert.equal(await text(p,'#say'),'Heat 19 trays. Keep 5 cold.');assert.match(await text(p,'#why'),/last 8 Fridays fed 198 to 221/);await check(p,'before lunch')
  await p.click('[data-do=time]');await p.clock.runFor(17*60000+5000);await p.click('[data-do=timed]');assert.match(await text(p,'#scene'),/A tray takes 18 minutes/)
  await p.clock.pauseAt(new Date(2027,0,8,11,59,50));await p.click('[data-do=open]');await p.clock.runFor(15000)
  let calls=0,i=0;const came=[21,20,23,19,22,21,20,22,21,20]
  for(let m=0;m<80;m++){
   await p.clock.runFor(60000);if(i<10&&m>=(i+1)*7){await p.click(`[data-group="${i}"]`);for(let d=22;d>came[i];d--)await p.click('[data-do=less]');if(came[i]>22)await p.click('[data-do=more]');i++}
   if(m===20){await p.reload();await p.clock.runFor(1000);assert.match(await text(p,'.taps'),/21 ate/,'a reload keeps the lunch')}
   if(m===24)await check(p,'during lunch')
   if(await p.isVisible('[data-do=in]')){if(!calls){assert.equal(await p.getAttribute('#call','class'),'call hot');assert(await p.evaluate(()=>beeps)>=3,'the alarm sounds');await check(p,'call')}calls++;await p.click('[data-do=in]')}
   const out=p.locator('#ovens button').first();if(await out.count()&&m%6===5)await out.click()
  }
  assert(calls>0,'the cook was called');assert.match(await text(p,'#say'),/stayed cold|Every tray/);assert.match(await text(p,'#why'),/209 people ate/);await check(p,'after lunch');await p.fill('#dry','2');await p.press('#dry','Tab');await p.click('[data-do=save]')
  assert.match(await text(p,'#records'),/Fri 8 Jan/);assert.match(await text(p,'#records'),/211/);const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-do=csv]')]);assert.match(fs.readFileSync(await d.path(),'utf8'),/2027-01-08,240,211,/)
  await p.click('[data-do=erase]');await p.click('[data-do=erase]');assert.equal(await p.evaluate(()=>localStorage.length),0)
 },
 async practice(b,base){
  const p=await b.page(1280,800);await p.clock.install({time:new Date(2027,0,8,20,15)});await p.goto(base+'kitchen.html');await p.click('[data-do=practise]');await check(p,'practice');await p.click('[data-do=open]');let called=0
  for(let s=0;s<76;s++){await p.clock.runFor(1000);const j=p.locator('.just button').first();if(await j.count())await j.click();if(await p.isVisible('[data-do=in]')){called++;await p.click('[data-do=in]')}if(s===30){await p.click('[data-do=undo]');await check(p,'practice during lunch')}}
  assert(called>0);assert.match(await text(p,'#why'),/208 people ate/);assert.equal(await p.evaluate(()=>localStorage.length),0,'practice saves nothing');await p.click('[data-do=leave]');assert.equal(await text(p,'#say'),'Try it before you set it up')
 },
 async proof(b,base){
  const p=await b.page(1280,800);await p.goto(base+'proof.html');await check(p,'proof');await p.click('#run');await wait(p,'#found','matches the published result exactly',50000);assert.equal(await text(p,'#count'),'53,266 lunches')
  await p.fill('[name=cook]','0');await p.click('#run');assert.match(await text(p,'#found'),/Minutes to heat must be a whole number from 1 to 120/)
 },
 async offline(b,base){
  const p=await b.page(1280,800);await p.goto(base+'kitchen.html');await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(async()=>(await (await caches.open('wastelens-3')).keys()).length>=19);await p.context().setOffline(true)
  for(const f of ['','kitchen.html','proof.html']){await p.goto(base+f);assert((await text(p,'h1')).length>10,f+' opens offline')}
 },
 async phones(b,base){
  for(const w of [320,375,768])for(const f of ['index.html','index.html#play','kitchen.html','proof.html']){const p=await b.page(w,760);await p.goto(base+f);await check(p,f+' at '+w);await p.close()}
 },
 async file(b){const p=await b.page(1280,800);await p.goto('file:///'+path.join(root,'index.html').replace(/\\/g,'/'));assert.match(await text(p,'#say'),/Heat 29/);await p.goto('file:///'+path.join(root,'proof.html').replace(/\\/g,'/'));await p.click('#run');await p.waitForFunction(()=>parseInt(document.querySelector('#count').textContent.replace(',',''))>500,null,{timeout:20000})}
}
server.listen(0,async()=>{
 const browser=await chromium.launch({channel:'chrome'}),base='http://localhost:'+server.address().port+'/'
 await Promise.all(Object.entries(parts).filter(([n])=>!only||n===only).map(async([name,run])=>{
  const c=await browser.newContext({acceptDownloads:true}),b={page:async(width,height)=>{const p=await c.newPage();await p.setViewportSize({width,height});p.setDefaultTimeout(8000);await p.addInitScript(SPEAKER);p.on('pageerror',e=>problems.push(name+': '+e.message));p.on('console',m=>m.type()==='error'&&name!=='offline'&&problems.push(name+': '+m.text()));return p}}
  try{await run(b,base);console.log('ok',name)}catch(e){problems.push(name+': '+(e.stack||e.message).split('\n').slice(0,3).join(' ').slice(0,700)+' @'+((e.stack||'').match(/screen-test\.cjs:(\d+)/)||[])[1])}await c.close()
 }))
 await browser.close();server.close();if(problems.length){console.log(problems.join('\n'));process.exitCode=1}else console.log('screens ok')
})
