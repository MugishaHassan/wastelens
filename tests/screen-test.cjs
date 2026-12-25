'use strict'
// The pages in a real browser: replay, year, challenge, a cook's whole lunch, the proof rerun, offline use, phones, accessibility.
// Needs Chrome and: npm install playwright-core axe-core     Then: node tests/screen-test.cjs [part ...]
const assert=require('assert'),http=require('http'),fs=require('fs'),path=require('path'),root=path.join(__dirname,'..')
const {chromium}=require('playwright-core');let axe='';try{axe=fs.readFileSync(require.resolve('axe-core'),'utf8')}catch{console.log('axe-core is not installed, so the accessibility checks are skipped')}
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}
// Chrome without a screen has no speaker, so the test counts the beeps instead.
const SPEAKER=()=>{window.beeps=0;const node=()=>({connect:x=>x,frequency:{},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},start(){window.beeps++},stop(){}});window.AudioContext=class{currentTime=0;destination={};resume(){}createOscillator(){return node()}createGain(){return node()}}}
const only=process.argv.slice(2),problems=[];let hang=false
const server=http.createServer((q,r)=>{if(hang)return;let f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':TYPES[path.extname(f).slice(1)]||'text/plain'});r.end(b)})})
const text=(p,s)=>p.locator(s).first().innerText(),wait=(p,s,t,ms=8000)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,t],{timeout:ms})
// axe never finishes while the pretend clock is paused, so let it run for a moment.
async function check(p,name){
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' scrolls sideways');if(!axe)return
 await p.clock.resume().catch(()=>{});await p.evaluate(axe);const bad=await p.evaluate(()=>axe.run(document,{resultTypes:['violations'],rules:{'color-contrast':{enabled:true}}}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))))
 assert(!bad.length,name+' accessibility: '+bad.join(' ; '))
}
const GROUPS=n=>Array.from({length:n},(_,i)=>`P${i+1} <b>, 22`).join('\n')
async function setUp(p,base,groups=GROUPS(10)){await p.goto(base+'kitchen.html');await p.fill('[name=groups]',groups);await p.fill('[name=past]','212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid')}
const parts={
 async replay(b,base){
  const p=await b.page(1280,800);await p.goto(base);assert.equal(await text(p,'#say'),'Heat 9 trays. Keep 5 cold.');assert.match(await text(p,'#where'),/Anatole de Monzie, primary, Friday, 14 January 2022/);await check(p,'start')
  await p.clock.install();await p.click('#acts button');await p.clock.runFor(60000);assert.equal(await text(p,'#say'),'2 trays stayed cold');assert.match(await text(p,'#why'),/92 people came. Nobody went without. 23 hot meals were left over, not 43/)
  const rows=await p.$$eval('.way',w=>w.map(r=>[r.querySelector('.tag').textContent,...[...r.querySelectorAll('p b')].map(x=>x.textContent)]));assert.deepEqual(rows,[['Heat everything first','43','0'],['Heat more when it looks low','0','7'],['WasteLens','23','0']]);await check(p,'end')
  const call=await p.evaluate(()=>{for(let i=0;i<WasteLens.frames();i++){WasteLens.go(i);if(document.querySelector('#call').className==='call hot')return i}});await p.fill('#slide',String(call));assert.match(await text(p,'#say'),/^Heat \d trays? now$/);assert.equal(await p.getAttribute('#call','class'),'call hot');await check(p,'call')
 },
 async year(b,base){
  const p=await b.page(1280,800);await p.goto(base);await p.clock.install()
  assert.equal(await text(p,'#title-year'),'One school year, 84 lunches');assert.match(await text(p,'#most'),/On 64 of them every tray went in.*On the other 20 it kept 35 trays cold/);assert.match(await text(p,'#sum'),/900 hot meals were left over in the year, not 1,250, and nobody else went without.*left 617, but it ran out on 12 days and 97 children/)
  assert.equal(await p.$$eval('#lunches tr',r=>r.length),85);assert.equal(await p.$$eval('#lunches tr',r=>[...r].slice(1).reduce((a,x)=>a+ +x.cells[4].textContent,0)),900,'the table adds up')
  const was=await text(p,'#that');await p.focus('#lunch');await p.keyboard.press('ArrowRight');assert.notEqual(await text(p,'#that'),was,'arrow keys choose a day')
  const box=await p.locator('#strip').boundingBox();await p.mouse.click(box.x+box.width-4,box.y+60);assert.match(await text(p,'#that'),/^Fri 8 Apr/);await p.click('[data-do=that]');assert.match(await text(p,'#where'),/8 April 2022/)
  await p.click('[data-do=normal]');await p.clock.runFor(60000);assert.match(await text(p,'#say'),/^Every tray/);assert.match(await text(p,'#why'),/the same as heating everything first|No food was left over/)
  await p.click('#other summary');await p.waitForFunction(()=>document.querySelectorAll('#pick-school option').length>25);await p.selectOption('#pick-school',{index:3});await p.selectOption('#pick-day',{index:5});assert.doesNotMatch(await text(p,'#where'),/Monzie/);assert.match(await text(p,'#say'),/^Heat/)
 },
 async challenge(b,base){
  const p=await b.page(1280,800);await p.goto(base+'#play');await p.clock.install();assert.equal(await text(p,'#say'),'You run the kitchen');await check(p,'challenge')
  await p.fill('#hold',String(Math.max(0,+(await p.getAttribute('#hold','max'))-3)));await p.click('[data-do=begin]');for(let i=0;i<4;i++){await p.clock.runFor(4000);if(await p.isEnabled('#heat'))await p.click('#heat')}
  await p.clock.runFor(60000);assert.match(await text(p,'#say'),/WasteLens/);assert.match(await text(p,'#why'),/people came\. You had .* went without\. WasteLens: \d+ and \d+\. Heating everything/);await check(p,'challenge end')
  await p.click('[data-do=watch]');await p.clock.runFor(1000);assert.equal(await p.$$eval('.way',w=>w.length),3)
 },
 async cook(b,base){
  // Friday 8 January 2027, a cook sets up at 11:40 and serves lunch from 12:00.
  const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,11,40)});await p.goto(base+'kitchen.html');await check(p,'set up')
  await p.fill('[name=tray]','0');await p.click('form .solid');assert.match(await text(p,'#oops'),/whole number from 1 to 500/);await p.fill('[name=tray]','10')
  await p.fill('[name=spare]','31');await p.click('form .solid');assert.match(await text(p,'#oops'),/from 0 to 30/);await p.fill('[name=spare]','3');await p.fill('[name=oven]','3')
  await p.fill('[name=close]','12:05');await p.click('form .solid');assert.match(await text(p,'#oops'),/at least 15 minutes/);await p.fill('[name=close]','13:15')
  await p.fill('[name=groups]','no number');await p.click('form .solid');assert.match(await text(p,'#oops'),/a comma and the usual number/);await p.fill('[name=groups]',GROUPS(10))
  await p.fill('[name=past]','212, 205');await p.click('form .solid');assert.match(await text(p,'#oops'),/at least 5/);await p.fill('[name=past]','212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid')
  assert.equal(await p.$$eval('.taps b b',x=>x.length),0,'names are shown as text')
  await p.fill('#meals','9999');await p.click('[data-do=open]').catch(()=>{});assert.match(await text(p,'#oops'),/from 1 to 5,000/);assert.equal(await p.getAttribute('body','data-phase'),'before','a wrong number does not open the doors')
  await p.fill('#meals','240');await p.press('#meals','Tab');assert.equal(await text(p,'#say'),'Heat 19 trays. Keep 5 cold.');assert.match(await text(p,'#why'),/last 8 Fridays fed 198 to 221/);await check(p,'before lunch')
  await p.click('[data-do=time]');await p.clock.runFor(17*60000+5000);await p.click('[data-do=timed]');assert.match(await text(p,'#scene'),/A tray takes 18 minutes/)
  await p.clock.pauseAt(new Date(2027,0,8,11,59,50));await p.click('[data-do=open]');await p.clock.runFor(15000)
  let calls=0,i=0,stood=0;const came=[21,20,23,19,22,21,20,22,21,20]
  for(let m=0;m<80;m++){
   await p.clock.runFor(60000)
   if(i<10&&m>=(i+1)*7){await p.click(`[data-group="${i}"]`);if(i===4)await p.click('[data-do=more]');if(i===4)await p.click('[data-do=less]');await p.click(`.picks [data-n="${came[i]}"]`);assert.match(await text(p,`[data-group="${i}"]`),new RegExp(came[i]+' ate'));i++}
   if(m===20){await p.reload();await p.clock.runFor(1000);assert.match(await text(p,'.taps'),/21 ate/,'a reload keeps the lunch')}
   if(m===24)await check(p,'during lunch')
   if(await p.isVisible('[data-do=in]')){
    if(!calls&&!stood){assert.equal(await p.getAttribute('#call','class'),'call hot');assert(await p.evaluate(()=>beeps)>=3,'the alarm sounds');await check(p,'call');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1000))}
    if(stood++<2)continue // a busy cook: the call must still be there two minutes later
    assert(stood>2);calls++;await p.click('[data-do=in]')
   }
   const out=p.locator('#ovens button').first();if(await out.count()&&m%6===5)await out.click()
  }
  assert(calls>0,'the cook was called');assert.match(await text(p,'#say'),/stayed cold|Every tray/);assert.match(await text(p,'#why'),/209 people ate/);await check(p,'after lunch');await p.fill('#dry','2');await p.press('#dry','Tab');await p.click('[data-do=save]')
  assert.match(await text(p,'#say'),/^Saved\. Next Friday, keep \d cold\.$/);assert.match(await text(p,'#scene'),/Friday 8 January.*211 people came and 240 meals were ordered/s);await check(p,'saved')
  assert.match(await text(p,'#records'),/Fri 8 Jan/);assert.match(await text(p,'#records'),/211/);const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-do=csv]')]);assert.match(fs.readFileSync(await d.path(),'utf8'),/2027-01-08,240,211,/)
  await p.click('[data-do=erase]');await p.click('[data-do=erase]');assert.equal(await p.evaluate(()=>localStorage.length),0)
 },
 async forgotten(b,base){
  // A lunch that was opened on Friday and never saved is still there on Monday, and it is over.
  const p=await b.page(1280,800);await p.clock.install({time:new Date(2027,0,8,11,58)});await setUp(p,base);await p.fill('#meals','240');await p.press('#meals','Tab');await p.click('[data-do=open]');await p.clock.runFor(5*60000);await p.click('[data-group="0"]');await p.click('.picks [data-n="20"]')
  await p.clock.pauseAt(new Date(2027,0,11,9,0));await p.reload();await p.clock.runFor(1500);assert.equal(await text(p,'#say'),"Friday's lunch was not saved");await check(p,'old lunch');await p.click('[data-do=save]');assert.match(await text(p,'#records'),/Fri 8 Jan/)
  await p.click('[data-do=again]');assert.match(await text(p,'#why'),/last 9 lunches|last 8 lunches/);assert.equal(await p.getAttribute('body','data-phase'),'before')
 },
 async runningout(b,base){
  // Many more people than ever before, and nothing left to heat: the screen says so while something can still be done.
  const p=await b.page(1280,800);await p.clock.install({time:new Date(2027,0,8,11,59)});await setUp(p,base);await p.fill('#meals','215');await p.press('#meals','Tab');await p.click('[data-do=open]')
  for(let i=0;i<8;i++){await p.clock.runFor(6*60000);await p.click(`[data-group="${i}"]`);await p.click('[data-do=more]');await p.click('.picks [data-n="27"]');while(await p.isVisible('[data-do=in]'))await p.click('[data-do=in]')}
  assert.equal(await text(p,'#say'),'Food may run out');assert.match(await text(p,'#why'),/backup meals.*smaller portions/);assert.equal(await p.getAttribute('#call','class'),'call hot');await check(p,'running out')
 },
 async crowd(b,base){
  // Twenty classes on a phone: the instruction stays in sight while the cook scrolls to a class.
  const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,11,59)});await setUp(p,base,Array.from({length:20},(_,i)=>'Class '+(i+1)+', 11').join('\n'));await p.click('[data-do=open]');await p.clock.runFor(60000)
  await p.locator('[data-group="19"]').scrollIntoViewIfNeeded();const say=await p.locator('#say').boundingBox();assert(say&&say.y>=0&&say.y+say.height<=844,'the instruction left the screen');await p.click('[data-group="19"]');await check(p,'twenty classes')
 },
 async practice(b,base){
  const p=await b.page(1280,800);await p.clock.install({time:new Date(2027,0,8,20,15)});await p.goto(base+'kitchen.html');await p.click('[data-do=practise]');assert.match(await text(p,'.rules'),/fridge/);await check(p,'practice');await p.click('[data-do=open]');let called=0,counted=0
  for(let s=0;s<90;s++){
   await p.clock.runFor(1000);const j=p.locator('.just button').first();if(await j.count())await j.click()
   const hint=p.locator('.picks .hint');if(await hint.count()){if(!counted){const at=await text(p,'#now');await p.clock.runFor(3000);assert.equal(await text(p,'#now'),at,'the clock waits for the number');await check(p,'practice count')}counted++;await hint.click()}
   if(await p.isVisible('[data-do=in]')){called++;await p.click('[data-do=in]')}if(s===30){await p.click('[data-do=undo]');await check(p,'practice during lunch')}
  }
  assert(counted>=3,'the first three groups are counted by hand: '+counted);assert(called>0);assert.match(await text(p,'#why'),/208 people ate/);assert.equal(await p.evaluate(()=>localStorage.length),0,'practice saves nothing');await p.click('[data-do=leave]');assert.equal(await text(p,'#say'),'Try it before you set it up')
 },
 async proof(b,base){
  const p=await b.page(1280,800);await p.goto(base+'proof.html');await check(p,'proof');const main=await p.evaluate(()=>RESULTS.main.every),n=x=>x.toLocaleString('en')
  const words=await p.evaluate(()=>document.querySelector('main').textContent);for(const x of [n(main.lunches)+' real lunches',n(main.low.short-main.all.short),(main.live.short-main.all.short)+' more people of '+n(main.eaten),(100*main.all.left/main.meals).toFixed(1)+' of every 100',n(main.all.left-main.live.left)])assert(words.includes(x),'the page does not say '+x)
  await p.click('#run');await wait(p,'#found','matches the published result exactly',70000);assert.equal(await text(p,'#count'),n(main.lunches)+' lunches')
  await p.fill('[name=cook]','0');await p.click('#run');assert.match(await text(p,'#found'),/Minutes to heat must be a whole number from 1 to 120/)
 },
 async offline(b,base){
  const p=await b.page(1280,800);await p.goto(base+'kitchen.html');await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(async()=>(await (await caches.open('wastelens-4')).keys()).length>=19)
  // A network that connects and never answers must not leave the cook with an empty page.
  hang=true;const t=Date.now();await p.goto(base+'kitchen.html',{waitUntil:'domcontentloaded',timeout:20000});assert.equal(await text(p,'#say'),'Try it before you set it up');assert(Date.now()-t<15000,'too slow on a dead network');hang=false
  await p.context().setOffline(true);for(const f of ['','kitchen.html','proof.html']){await p.goto(base+f);assert((await text(p,'h1')).length>10,f+' opens offline')}
 },
 async phones(b,base){
  for(const w of [320,375,768])for(const f of ['index.html','index.html#play','kitchen.html','proof.html']){const p=await b.page(w,760);await p.goto(base+f);await check(p,f+' at '+w);await p.close()}
 },
 async file(b){const p=await b.page(1280,800);await p.goto('file:///'+path.join(root,'index.html').replace(/\\/g,'/'));assert.match(await text(p,'#say'),/Heat 9/);await p.goto('file:///'+path.join(root,'proof.html').replace(/\\/g,'/'));await p.click('#run');await p.waitForFunction(()=>parseInt(document.querySelector('#count').textContent.replace(',',''))>500,null,{timeout:20000})}
}
server.listen(0,async()=>{
 const browser=await chromium.launch({channel:'chrome'}),base='http://localhost:'+server.address().port+'/'
 const run=async([name,part])=>{
  const c=await browser.newContext({acceptDownloads:true}),b={page:async(width,height)=>{const p=await c.newPage();await p.setViewportSize({width,height});p.setDefaultTimeout(8000);await p.addInitScript(SPEAKER);p.on('pageerror',e=>problems.push(name+': '+e.message));p.on('console',m=>m.type()==='error'&&name!=='offline'&&problems.push(name+': '+m.text()));return p}}
  try{await part(b,base);console.log('ok',name)}catch(e){problems.push(name+': '+(e.stack||e.message).split('\n').slice(0,3).join(' ').slice(0,700)+' @'+((e.stack||'').match(/screen-test\.cjs:(\d+)/)||[])[1])}await c.close()
 }
 // The dead network in "offline" would stop the others, so it goes last, alone.
 const list=Object.entries(parts).filter(([n])=>!only.length||only.includes(n));await Promise.all(list.filter(([n])=>n!=='offline').map(run));for(const x of list.filter(([n])=>n==='offline'))await run(x)
 await browser.close();server.closeAllConnections?.();server.close();if(problems.length){console.log(problems.join('\n'));process.exitCode=1}else console.log('screens ok')
})
