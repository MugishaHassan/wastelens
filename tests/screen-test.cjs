'use strict'
// The pages in a real browser: replay, year, challenge, a cook's whole lunch, the proof rerun, offline use, phones, accessibility.
// Needs Chrome and: npm install playwright-core axe-core     Then: node tests/screen-test.cjs [part ...]
const assert=require('assert'),http=require('http'),fs=require('fs'),path=require('path'),root=path.join(__dirname,'..')
const {chromium}=require('playwright-core');let axe='';try{axe=fs.readFileSync(require.resolve('axe-core'),'utf8')}catch{console.log('axe-core is not installed, so the accessibility checks are skipped')}
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}
// Chrome without a screen has no speaker, so the test counts the beeps instead.
const SPEAKER=()=>{window.beeps=0;const node=()=>({connect:x=>x,frequency:{},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},start(){window.beeps++},stop(){}});window.AudioContext=class{currentTime=0;state='running';destination={};resume(){}createOscillator(){return node()}createGain(){return node()}}}
const only=process.argv.slice(2),problems=[];let hang=false
const server=http.createServer((q,r)=>{if(hang)return;let f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':TYPES[path.extname(f).slice(1)]||'text/plain'});r.end(b)})})
const text=(p,s)=>p.locator(s).first().innerText(),wait=(p,s,t,ms=8000)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,t],{timeout:ms})
// axe never finishes while the pretend clock is paused, so let it run for a moment.
async function check(p,name){
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' scrolls sideways');if(!axe)return
 await p.clock.resume().catch(()=>{});await p.evaluate(axe);const bad=await p.evaluate(()=>axe.run(document,{resultTypes:['violations'],rules:{'color-contrast':{enabled:true}}}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))))
 assert(!bad.length,name+' accessibility: '+bad.join(' ; '))
}
// The page ignores a tap that comes within 0.7 seconds of the last one on the panel, so a test waits a moment, like a person. dblclick does not.
function calm(p){
 const click=p.click.bind(p),install=p.clock.install.bind(p.clock);let fake=false
 p.clock.install=o=>{fake=true;return install(o)}
 p.click=async(s,o)=>{if(/data-(do|group)/.test(s)&&p.url().includes('kitchen'))await (fake?p.clock.runFor(750):p.waitForTimeout(750));return click(s,o)}
}
const GROUPS=n=>Array.from({length:n},(_,i)=>`P${i+1} <b>, 22`).join('\n')
// The cook sets up at 10:50, in time for the first load, and comes back at the given time.
async function early(p,base,time,groups){await p.clock.install({time:new Date(2027,0,8,10,50)});await setUp(p,base,groups);await p.clock.fastForward(time-new Date(2027,0,8,10,50))}
// Opens the doors. Where WasteLens asks how many trays are hot, the answer is all of them.
async function doors(p){await p.click('[data-do=open]');if(await p.getAttribute('body','data-phase')==='before')await p.click(await p.isVisible('[data-do=planned]')?'[data-do=planned]':'[data-do=open]');assert.equal(await p.getAttribute('body','data-phase'),'live')}
// The set-up form. A list of groups is pasted into the first name. The boxes for the last lunches run from the newest to the oldest.
async function names(p,list){if(await p.locator('#names:not([open]) summary').count())await p.click('#names summary');await p.locator('#rows [name=gname]').first().evaluate((e,t)=>{const d=new DataTransfer();d.setData('text/plain',t);e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},list)}
async function past(p,list){const n=list.split(/[, ]+/).reverse(),boxes=p.locator('[name=past]');for(let i=0;i<8;i++)await boxes.nth(i).fill(n[i]??'')}
async function setUp(p,base,groups=GROUPS(10)){await p.goto(base+'kitchen.html');await names(p,groups);await past(p,'212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid')}
const parts={
 async replay(b,base){
  const p=await b.page(1280,800);await p.goto(base);assert.equal(await text(p,'#say'),'13 trays hot. Keep 4 cold.');assert.match(await text(p,'#where'),/Le Baut, Monday, 9 September 2013/);assert.match(await text(p,'#facts'),/quiet day\. On most days WasteLens says before lunch: heat everything, nothing to tap/);await check(p,'start')
  await p.clock.install();await p.click('#acts button');await p.clock.runFor(60000);assert.equal(await text(p,'#say'),'2 trays saved');assert.match(await text(p,'#why'),/133 people came. Nobody went without. 11 hot meals were left over, not 31\. The cold trays are still sealed: serve them another day, or give them away/)
  const rows=await p.$$eval('.way',w=>w.map(r=>[r.querySelector('.tag').firstChild.textContent,...[...r.querySelectorAll('p b')].map(x=>x.textContent)]));assert.deepEqual(rows,[['Heat everything first','31','0'],['Heat more when it looks low','0','9'],['WasteLens','11','0']]);assert.equal(await text(p,'.way.low small'),'9 still waiting. Their food is there, but cold. This happened in 79 of 1,000 tries.');await check(p,'end')
  const call=await p.evaluate(()=>{for(let i=0;i<WasteLens.frames();i++){WasteLens.go(i);if(document.querySelector('#call').className==='call hot')return i}});await p.fill('#slide',String(call));assert.match(await text(p,'#say'),/^Heat \d trays? now$/);assert.equal(await p.getAttribute('#call','class'),'call hot');await check(p,'call')
 },
 async year(b,base){
  const p=await b.page(1280,800);await p.goto(base);await p.clock.install()
  assert.equal(await text(p,'#title-year'),'One school year, 122 lunches');assert.match(await text(p,'#most'),/On 88 of these days WasteLens said before lunch: heat everything, nobody has to tap\. On the other 34 .*On 13 of those, trays stayed cold: 27 in all/s);assert.match(await text(p,'#sum'),/964 .*not 1,234/s);assert.match(await text(p,'#rivals'),/left 583, but 179 children got no lunch.*pencil after each class left 964/s)
  // The paper card, filled in for the lunch on the page: the same trays go in as in the replay.
  assert.deepEqual(await p.$$eval('#paper-card .pen',x=>x.map(e=>+e.textContent)),[23,44,60,86,109,133]);assert.equal(await p.$$eval('#paper-card .goes',x=>x.length),2);assert.match(await text(p,'#paper'),/On the [\d,]+ test lunches the card left \d\d\.\d% fewer/)
  assert.equal(await p.$$eval('#lunches tr',r=>r.length),123);assert.equal(await p.$$eval('#lunches tr',r=>[...r].slice(1).reduce((a,x)=>a+ +x.cells[4].textContent,0)),964,'the table adds up')
  const was=await text(p,'#that');await p.focus('#lunch');await p.keyboard.press('ArrowRight');assert.notEqual(await text(p,'#that'),was,'arrow keys choose a day')
  const strip=p.locator('#strip'),box=await strip.boundingBox();await strip.click({position:{x:box.width-4,y:60}});assert.match(await text(p,'#that'),/^Fri 4 Jul/);await p.click('[data-do=that]');assert.match(await text(p,'#where'),/4 July 2014/)
  await p.fill('#lunch',String(await p.evaluate(()=>REPLAY.lunches.findIndex(l=>l.date==='2014-06-02'))));assert.match(await text(p,'#that'),/25 left over either way\. Nobody saw this coming: the Mondays before fed 1\d\d to 1\d\d, so everything was heated/)
  await p.click('[data-do=normal]');await p.clock.runFor(60000);assert.match(await text(p,'#say'),/^Every tray/);assert.match(await text(p,'#why'),/the same as heating everything first|No food was left over/)
  await p.click('#other summary');await p.waitForFunction(()=>document.querySelectorAll('#pick-school option').length>25);await p.selectOption('#pick-school',{index:3});await p.selectOption('#pick-day',{index:5});assert.doesNotMatch(await text(p,'#where'),/Le Baut/);assert.match(await text(p,'#say'),/hot/)
 },
 async challenge(b,base){
  const p=await b.page(1280,800);await p.goto(base);await p.clock.install();await p.click('#tab-play');await wait(p,'#say','You run the kitchen');assert.equal(await p.evaluate(()=>scrollY),0,'the page does not jump');assert.doesNotMatch(await text(p,'#facts'),/quiet day/,'the game does not give the answer away');await check(p,'challenge')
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
  await p.fill('[name=many]','3');await p.fill('[name=each]','30');await p.press('[name=each]','Tab');await p.click('#names summary');assert.deepEqual(await p.$$eval('#rows [name=gsize]',l=>l.map(e=>e.value)),['30','30','30']);await p.click('[data-do=addgroup]');await p.keyboard.type('Blue');await p.click('#rows li:nth-child(2) [data-do=ungroup]');assert.deepEqual(await p.$$eval('#rows [name=gname]',l=>l.map(e=>e.value)),['Class 1','Class 3','Blue']);assert.equal(await p.inputValue('[name=many]'),'3');await p.fill('#rows li:nth-child(2) [name=gsize]','0');await p.click('form .solid');assert.match(await text(p,'#oops'),/usually in Class 3/);await names(p,'one line\nno number');assert.match(await text(p,'#oops'),/a comma and the usual number/);await names(p,GROUPS(10));assert.equal(await p.inputValue('[name=many]'),'10')
  await past(p,'212, 205');await p.click('form .solid');assert.match(await text(p,'#oops'),/at least 5 of these/);await past(p,'212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid')
  assert.equal(await p.$$eval('.taps b b',x=>x.length),0,'names are shown as text')
  await p.fill('#meals','9999');await p.click('[data-do=open]').catch(()=>{});assert.match(await text(p,'#oops'),/from 1 to 5,000/);assert.equal(await p.getAttribute('body','data-phase'),'before','a wrong number does not open the doors')
  await p.fill('#meals','240');await p.press('#meals','Tab');assert.equal(await text(p,'#say'),'Put 3 trays in now');await p.click('[data-do=loaded]');assert.equal(await text(p,'#say'),'Heat 19 trays. Keep 5 cold.');assert.match(await text(p,'#why'),/last 8 Fridays fed 198 to 221/);await check(p,'before lunch')
  await p.click('[data-do=time]');await p.clock.runFor(17*60000+5000);await p.click('[data-do=timed]');assert.match(await text(p,'#scene'),/A tray takes 18 minutes/)
  await p.clock.pauseAt(new Date(2027,0,8,11,59,50));await doors(p);await p.clock.runFor(15000)
  let calls=0,i=0,stood=0;const came=[19,18,20,18,19,18,19,20,18,19],ate=came.reduce((a,n)=>a+n)
  for(let m=0;m<80;m++){
   await p.clock.runFor(60000)
   if(i<10&&m>=(i+1)*7){await p.click(`[data-group="${i}"]`);if(i===4)await p.click('[data-do=more]');if(i===4)await p.click('[data-do=less]');await p.click(`.picks [data-n="${came[i]}"]`);assert.match(await text(p,`[data-group="${i}"]`),new RegExp(came[i]+' ate'));i++}
   if(m===20){await p.reload();await p.clock.runFor(1000);assert.match(await text(p,'.taps'),new RegExp(came[0]+' ate'),'a reload keeps the lunch')}
   if(m===24)await check(p,'during lunch')
   if(await p.isVisible('[data-do=in]')){
    if(!calls&&!stood){assert.equal(await p.getAttribute('#call','class'),'call hot');assert(await p.evaluate(()=>beeps)>=3,'the alarm sounds');await check(p,'call');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1000))}
    if(stood++<2)continue // a busy cook: the call must still be there two minutes later
    assert(stood>2);calls++;await p.click('[data-do=in]')
   }
   const out=p.locator('#ovens button').first();if(await out.count()&&m%6===5)await out.click()
  }
  assert(calls>0,'the cook was called');assert.match(await text(p,'#say'),/stayed cold|Every tray/);assert((await text(p,'#why')).includes(ate+' people ate'));await check(p,'after lunch')
  assert.match(await text(p,'.fields+.small'),/Taps alone miss second helpings/);await p.fill('#left','900');await p.press('#left','Tab');const [,heated]=/Only (\d+) meals were heated/.exec(await text(p,'#oops'));assert.equal(await p.inputValue('#left'),'')
  await p.fill('#left',String(heated-ate));await p.press('#left','Tab');assert.match(await text(p,'.fields+.small'),/Every meal that is gone was tapped\. WasteLens adds 3 for every 100 taps\. Count the leftovers after 2 more lunches/)
  await p.fill('#dry','2');await p.press('#dry','Tab');await p.check('[name=fate][value=given]');assert.match(await text(p,'.ask p'),/meals that were never heated can still be eaten/);await p.click('[data-do=save]')
  assert.equal(await text(p,'#say'),'Saved. Order more next Friday.');assert.match(await text(p,'#why'),/2 people got no lunch\. If 240 meals are ordered again, heat every tray/);assert.match(await text(p,'#scene'),new RegExp(`Friday 8 January.*${ate+2} people came and 240 meals were ordered`,'s'));await check(p,'saved')
  assert.match(await text(p,'#records'),/Fri 8 Jan/);assert((await text(p,'#records')).includes(String(ate+2)));assert.match(await text(p,'#records'),/(\d+) meals were never heated: \1 given away\./);const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-do=csv]')]);assert.match(fs.readFileSync(await d.path(),'utf8'),new RegExp(`2027-01-08,240,${ate+2},\\d+,\\d,given away`))
  await p.click('[data-do=erase]');await p.click('[data-do=erase]');assert.equal(await p.evaluate(()=>localStorage.length),0)
 },
 async safety(b,base){
  // Nobody presses the button when the doors open: the screen rings until somebody answers.
  const p=await b.page(390,844);await early(p,base,new Date(2027,0,8,11,58));await p.fill('#meals','240');await p.press('#meals','Tab');const [,at]=/if this phone stops, put all 5 cold trays in at 12:(\d\d)/.exec(await text(p,'.paper'));assert(+at>5&&+at<45,'the time for the paper: 12:'+at);await check(p,'paper')
  await p.evaluate(()=>{beeps=0;scrollTo(0,9999)});await p.clock.runFor(3*60000);assert.equal(await text(p,'#say'),'Are the doors open?');assert(await p.evaluate(()=>scrollY)<5,'the question is in sight');assert(await p.evaluate(()=>beeps)>=9,'it rings again and again');await check(p,'doors')
  await p.click('[data-do=off]');assert.equal(await text(p,'#say'),'No lunch today');const quiet=await p.evaluate(()=>beeps);await p.clock.runFor(3*60000);assert.equal(await p.evaluate(()=>beeps),quiet,'no lunch today, no sound');await p.click('[data-do=on]')
  await doors(p);assert.match(await text(p,'#scene'),new RegExp('WasteLens adds 3 for every 100\\. If this phone stops, put the cold trays in at 12:'+at))
  // The sound is off: the screen says that it cannot call, and offers the way back.
  await p.click('[data-do=sound]');assert.match(await text(p,'#why'),/The sound is off, so this screen cannot call you/);await check(p,'sound off');await p.click('#acts [data-do=loud]');assert.doesNotMatch(await text(p,'#why'),/The sound is off/)
  // "Not now" is not forever.
  for(let i=0;i<8;i++){await p.clock.runFor(5*60000);await p.click(`[data-group="${i}"]`);await p.click('.picks [data-n="25"]');if(await p.isVisible('[data-do=no]'))break}
  await p.click('[data-do=no]');assert.match(await text(p,'#why'),/asks again in 3 minutes/);await p.clock.runFor(3.2*60000);assert(await p.isVisible('[data-do=in]'),'it asks again');await p.click('[data-do=in]')
  // The same kitchen in a second window shows what was tapped in the first, and does not undo it.
  const q=await b.page(1280,800);await q.clock.install({time:new Date(await p.evaluate(()=>Date.now()))});await q.goto(base+'kitchen.html');const next=await p.locator('.taps li.todo button,.taps li.just button').first().getAttribute('data-group')
  await p.click(`[data-group="${next}"]`);await p.click('.picks [data-n="21"]');await wait(q,`[data-group="${next}"]`,'21 ate');await q.clock.runFor(2000);assert.match(await p.evaluate(()=>localStorage['wastelens.kitchen.3']),new RegExp(`"i":${next},"n":21`))
  // A tray that is due rings once, and the button is where the eyes are.
  await p.evaluate(()=>beeps=0);await p.clock.runFor(16*60000);const due=p.locator('#acts [data-do=out]');if(await due.count()){assert.match(await due.innerText(),/out and hot/);await due.click()}
 },
 async calm(b,base){
  // An ordinary day. Every tray will probably be needed, so everything is heated and nobody has to touch the screen until lunch is over.
  const p=await b.page(390,844),log=()=>p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).log.at(-1));await p.clock.install({time:new Date(2027,0,8,10,50)});await setUp(p,base);await p.fill('#meals','200');await p.press('#meals','Tab');assert.match(await text(p,'#why'),/that may not be enough\. Get your backup meals ready/);await p.fill('#meals','210');await p.press('#meals','Tab')
  assert.equal(await text(p,'#say'),'Heat all 21 trays');assert.match(await text(p,'#why'),/every tray may be needed\. Nobody has to tap during lunch\. Put the first of 4 loads in at 11:00/);await check(p,'calm morning')
  for(let i=0;i<4;i++){await p.clock.runFor((i?15:11)*60000);assert.match(await text(p,'#say'),/^Put \d trays in now$/);await p.click('[data-do=loaded]')}await p.clock.pauseAt(new Date(2027,0,8,11,58))
  await p.evaluate(()=>beeps=0);await p.clock.runFor(4*60000);assert.equal(await p.getAttribute('body','data-phase'),'live','lunch opens by itself');assert.equal(await text(p,'#say'),'Nobody has to tap today');await check(p,'calm lunch')
  await p.clock.runFor(75*60000);assert.equal(await p.evaluate(()=>beeps),0,'and it never rings');assert.equal(await text(p,'#say'),'How many hot meals are left?');await check(p,'calm end')
  await p.click('[data-do=save]');assert.match(await text(p,'#oops'),/Write how many hot meals are left over/);await p.fill('#left','9');await p.press('#left','Tab');await p.click('[data-do=save]')
  const r=await log();assert.equal(r.n,201);assert.equal(r.cold,0);assert.match(await text(p,'#scene'),/Every tray was heated.*Most days end like this\. The saving comes on quiet days/s);await check(p,'calm saved')
 },
 async calmnext(b,base){
  // On another ordinary Friday nobody writes anything down. On Monday the leftovers can still be typed in, and no number is made up.
  const p=await b.page(390,844),log=()=>p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).log.at(-1)?.date);await p.clock.install({time:new Date(2027,0,15,11,50)});await setUp(p,base);await p.reload();await p.clock.runFor(1500);await p.fill('#meals','210');await p.press('#meals','Tab');const before=await log()
  // No load was confirmed, so WasteLens does not say that the food is hot. It asks once.
  await p.evaluate(()=>beeps=0);await p.clock.runFor(11*60000);assert.equal(await p.getAttribute('body','data-phase'),'before');assert.equal(await text(p,'#say'),'Are all 21 trays hot?');const rang=await p.evaluate(()=>beeps);await check(p,'are they hot');await p.click('[data-do=planned]');assert.equal(await text(p,'#say'),'Nobody has to tap today');assert(rang>=3)
  await p.clock.runFor(90*60000);assert.equal(await log(),before);assert.notEqual(before,'2027-01-15')
  await p.clock.pauseAt(new Date(2027,0,18,9,0));await p.reload();await p.clock.runFor(1500);assert.match(await text(p,'#scene'),/How many hot meals were left over on Friday 15 January\?/);await check(p,'the calm lunch before');await p.fill('#owed','12');await p.press('#owed','Tab');assert.equal(await log(),'2027-01-15');assert.equal(await p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).log.at(-1).n),198)
 },
 async forgotten(b,base){
  // A lunch that was counted on Friday and never saved: on Monday it is a box on the page of the new day, which rings for its own loads.
  const p=await b.page(1280,800);await early(p,base,new Date(2027,0,8,11,58));await p.fill('#meals','240');await p.press('#meals','Tab');await doors(p);await p.clock.runFor(5*60000);await p.click('[data-group="0"]');await p.click('.picks [data-n="20"]')
  await p.clock.pauseAt(new Date(2027,0,11,9,0));await p.reload();await p.clock.runFor(1500)
  assert.match(await text(p,'#say'),/^Heat \d+ trays/);assert.match(await text(p,'.paper'),/Friday's lunch was not saved\. From your taps, about \d+ people came/);await check(p,'old lunch');assert.equal(await p.isVisible('[data-do=open]'),false,'the doors can be opened from an hour before lunch')
  assert.match(await text(p,'#why'),/Put the first of \d loads in at 11:00/,'the loads of the new day are not late');await p.clock.pauseAt(new Date(2027,0,11,11,0,30));assert.match(await text(p,'#say'),/^Put 6 trays in now$/);await p.click('[data-do=keepold]')
  assert.match(await text(p,'#records'),/Fri 8 Jan/);assert.equal(await p.isVisible('[data-do=keepold]'),false);assert.equal(await p.getAttribute('body','data-phase'),'before')
  // A number that is typed in counts instead of the taps, and a day without lunch can be answered too.
  await p.evaluate(()=>localStorage.clear());await p.close();const q=await b.page(390,844);await q.clock.install({time:new Date(2027,0,8,11,30)});await setUp(q,base);await q.clock.pauseAt(new Date(2027,0,11,9,0));await q.reload();await q.clock.runFor(1500);assert.match(await text(q,'#scene'),/How many people ate on Friday 8 January\?/)
  await q.click('[data-do=nolunch]');assert.equal(await q.isVisible('#owed'),false);await q.reload();await q.clock.runFor(1500);assert.equal(await q.isVisible('#owed'),false)
  await q.clock.pauseAt(new Date(2027,0,16,11,0,30));await q.reload();await q.clock.runFor(1500);assert.equal(await text(q,'#say'),'No lunch today');assert.match(await text(q,'#why'),/You serve no lunch on Saturdays/);await check(q,'a day without lunch');await q.click('[data-do=on]');assert.match(await text(q,'#say'),/^Put \d trays in now$/)
 },
 async late(b,base){
  // WasteLens is opened ten minutes before the doors. Nineteen trays need more than an hour.
  const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,11,43)});await setUp(p,base);await p.fill('#meals','240');await p.press('#meals','Tab')
  assert.match(await text(p,'#why'),/The first load was due at 11:00\. If nothing is in yet, only 6 trays can be hot when the doors open/);await check(p,'late start')
  await p.clock.pauseAt(new Date(2027,0,8,12,0));await p.click('[data-do=open]');assert.equal(await text(p,'#say'),'How many trays are hot?');assert.equal(await text(p,'.step output'),'6');assert.equal(await text(p,'[data-do=planned]'),'All 19 are hot');await p.click('[data-do=hotmore]');await check(p,'how many are hot')
  await p.click('[data-do=open]');assert.equal(await p.getAttribute('body','data-phase'),'live');assert.match(await text(p,'.way.live'),/70\s*hot meals ready/);assert.equal(await text(p,'#say'),'Heat 6 trays now','what is missing is called at once')
  // Two quick taps are one answer. The second would press the button that takes its place. The pause is for the tap before them.
  await new Promise(ok=>setTimeout(ok,800));await p.dblclick('[data-do=in]');assert.match(await text(p,'#cold'),/^11$/);await p.clock.runFor(1000);await check(p,'after a double tap')
 },
 async slowoven(b,base){
  // A tray that took longer than it should: the cook says why, and only a slow oven changes the plan.
  for(const [answer,cook] of [['yes',21],['no',15]]){
   const p=await b.page(1280,800);await early(p,base,new Date(2027,0,8,11,59));await p.fill('#meals','240');await p.press('#meals','Tab');await doors(p);await p.clock.runFor(60000);await p.click('[data-do=one]');await p.clock.runFor(21*60000+500);await p.click('#ovens button')
   // Six minutes late: slow, or only tapped late? Both answers are one tap, and the same question after lunch is then answered already.
   assert.equal(await text(p,'#say'),'Was the oven slow?');assert.match(await text(p,'#why'),/You tapped after 21 minutes, and a tray takes 15/);await check(p,'was it slow');await p.click(answer==='yes'?'[data-do=slow]':'[data-do=quick]');assert.notEqual(await text(p,'#say'),'Was the oven slow?');await p.click('[data-do=over]');assert(await p.isChecked(`[name=keep][value=${answer}]`))
   assert.match(await text(p,'#keep'),/A tray took 21 minutes today, not 15/);await check(p,'slow oven');await p.click('[data-do=save]');assert.equal(await p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).set.cook),cook);await p.evaluate(()=>localStorage.clear());await p.close()
  }
 },
 async firstload(b,base){
  // The trays for the start are the biggest job. Each load rings when it is due.
  const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,10,50)});await setUp(p,base);await p.fill('#meals','240');await p.press('#meals','Tab');assert.equal(await text(p,'#say'),'Heat 19 trays. Keep 5 cold.');assert.match(await text(p,'#why'),/Put the first of 4 loads in at 11:00/)
  await p.evaluate(()=>beeps=0);await p.clock.runFor(9*60000);assert.equal(await p.evaluate(()=>beeps),0,'silent until the first load is due');await p.clock.runFor(2*60000);assert.equal(await text(p,'#say'),'Put 6 trays in now');assert.match(await text(p,'#why'),/load 1 of 4\. 19 trays are heated before the doors open, and 5 stay cold/);assert(await p.evaluate(()=>beeps)>=3,'it rings');await check(p,'first load')
  await p.click('[data-do=loaded]');assert.equal(await text(p,'#say'),'Heat 19 trays. Keep 5 cold.');assert.match(await text(p,'#why'),/Load 2 of 4 goes in at 11:15/);await p.evaluate(()=>beeps=0);await p.clock.runFor(12*60000);assert.equal(await p.evaluate(()=>beeps),0);await p.clock.runFor(3*60000);assert.equal(await text(p,'#say'),'Put 6 trays in now')
  // Two loads went by and nobody tapped: one answer for both.
  await p.clock.runFor(15*60000);assert.equal(await text(p,'#say'),'Are the first 18 trays in?');await p.click('[data-do=loaded]');assert.match(await text(p,'#why'),/Load 4 of 4 goes in at 11:45/)
  // The last load is missing when the doors open, so WasteLens asks what is hot.
  await p.clock.pauseAt(new Date(2027,0,8,12,0,30));await p.click('[data-do=open]');assert.equal(await text(p,'#say'),'How many trays are hot?')
 },
 async latecook(b,base){
  // Everything has to be heated. The first load goes in ten minutes late, so the last one is still in the oven at 12:00.
  const at=(h,m,s=0)=>new Date(2027,0,8,h,m,s),count=(p,c)=>p.$$eval('#trays .'+c,x=>x.length),p=await b.page(390,844);await p.clock.install({time:at(10,50)});await setUp(p,base);await p.fill('#meals','210');await p.press('#meals','Tab')
  assert.deepEqual([await count(p,'hot'),await count(p,'next')],[0,21],'nothing is hot before the first load');assert.match(await text(p,'.way.live'),/210\s*meals to heat first/)
  await p.clock.pauseAt(at(11,9));await p.evaluate(()=>beeps=0);await p.clock.runFor(60000);assert.equal(await p.evaluate(()=>beeps),0,'a load rings only once');await p.click('[data-do=loaded]');assert.match(await text(p,'#why'),/Load 2 of 4 goes in at 11:25\. The oven started late, so only 18 trays can be hot when the doors open/);assert.equal(await count(p,'oven'),6)
  await p.clock.pauseAt(at(11,20));assert.equal(await text(p,'#say'),'Heat all 21 trays','the oven is full, so nothing is asked');for(const [h,m] of [[11,25],[11,40],[11,55]]){await p.clock.pauseAt(at(h,m,30));assert.match(await text(p,'#say'),/^Put \d trays in now$/);await p.click('[data-do=loaded]')}
  await p.clock.pauseAt(at(12,0,30));assert.equal(await text(p,'#say'),'3 trays are hot at 12:10');assert.match(await text(p,'#why'),/The last load is still in the oven\. All the others are hot\. Once they are out, nobody has to tap today/);await check(p,'some are in the oven')
  await p.click('[data-do=recount]');assert.equal(await text(p,'.step output'),'18');assert.match(await text(p,'#why'),/3 trays are still in the oven\. Do not count them yet/);await p.click('[data-do=shut]');await p.click('[data-do=open]');assert.equal(await text(p,'#say'),'All trays are in');assert.match(await text(p,'#ovens'),/3 trays due 12:10/);assert.deepEqual([await count(p,'hot'),await count(p,'oven'),await count(p,'cold')],[18,3,0]);assert.equal(await p.isVisible('[data-do=undo]'),false,'there is nothing to undo yet');await p.evaluate(()=>localStorage.clear());await p.close()
  // Only two of four loads were confirmed. The page suggests those, and the time on the paper changes with the cold trays.
  const q=await b.page(390,844);await q.clock.install({time:at(10,50)});await setUp(q,base);await q.fill('#meals','240');await q.press('#meals','Tab');const paper=/if this phone stops, .* at (\d\d:\d\d)/.exec(await text(q,'.paper'))[1]
  for(const m of [0,15]){await q.clock.pauseAt(at(11,m,20));await q.click('[data-do=loaded]')}await q.clock.pauseAt(at(12,0,20));await q.click('[data-do=open]');assert.equal(await text(q,'.step output'),'12');await q.click('[data-do=shut]');assert.equal(await text(q,'#say'),'Are the doors open?');await q.click('[data-do=open]');await q.click('[data-do=open]')
  assert.equal(await text(q,'#cold'),'12');const now=/The time on your paper has changed: if this phone stops, put the cold trays in at (\d\d:\d\d), 6 at a time/.exec(await text(q,'.taps+.small'))[1];assert(now<paper,now+' is earlier than '+paper);assert.match(await text(q,'#say'),/^Heat 6 trays now$/);await q.evaluate(()=>localStorage.clear())
 },
 async newkitchen(b,base){
  // No past lunches, and the page is opened after the doors. Nothing is kept cold on purpose, so every tray goes in.
  const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,12,3)});await p.goto(base+'kitchen.html');await names(p,GROUPS(10));await p.click('form .solid');assert.equal(await text(p,'#say'),'Has lunch started?');await check(p,'has lunch started')
  await p.click('[data-do=open]');assert.equal(await text(p,'.step output'),'0');await p.click('[data-do=open]');assert.equal(await text(p,'#say'),'Heat 6 trays now');assert.match(await text(p,'#why'),/keeps nothing cold\. 16 more go in as soon as the oven has room/);await check(p,'a new kitchen starts late')
  await p.click('[data-do=in]');assert.equal(await text(p,'#say'),'The oven is full');await p.clock.runFor(16*60000);await p.click('[data-do=out]');assert.equal(await text(p,'#say'),'Heat 6 trays now');assert.equal(await text(p,'#hot'),'60');await p.evaluate(()=>localStorage.clear());await p.close()
  // Another one never touches the page during lunch. Afterwards the number of people can still be written down, on the day or later.
  const q=await b.page(390,844),log=()=>q.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).log);await q.clock.install({time:new Date(2027,0,8,10,0)});await q.goto(base+'kitchen.html');await names(q,GROUPS(10));await q.click('form .solid');await q.clock.pauseAt(new Date(2027,0,8,13,20));await q.clock.runFor(1500);assert.equal(await text(q,'#say'),'Lunch is over');await check(q,'nobody opened it')
  await q.fill('#ate','205');await q.press('#ate','Tab');assert.equal(await text(q,'#say'),'Saved. 4 more lunches to go.');assert.deepEqual((await log()).map(r=>[r.date,r.n]),[['2027-01-08',205]]);await check(q,'saved by hand')
  await q.clock.pauseAt(new Date(2027,0,11,10,0));await q.reload();await q.clock.runFor(1500);await q.clock.pauseAt(new Date(2027,0,12,9,0));await q.reload();await q.clock.runFor(1500);assert.match(await text(q,'#scene'),/How many people ate on Monday 11 January\?/);await q.fill('#owed','198');await q.press('#owed','Tab');assert.equal((await log()).at(-1).n,198)
 },
 async slips(b,base){
  const p=await b.page(390,844),day=()=>p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).day);await p.clock.install({time:new Date(2027,0,8,11,58)});await p.goto(base+'kitchen.html');await names(p,GROUPS(10));await past(p,'212, 205, 2000, 198, 216, 209, 214, 203');await p.click('form .solid')
  assert.match(await text(p,'#oops'),/Is 2,000 right\? The others are about 2\d\d\. If it is right, save again/);await past(p,'212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid');await p.fill('#meals','240');await p.press('#meals','Tab');await p.click('[data-group="2"]');await p.click('[data-do=away]')
  // Double taps: the second one never reaches what has moved under the thumb.
  await p.dblclick('[data-do=open]');assert.equal(await text(p,'#say'),'How many trays are hot?');await p.clock.runFor(800);const box=await p.locator('[data-do=planned]').boundingBox();await p.mouse.dblclick(box.x+20,box.y+20);assert.equal(await p.getAttribute('body','data-phase'),'live');assert.equal(await p.$$eval('.taps .done',x=>x.length),0)
  await p.clock.runFor(800);await p.click('[data-do=one]');await p.clock.runFor(16*60000);const cold=await text(p,'#cold');await p.dblclick('[data-do=out]');assert.equal(await text(p,'#cold'),cold,'no second tray')
  // Undo takes back what was tapped in this lunch, and not the class that was marked away before it.
  await p.clock.runFor(800);await p.click('[data-group="0"]');await p.click('.picks [data-n="22"]');for(let i=0;i<9&&await p.isVisible('[data-do=undo]');i++)await p.click('[data-do=undo]');assert.match(await text(p,'[data-group="0"]'),/usually 22/);assert.match(await text(p,'[data-group="2"]'),/away today/)
  // A number that is ten times too large is asked about.
  await p.click('[data-group="0"]');await p.fill('#count','220');await p.press('#count','Tab');assert.match(await text(p,'.sheet .answers'),/^220 in P1 <b>\? Usually it is 22\./);assert.match(await text(p,'[data-group="0"]'),/not counted/);await check(p,'an odd number');await p.fill('#count','23');await p.press('#count','Tab');assert.match(await text(p,'[data-group="0"]'),/23 ate/)
  await p.click('[data-group="1"]');await p.fill('#count','90');await p.press('#count','Tab');await p.click('.answers [data-do=n]');assert.match(await text(p,'[data-group="1"]'),/90 ate/)
  await p.click('[data-do=over]');assert.match(await text(p,'#why'),/^About \d+ people ate\. About \d+ hot meals/);await p.fill('#left','3');await p.press('#left','Tab');await p.dblclick('[data-do=save]');assert.match(await text(p,'#say'),/^Saved/);await p.click('[data-do=again]');assert.equal(await text(p,'[data-do=again]'),'This replaces what you saved today. Press again.');assert((await day()).saved)
 },
 async shortday(b,base){
  // Three hundred people come for 210 meals. The page says so, and does not call it an ordinary day.
  const p=await b.page(360,640);await p.clock.install({time:new Date(2027,0,8,11,58)});await setUp(p,base);await p.fill('#meals','240');await p.press('#meals','Tab');await check(p,'before lunch on a narrow phone');await p.fill('#meals','210');await p.press('#meals','Tab');await doors(p)
  for(let i=0;i<10;i++){await p.click(`[data-group="${i}"]`);await p.click('.picks [data-do=more]');await p.click('.picks [data-n="30"]')}await p.click('[data-do=over]');assert.match(await text(p,'#why'),/90 people got no lunch/);await p.fill('#left','0');await p.press('#left','Tab');await p.click('[data-do=save]');assert.match(await text(p,'#scene'),/90 people got no lunch\./);assert.equal(await text(p,'#say'),'Saved. Order more next Friday.');assert.doesNotMatch(await text(p,'#scene'),/Most days end like this/)
 },
 async printcard(b,base){
  // A paper count remembers that classes were away. A big kitchen gets a card that fits on the page.
  const p=await b.page(390,844);await early(p,base,new Date(2027,0,8,10,55));await p.fill('#meals','234');await p.press('#meals','Tab');assert.match(await text(p,'.rules'),/One tray is not full: it holds 4 meals\. Heat that one first/);for(const i of [3,7]){await p.click(`[data-group="${i}"]`);await p.click('[data-do=away]')}
  await p.click('[data-do=card]');assert.match(await text(p,'.card'),/Paper card for Friday 8 January[^]*Heat \d+ trays before the doors open[^]*over \d+/);await p.click('[data-do=french]');assert.match(await text(p,'.card'),/Fiche papier du vendredi 8 janvier[^]*Réchauffez \d+ bacs[^]*Après 1[23] h \d\d[^]*Bac froid 1[^]*plus de \d+/);assert.doesNotMatch(await text(p,'.card [lang=fr]'),/tray|over|cold|After/);await check(p,'French card');await p.click('[data-do=french]');await p.fill('#ate','170');await p.press('#ate','Tab');const r=await p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).log.at(-1));assert.deepEqual([r.n,r.here],[170,.8]);await p.evaluate(()=>localStorage.clear());await p.close()
  const q=await b.page(718,1000);await q.clock.install({time:new Date(2027,0,8,9,0)});await q.goto(base+'kitchen.html');await names(q,GROUPS(40));await past(q,'820, 700, 760, 690, 805, 740, 715, 700');await q.click('form .solid');await q.fill('#meals','880');await q.press('#meals','Tab');await q.click('[data-do=card]');const n=await q.$$eval('.card table',t=>t.length);assert(n>1,'more than six cold trays need a second table: '+n)
  await q.emulateMedia({media:'print'});assert(await q.$$eval('.card table',t=>t.every(x=>x.getBoundingClientRect().right<=innerWidth)),'every column is on the page')
 },
 async mistakes(b,base){
  const p=await b.page(390,844),saved=()=>p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']));await early(p,base,new Date(2027,0,8,11,58));await p.fill('#meals','240');await p.press('#meals','Tab')
  // Two quick taps on "Time a tray now" teach nothing.
  await p.dblclick('[data-do=time]');assert.equal(await p.locator('span.oops').count(),0);await p.click('[data-do=timed]');assert.match(await text(p,'span.oops'),/No tray is hot in 1 minute/);assert.equal((await saved()).set.cook,15);await p.click('[data-do=untimed]')
  // A change in the kitchen keeps the meals and the class that is away.
  await p.click('[data-group="2"]');await p.click('[data-do=away]');await p.click('[data-do=change]');await p.fill('#rows li:first-child [name=gsize]','24');await p.click('form .solid');assert.equal(await p.inputValue('#meals'),'240');assert.match(await text(p,'[data-group="2"]'),/away today/);assert.match(await text(p,'[data-group="0"]'),/usually 24/)
  await doors(p);await p.clock.runFor(60000);await p.click('[data-do=one]')
  // Any number for a group, and a lunch that runs late.
  await p.click('[data-group="0"]');await p.fill('#count','31');await p.press('#count','Enter');await p.press('#count','Tab').catch(()=>{});assert.match(await text(p,'[data-group="0"]'),/31 ate/);await p.click('[data-do=later]');assert.match(await text(p,'#closes'),/Last group at 13:25/)
  // A tray that takes twice as long as planned.
  await p.clock.runFor(32*60000+500);await p.locator('#ovens button').last().click()
  for(const i of [1,3,4,5,6,7,8,9]){await p.click(`[data-group="${i}"]`);await p.click('.picks [data-n="20"]');while(await p.isVisible('[data-do=in]'))await p.click('[data-do=in]')}
  await p.click('[data-do=over]');assert.match(await text(p,'#keep'),/A tray took 32 minutes today, not 15/);await p.check('[name=keep][value=yes]')
  // The cook counts hot and cold leftovers together: 191 people ate.
  const cold=+(await text(p,'#cold')),hot=+(await p.getAttribute('#left','placeholder')).replace('?','');if(cold){await p.fill('#left',String(hot+cold*10));await p.press('#left','Tab');assert.match(await text(p,'.fields+.small'),/Are the \d cold trays? in that number/);await check(p,'mixed leftovers');await p.click('[data-do=unmix]');assert.equal(await p.inputValue('#left'),String(hot))}
  await p.click('[data-do=save]');const s=(await saved());assert.equal(s.set.cook,32);assert.equal(s.log.at(-1).n,191);assert.equal(s.set.groups[0].size,26,'the usual size moves towards the count');assert.equal(s.set.groups[1].size,21);assert(s.set.swing>=.12)
 },
 async card(b,base){
  // No phone in the kitchen: the same plan on paper.
  const p=await b.page(390,844);await early(p,base,new Date(2027,0,8,10,55));await p.fill('#meals','240');await p.press('#meals','Tab');await p.click('[data-do=card]');assert.match(await text(p,'.card'),/Heat 19 trays before the doors open\. Keep 5 cold/);assert.equal(await p.$$eval('.card tr',r=>r.length),11);assert.equal(await p.$$eval('.card tr:nth-child(2) td',r=>r.length),6);await check(p,'paper card')
  await p.emulateMedia({media:'print'});assert.equal(await p.locator('header').isVisible(),false);assert(await p.locator('.card table').isVisible());assert.equal((await p.pdf({format:'A4'})).toString('latin1').match(/\/Type\s*\/Page[^s]/g).length,1,'the card fits on one sheet');await p.emulateMedia({media:'screen'});await p.click('[data-do=nocard]');assert.equal(await p.locator('.card').count(),0)
  // The next morning WasteLens asks how many ate, and plans with it.
  await p.click('[data-do=card]');await p.clock.pauseAt(new Date(2027,0,15,9,0));await p.reload();await p.clock.runFor(1500);assert.match(await text(p,'#scene'),/How many people ate on Friday 8 January\?/);await check(p,'the lunch before');await p.fill('#owed','187');await p.press('#owed','Tab')
  assert.doesNotMatch(await text(p,'#scene'),/How many people ate on/);assert.match(await text(p,'#records'),/Fri 8 Jan\s+187\s+typed in/);assert.match(await text(p,'#why'),/last 8 Fridays fed 187 to 221/)
  await p.click('[data-do=card]');await p.fill('#ate','205');await p.press('#ate','Tab');assert.match(await text(p,'#say'),/^Saved\./);assert.match(await text(p,'#scene'),/205 people came and 240 meals were ordered\.$/m);await check(p,'saved from paper')
 },
 async runningout(b,base){
  // Many more people than ever before, and nothing left to heat: the screen says so while something can still be done.
  const p=await b.page(1280,800);await early(p,base,new Date(2027,0,8,11,59));await p.fill('#meals','215');await p.press('#meals','Tab');await doors(p)
  for(let i=0;i<8;i++){await p.clock.runFor(6*60000);await p.click(`[data-group="${i}"]`);await p.click('[data-do=more]');await p.click('.picks [data-n="27"]');while(await p.isVisible('[data-do=in]'))await p.click('[data-do=in]')}
  assert.equal(await text(p,'#say'),'Food may run out');assert.match(await text(p,'#why'),/backup meals.*smaller portions/);assert.equal(await p.getAttribute('#call','class'),'call hot');await check(p,'running out')
 },
 async crowd(b,base){
  // Twenty classes on a phone: the instruction stays in sight while the cook scrolls to a class.
  const p=await b.page(390,844);await early(p,base,new Date(2027,0,8,11,59),Array.from({length:20},(_,i)=>'Class '+(i+1)+', 11').join('\n'));await doors(p);await p.clock.runFor(60000)
  await p.locator('[data-group="19"]').scrollIntoViewIfNeeded();const say=await p.locator('#say').boundingBox();assert(say&&say.y>=0&&say.y+say.height<=844,'the instruction left the screen');await p.click('[data-group="19"]');await check(p,'twenty classes')
 },
 async practice(b,base){
  const p=await b.page(1280,800);await p.clock.install({time:new Date(2027,0,8,20,15)});await p.goto(base+'kitchen.html');await p.click('[data-do=practise]');assert.equal(await text(p,'#say'),'Heat 15 trays. Keep 9 cold.');assert.match(await text(p,'#why'),/2 groups are away today/);assert.match(await text(p,'.rules'),/fridge/);await check(p,'practice');await p.click('[data-do=open]');let called=0,counted=0
  for(let s=0;s<90;s++){
   await p.clock.runFor(1000);const j=p.locator('.just button').first();if(await j.count())await j.click()
   const hint=p.locator('.picks .hint');if(await hint.count()){if(!counted){const at=await text(p,'#now');await p.clock.runFor(3000);assert.equal(await text(p,'#now'),at,'the clock waits for the number');await check(p,'practice count')}counted++;await hint.click()}
   if(await p.isVisible('[data-do=in]')){called++;await p.click('[data-do=in]')}if(s===30){await p.click('[data-do=undo]');await check(p,'practice during lunch')}
  }
  assert(counted>=3,'the first three groups are counted by hand: '+counted);assert(called>0);assert.match(await text(p,'#say'),/^5 trays stayed cold$/);assert.match(await text(p,'#why'),/169 people ate\. 21 hot meals are left over\. With every tray heated it would be 71\./);assert.equal(await p.evaluate(()=>localStorage.length),0,'practice saves nothing');await p.click('[data-do=leave]');assert.equal(await text(p,'#say'),'Try it before you set it up')
 },
 async proof(b,base){
  const p=await b.page(1280,800);await p.goto(base+'proof.html');await check(p,'proof');const main=await p.evaluate(()=>RESULTS.main.every),n=x=>x.toLocaleString('en')
  const words=await p.evaluate(()=>document.querySelector('main').textContent);for(const x of [n(main.lunches)+' real lunches',n(main.low.short-main.all.short),(main.live.short-main.all.short)+' more people found no meal left, among '+n(main.eaten),(100*main.live.left/main.meals).toFixed(1)+' of every 100, not '+(100*main.all.left/main.meals).toFixed(1),n(main.card.left)])assert(words.includes(x),'the page does not say '+x)
  const told=await p.evaluate(()=>RESULTS.told.every),counts=await p.$$eval('#counts tbody tr',x=>x.map(r=>[...r.cells].map(c=>c.textContent)));assert.equal(counts.length,5);assert.equal(counts[0][2],n(told.count.short-told.all.short));assert.equal(counts[2][2],n(told.live.short-told.all.short));assert(words.includes(counts[0][2]+' people get no lunch'))
  // The year chart: one line for each school year, with two dots apart on a real scale. Also on a phone.
  for(const width of [1280,390]){await p.setViewportSize({width,height:800});const rows=await p.$$eval('#years .row',x=>x.map(r=>{const at=s=>r.querySelector(s).getBoundingClientRect();return {left:at('.date').left,top:at('.date').top,scale:at('.bell').width,apart:at('.usual').left-at('.ours').left}}))
   assert.equal(rows.length,await p.evaluate(()=>Object.keys(RESULTS.main.years).length));assert(rows.every((r,i)=>r.left===rows[0].left&&r.scale>80&&r.apart>0&&(!i||r.top>rows[i-1].top)),'the year chart fell apart at '+width+': '+JSON.stringify(rows[0]))}
  await p.setViewportSize({width:1280,height:800})
  await p.click('#run');await wait(p,'#wait','seconds left',40000);await wait(p,'#found','matches the published result exactly',90000);assert.equal(await text(p,'#count'),n(main.lunches)+' lunches');assert.equal(await p.locator('#wait').innerText(),'')
  await p.fill('[name=cook]','0');await p.click('#run');assert.match(await text(p,'#found'),/Minutes to heat must be a whole number from 1 to 120/)
 },
 async offline(b,base){
  const p=await b.page(1280,800);await p.goto(base+'kitchen.html');await p.evaluate(()=>navigator.serviceWorker.ready);const saved=()=>p.evaluate(async()=>{const names=await caches.keys();return {names,files:names.length?(await (await caches.open(names[0])).keys()).length:0}});
  let kept=await saved();for(let i=0;i<100&&kept.files<19;i++){await p.waitForTimeout(200);kept=await saved()}
  const name=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/NAME='([^']+)'/)[1];assert.deepEqual(kept.names,[name]);assert(kept.files>=19,'only '+kept.files+' files are saved')
  // A network that connects and never answers must not leave the cook with an empty page.
  hang=true;const t=Date.now();await p.goto(base+'kitchen.html',{waitUntil:'domcontentloaded',timeout:20000});assert.equal(await text(p,'#say'),'Try it before you set it up');assert(Date.now()-t<15000,'too slow on a dead network');hang=false
  await p.context().setOffline(true);for(const f of ['','kitchen.html','proof.html']){await p.goto(base+f);assert((await text(p,'h1')).length>10,f+' opens offline')}
 },
 // A wrong tap must never silence the page, count a load that is not in, or tap another class.
 async goback(b,base){
  const at=(h,m,s=0)=>new Date(2027,0,8,h,m,s),p=await b.page(390,844),say=()=>text(p,'#say'),why=()=>text(p,'#why');await p.clock.install({time:at(10,50)});await setUp(p,base);await p.fill('#meals','240');await p.press('#meals','Tab')
  await p.clock.pauseAt(at(11,0,30));assert.equal(await say(),'Put 6 trays in now');assert.equal(await p.isVisible('#acts [data-do=off]'),false,'"No lunch today" does not stand beside "They are in"')
  await p.click('[data-do=off]');assert.equal(await say(),'No lunch today');assert.equal(await p.isVisible('#meals'),false);await check(p,'no lunch today');await p.reload();assert.equal(await say(),'No lunch today');await p.click('[data-do=on]');assert.equal(await say(),'Put 6 trays in now')
  await p.click('[data-do=loaded]');assert.equal(await say(),'Heat 19 trays. Keep 5 cold.');await p.click('[data-do=unload]');assert.equal(await say(),'Put 6 trays in now','a wrong tap is taken back')
  // Seven minutes after a load was due, only the cook knows when it went in.
  await p.clock.pauseAt(at(11,7));assert.equal(await text(p,'[data-do=since]'),'They are in since 11:00');assert.equal(await text(p,'[data-do=loaded]'),'They went in just now');await check(p,'a late tap')
  await p.click('[data-do=since]');assert.match(await why(),/Load 2 of 4 goes in at 11:15\.$/);await p.click('[data-do=unload]');await p.click('[data-do=loaded]');assert.match(await why(),/Load 2 of 4 goes in at 11:22\. The oven started late/);await p.click('[data-do=unload]')
  await p.clock.pauseAt(at(11,18));assert.equal(await say(),'Are the first 12 trays in?');await p.click('text=Only the first 6');assert.equal(await say(),'Put 6 trays in now');assert.match(await why(),/This is load 2 of 4/);await p.evaluate(()=>localStorage.clear());await p.close()
  // Every load was confirmed and the doors opened by themselves, but one load is not hot.
  const q=await b.page(390,844);await q.clock.install({time:at(10,50)});await setUp(q,base);await q.fill('#meals','210');await q.press('#meals','Tab');for(const m of [0,15,30,45]){await q.clock.pauseAt(at(11,m,20));await q.click('[data-do=loaded]')}
  await q.clock.pauseAt(at(12,1));assert.equal(await text(q,'#say'),'Nobody has to tap today');await q.click('[data-do=recount]');assert.equal(await text(q,'#say'),'How many trays are hot?');assert.equal(await text(q,'.step output'),'18')
  await q.click('[data-do=shut]');assert.equal(await text(q,'#say'),'Nobody has to tap today');await q.click('[data-do=recount]');await q.click('[data-do=open]');assert.equal(await text(q,'#say'),'Wait','the line decides when they go in');assert.equal(await text(q,'#cold'),'3');await q.evaluate(()=>localStorage.clear());await q.close()
  // Ten minutes more, and back. A double tap on a number counts one class, not two.
  const r=await b.page(360,640);await early(r,base,at(11,58));await r.fill('#meals','240');await r.press('#meals','Tab');await doors(r);await r.click('[data-do=later]');assert.equal(await text(r,'#closes'),'Last group at 13:25');await r.click('[data-do=sooner]');assert.equal(await text(r,'#closes'),'Last group at 13:15');assert.equal(await r.isVisible('[data-do=sooner]'),false)
  for(const i of [0,9]){await r.click(`[data-group="${i}"]`);await r.clock.runFor(750);const k=await r.locator('[data-do=n][data-n="21"]').boundingBox();await r.mouse.dblclick(k.x+k.width/2,k.y+k.height/2)}
  assert.deepEqual(await r.$$eval('.taps li.done b',x=>x.map(y=>y.textContent)),['P1 <b>','P10 <b>'],'two double taps, two classes');await r.evaluate(()=>localStorage.clear())
 },
 // A slip of the finger in any number is questioned, and a saved lunch can be corrected.
 async daily(b,base){const p=await b.page(390,844);await p.clock.install({time:new Date(2027,0,8,10,0)});await p.goto(base+'kitchen.html');await past(p,'212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid');await p.fill('#meals','220');await p.press('#meals','Tab');assert.match(await text(p,'#say'),/Heat all 22 trays/);await p.click('[data-do=change]');await p.check('[name=daily]');await check(p,'settings');await p.click('form .solid');assert.match(await text(p,'#say'),/Keep \d cold/);await p.reload();assert.match(await text(p,'#say'),/Keep \d cold/);await p.click('[data-do=change]');assert.equal(await p.isChecked('[name=daily]'),true)},
 async typo(b,base){
  const at=(d,h,m,s=0)=>new Date(2027,0,d,h,m,s),p=await b.page(390,844),log=()=>p.evaluate(()=>JSON.parse(localStorage['wastelens.kitchen.3']).log);await p.clock.install({time:at(8,10,50)});await setUp(p,base)
  await p.fill('#meals','2400');await p.press('#meals','Enter');assert.match(await text(p,'.fields .answers'),/Is 2,400 right\? Usually|Is 2,400 right\? On other days it was about \d+\./);assert.equal(await text(p,'#say'),'How many meals today?');await check(p,'a doubtful number');await p.fill('#meals','240');await p.press('#meals','Enter');assert.equal(await text(p,'#say'),'Heat 19 trays. Keep 5 cold.');assert.equal(await p.locator('.answers').count(),0)
  // The page below follows at once, also while the cursor stays in the field.
  assert.match(await text(p,'.paper'),/put all 5 cold trays in/);await p.fill('#meals','270');await p.press('#meals','Enter');const cold=/Keep (\d+) cold/.exec(await text(p,'#say'))[1];assert(+cold>5);assert.match(await text(p,'.paper'),new RegExp(`all ${cold} cold trays`))
  // Nobody opened this lunch. 2,000 people?
  await p.clock.pauseAt(at(8,13,20));await p.fill('#ate','2000');await p.press('#ate','Enter');assert.match(await text(p,'.answers'),/Is 2,000 right\? Usually it is about 212\./);assert.equal((await log()).length,8,'nothing is saved yet');await p.fill('#ate','205');await p.press('#ate','Enter');assert.equal(await p.getAttribute('body','data-phase'),'saved');assert.equal((await log()).at(-1).n,205)
  await p.clock.pauseAt(at(11,13,20));await p.reload();await p.fill('#ate','20');await p.press('#ate','Enter');assert.match(await text(p,'.answers'),/Is 20 right/);await p.click('[data-do=yes]');assert.equal((await log()).at(-1).n,20,'yes, it is right')
  // Three days later somebody sees that it was wrong.
  await p.clock.pauseAt(at(12,9,0));await p.reload();await p.click('[data-do=mend][data-date="2027-01-11"]');await p.fill('#mend','2010');await p.press('#mend','Enter');assert.match(await text(p,'td .answers'),/Is 2,010 right/);await check(p,'correcting a lunch');await p.fill('#mend','201');await p.press('#mend','Enter')
  assert.equal((await log()).find(r=>r.date==='2027-01-11').n,201);assert.equal(await p.locator('#mend').count(),0);await p.click('[data-do=mend][data-date="2027-01-11"]');await p.click('[data-do=unlog]');await p.click('[data-do=unlog]');assert.equal((await log()).length,9);assert.equal((await log()).some(r=>r.date==='2027-01-11'),false);await p.evaluate(()=>localStorage.clear());await p.close()
  // After lunch: more left over than makes sense, and far too many people without lunch.
  const q=await b.page(390,844);await q.clock.install({time:at(8,10,50)});await setUp(q,base);await q.fill('#meals','210');await q.press('#meals','Tab');for(const m of [0,15,30,45]){await q.clock.pauseAt(at(8,11,m,20));await q.click('[data-do=loaded]')}await q.clock.pauseAt(at(8,13,20))
  await q.fill('#left','190');await q.press('#left','Enter');assert.match(await text(q,'.answers'),/Is 190 right\? Then only 20 people ate, and usually it is about 212/);await q.click('[data-do=save]');assert.match(await text(q,'#oops'),/Say first whether 190 is right/);assert.equal(await q.getAttribute('body','data-phase'),'after');await q.fill('#left','19');await q.press('#left','Enter')
  await q.fill('#dry','2000');await q.press('#dry','Enter');assert.match(await text(q,'.answers'),/Did 2,000 people get no lunch/);await q.fill('#dry','0');await q.press('#dry','Enter');await q.click('[data-do=save]');assert.equal(await q.getAttribute('body','data-phase'),'saved');assert.match(await text(q,'#scene'),/191 people came/);await q.evaluate(()=>localStorage.clear())
 },
 // The real kitchen goes on while the settings or the practice are open.
 async elsewhere(b,base){
  const at=(h,m,s=0)=>new Date(2027,0,8,h,m,s),p=await b.page(390,844),say=()=>text(p,'#say');await p.clock.install({time:at(10,50)});await setUp(p,base);await p.fill('#meals','240');await p.press('#meals','Tab');await p.click('[data-do=change]');assert.equal(await say(),'Change your kitchen');await p.fill('[name=spare]','4');await p.evaluate(()=>beeps=0)
  await p.clock.pauseAt(at(11,0,30));assert.equal(await say(),'A load is due in your kitchen');assert.equal(await text(p,'#now'),'11:00','the clock goes on');assert(await p.evaluate(()=>beeps)>=3,'it rings');assert.equal(await p.inputValue('[name=spare]'),'4','what was typed stays');await p.click('[data-do=cancel]');assert.equal(await say(),'Put 6 trays in now');await p.click('[data-do=loaded]')
  await p.click('[data-do=practise]');await p.click('[data-do=open]');assert.equal(await p.getAttribute('body','data-phase'),'live');await p.clock.pauseAt(at(11,15,30));assert.equal(await say(),'A load is due in your kitchen');await check(p,'a call during the practice');await p.click('[data-do=leave]');assert.equal(await say(),'Put 6 trays in now');assert.match(await text(p,'#why'),/load 2 of 4/)
  // Fewer trays than planned on a day when all are needed: the text follows the cook.
  await p.click('[data-do=loaded]');await p.fill('#meals','210');await p.press('#meals','Tab');assert.match(await text(p,'#why'),/Nobody has to tap/);await p.click('[data-do=hotless]');await p.click('[data-do=hotless]');assert.equal(await say(),'Heat 19 trays. Keep 2 cold.');assert.match(await text(p,'#why'),/You keep 2 cold, so tap each group during lunch/);assert.doesNotMatch(await text(p,'#why'),/Nobody has to tap/);await p.evaluate(()=>localStorage.clear());await p.close()
  // A very small kitchen: one tray.
  const q=await b.page(390,844);await q.clock.install({time:at(10,50)});await q.goto(base+'kitchen.html');await q.fill('[name=tray]','30');await names(q,'A, 5\nB, 6');await past(q,'9 10 11 10 9');await q.click('form .solid');assert.equal(await text(q,'#say'),'Heat the tray');await q.evaluate(()=>localStorage.clear())
 },
 // What a tester found on 26 December: each of these went wrong once.
 async fixes(b,base){
  const KEY='wastelens.kitchen.3',at=(d,h,m,s=0)=>new Date(2027,0,d,h,m,s),store=p=>p.evaluate(k=>JSON.parse(localStorage[k]),KEY),high=p=>p.evaluate(()=>scrollY),down=p=>p.evaluate(()=>scrollTo({top:900,behavior:'instant'}))
  const under=(p,name)=>p.evaluate(n=>{const o=document.querySelector('#oops'),f=document.querySelector(`[name=${n}]`).closest('label').getBoundingClientRect(),r=o.getBoundingClientRect();return r.height>0&&r.top>=f.top&&r.top-f.bottom<90&&r.bottom<=innerHeight&&r.top>=0},name)
  const p=await b.page(360,640);await p.clock.install({time:at(8,10,50)});await p.goto(base+'kitchen.html')
  // The reason stands beside the wrong field, not at the end of the form.
  for(const [name,value,why] of [['tray','0',/from 1 to 500/],['cook','',/from 1 to 240/],['oven','99',/from 1 to 60/],['open','',/when the doors open/],['close','',/when the last group is served/]]){
   const f=p.locator(`[name=${name}]`),was=await f.inputValue();await f.fill(value);await p.click('form .solid');assert.match(await text(p,'#oops'),why);assert(await under(p,name),name+': the reason is not beside the field');await f.fill(was)}
  await check(p,'a wrong field');for(const d of await p.$$('[name=days]:checked'))await d.uncheck();await p.click('form .solid');assert.match(await text(p,'#oops'),/at least one day/);for(const d of [1,2,3,4,5])await p.check(`[name=days][value="${d}"]`)
  // A list that cannot be read, then one that can: the old message goes away. A new group gets a name that is free.
  await names(p,'Reds\nBlues, 20');assert.match(await text(p,'#oops'),/Write "Reds"/);await names(p,GROUPS(10));assert.doesNotMatch(await text(p,'#scene'),/Write "Reds"/);await p.fill('#rows li:nth-child(3) [name=gname]','Class 11');await p.click('[data-do=addgroup]');assert.equal(await p.inputValue('#rows li:last-child [name=gname]'),'Class 12')
  await p.click('#rows li:last-child [data-do=ungroup]');await past(p,'212, 205, 221, 198, 216, 209, 214, 203');await p.click('form .solid')
  // Every button that changes the page shows the new instruction.
  assert.equal(await high(p),0,'after saving');for(const [go,back] of [['change','cancel'],['practise','leave'],['off','on']]){await p.clock.runFor(800);await down(p);await p.click(`[data-do=${go}]`);assert.equal(await high(p),0,go);await p.clock.runFor(800);await p.click(`[data-do=${back}]`);assert.equal(await high(p),0,back)}
  // A class that is away stays away when only its name is corrected, and so does "No lunch today".
  await p.click('[data-group="2"]');await p.click('[data-do=away]');await p.click('[data-do=change]');await p.fill('#rows li:nth-child(3) [name=gname]','Class 3b');await p.click('form .solid');assert.match(await text(p,'[data-group="2"]'),/Class 3b\s*away today/)
  await p.click('[data-do=off]');await p.click('[data-do=change]');await p.fill('[name=spare]','4');await p.click('form .solid');assert.equal(await text(p,'#say'),'No lunch today');await p.click('[data-do=on]')
  // The school counted this morning: fewer trays go in, and an empty box brings the old plan back.
  const cold=async()=>+(/Keep (\d+) cold/.exec(await text(p,'#say'))?.[1]??0);await p.fill('#meals','230');await p.press('#meals','Tab');const before=await cold();await p.fill('#expect','150');await p.press('#expect','Tab');assert.match(await text(p,'#why'),/The school expects 150 today/);assert(await cold()>before,'a low count keeps more trays cold')
  await check(p,'a morning count');await p.fill('#expect','900');await p.press('#expect','Tab');assert.match(await text(p,'.answers'),/Is 900 right\?/);await p.fill('#expect','');await p.press('#expect','Tab');assert.equal(await cold(),before);await p.fill('#expect','150');await p.press('#expect','Tab');assert.equal((await store(p)).day.expect,150)
  // Every group is away: no food for nobody.
  for(let i=0;i<10;i++)if(i!==2){await p.click(`[data-group="${i}"]`);await p.click('[data-do=away]')}assert.equal(await text(p,'#say'),'Is there no lunch today?');await check(p,'all groups away');await p.evaluate(()=>localStorage.clear());await p.close()
  // A call for three trays that grew to more while they went in: the cook can say how many really are in.
  const q=await b.page(390,844);await q.clock.install({time:at(8,10,50)});await setUp(q,base);const s=await store(q);s.day={date:'2027-01-08',meals:240,open:720,checked:763,base:0,cold:4,hot:null,owed:null,since:650,events:[[728,21],[735,22],[742,24],[749,19],[756,19]].map(([t,n],i)=>({t,k:'ate',i,n})).concat({t:762,k:'call',n:3},{t:763,k:'ate',i:5,n:22})}
  await q.evaluate(([k,v])=>{localStorage[k]=v},[KEY,JSON.stringify(s)]);await q.clock.pauseAt(at(8,12,44));await q.reload();await q.clock.runFor(1100);assert.equal(await text(q,'#say'),'Heat 4 trays now');assert.match(await text(q,'#acts'),/Only 3 are in/);await check(q,'a call that grew')
  await q.click('#acts button:has-text("Only 3 are in")');let day=(await store(q)).day;assert.equal(day.events.findLast(e=>e.k==='in').n,3)
  // No tray is hot a minute after it went in.
  await q.click('#ovens button');assert.match(await text(q,'#ovens'),/Tap again if it is/);assert(!(await store(q)).day.events.some(e=>e.k==='out'))
  // The second tap of a double tap on a class does not press "Fewer" in the box that has just opened.
  await q.click('[data-group="7"]');const first=await text(q,'.picks [data-n]');await q.evaluate(()=>document.querySelector('.picks [data-do=less]').click());assert.equal(await text(q,'.picks [data-n]'),first);await q.clock.runFor(800);await q.click('.picks [data-do=less]');assert.notEqual(await text(q,'.picks [data-n]'),first);await q.evaluate(()=>localStorage.clear());await q.close()
  // Taps and leftovers that cannot both be right.
  const t=await b.page(390,844);await early(t,base,at(8,11,58));await t.fill('#meals','210');await t.press('#meals','Tab');await doors(t);for(let i=0;i<10;i++){await t.click(`[data-group="${i}"]`);await t.click('.picks [data-n="21"]')}
  await t.click('[data-do=over]');await t.fill('#left','40');await t.press('#left','Tab');assert.match(await text(t,'.answers'),/Is 40 right\? You tapped 210 people, but then only 170 meals are gone/);await t.fill('#left','3');await t.press('#left','Tab');assert.equal(await t.locator('.answers').count(),0);await t.evaluate(()=>localStorage.clear());await t.close()
  // Setting up on a Saturday: the form asks about Mondays, and there is lunch today all the same.
  const w=await b.page(1280,800);await w.clock.install({time:at(9,10,50)});await w.goto(base+'kitchen.html');assert.match(await text(w,'.weeks legend'),/on your last Mondays/);assert(await w.isChecked('[name=days][value="6"]'));assert(!await w.isChecked('[name=days][value="0"]'));await names(w,GROUPS(10));await past(w,'212, 205, 221, 198, 216, 209, 214, 203');await w.check('[name=daily]');await w.click('form .solid')
  assert.match(await text(w,'#say'),/^Heat \d+ trays/);await w.fill('#meals','220');await w.press('#meals','Tab');assert.match(await text(w,'#why'),/can still go in once you see how many come/,'fewer trays than people ever came is explained')
 },
 async phones(b,base){
  for(const w of [320,375,768])for(const f of ['index.html','index.html#play','kitchen.html','proof.html']){const p=await b.page(w,760);await p.goto(base+f);await check(p,f+' at '+w);await p.close()}
 },
 async file(b){const p=await b.page(1280,800);await p.goto('file:///'+path.join(root,'index.html').replace(/\\/g,'/'));assert.match(await text(p,'#say'),/13 trays hot/);await p.goto('file:///'+path.join(root,'proof.html').replace(/\\/g,'/'));await p.click('#run');await p.waitForFunction(()=>parseInt(document.querySelector('#count').textContent.replace(',',''))>500,null,{timeout:20000})}
}
server.listen(0,async()=>{
 const browser=await chromium.launch({channel:'chrome'}),base='http://localhost:'+server.address().port+'/'
 const run=async([name,part])=>{
  const c=await browser.newContext({acceptDownloads:true}),b={page:async(width,height)=>{const p=await c.newPage();await p.setViewportSize({width,height});p.setDefaultTimeout(8000);await p.addInitScript(SPEAKER);p.on('pageerror',e=>problems.push(name+': '+e.message));p.on('console',m=>m.type()==='error'&&name!=='offline'&&problems.push(name+': '+m.text()));calm(p);return p}}
  try{await part(b,base);console.log('ok',name)}catch(e){problems.push(name+': '+(e.stack||e.message).split('\n').slice(0,3).join(' ').slice(0,700)+' @'+((e.stack||'').match(/screen-test\.cjs:(\d+)/)||[])[1])}await c.close()
 }
 // The dead network in "offline" would stop the others, so it goes last, alone.
 const list=Object.entries(parts).filter(([n])=>!only.length||only.includes(n));await Promise.all(list.filter(([n])=>n!=='offline').map(run));for(const x of list.filter(([n])=>n==='offline'))await run(x)
 await browser.close();server.closeAllConnections?.();server.close();if(problems.length){console.log(problems.join('\n'));process.exitCode=1}else console.log('screens ok')
})
