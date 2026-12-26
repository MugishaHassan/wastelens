'use strict'
// My kitchen's logic: a usual day, a quiet day, calls nobody answers, forgotten taps, a slow oven, a phone that sleeps, a new kitchen.
const assert=require('assert'),Kitchen=require('../kitchen-core.js'),Live=require('../live.js')
const set={tray:10,cook:15,oven:3,open:720,close:795,groups:Array.from({length:10},(_,i)=>({name:'Class '+(i+1),size:22}))}
const date='2026-12-25',typed=Kitchen.backdate([212,205,221,198,216,209,214,203],date),log=typed.map(r=>({...r,tapped:r.n,missed:0}))
assert.equal(log.length,8);assert.equal(log[7].date,'2026-12-18');assert.deepEqual(Live.recent(log,date).map(r=>r.n),[212,205,221,198,216,209,214,203])
// A cook who does what the panel says, some minutes after the call. ate(i): how many of group i eat, null when tapped but not counted, undefined when nobody taps.
function lunch({meals=240,ate,slow=0,tapOut=true,answer=2,s=set,l=log,asleep=()=>false,says}){
 const day={date,meals,open:s.open,events:[],...says==null?{}:{slow:says}},p=Kitchen.plan(s,l,day);day.cold=p.cold;let i=0,calls=0,up=0
 for(let now=s.open;now<s.close;now+=.5){
  while(i<s.groups.length&&now>=s.open+(i+1)*(s.close-s.open-4)/s.groups.length){const n=ate(i);if(n!==undefined)day.events.push({t:now,k:'ate',i,n});i++}
  if(asleep(now))continue
  Kitchen.model(s,l,day,now).loads.forEach((x,j)=>{if(tapOut&&x.out==null&&now>=x.from+s.cook+slow)day.events.push({t:now,k:'out',i:j})})
  const c=Kitchen.due(s,l,day,now);day.checked=now;if(c){day.events.push(c);up=now}
  const m=Kitchen.model(s,l,day,now)
  if(m.up){assert(m.call.n>0||m.call.say==='late','a call stays on the screen until it is answered');if(m.call.n&&now>=up+answer){assert(m.cold>=m.call.n);assert(m.oven.length+m.call.n<=s.oven,'never more trays than the oven takes');day.events.push({t:now,k:'in',n:m.call.n});calls+=m.call.n}}
 }
 return {plan:p,day,end:Kitchen.model(s,l,day,s.close),calls,done:Kitchen.finish(s,l,day)}
}
const usual=lunch({ate:()=>21});assert(usual.plan.cold>0);assert(usual.end.cooked>=210,'a usual day is fed');assert(usual.end.cooked<240,'and one tray at least stays cold')
const quiet=lunch({ate:()=>14});assert.equal(quiet.calls,0,'a quiet day needs no extra tray');assert(quiet.end.cooked<=200)
for(const answer of [0,2,4])assert.equal(lunch({ate:()=>24,answer}).end.cooked,240,'a full house gets every tray, even if the cook takes '+answer+' minutes')
assert.equal(lunch({ate:()=>24,asleep:t=>t>740&&t<752}).end.cooked,240,'a phone that slept through a call still makes it')
const tapped=lunch({ate:()=>null});assert(tapped.end.cooked>=220,'tapped but never counted: a usual crowd is fed');assert.equal(tapped.done.guessed.length,10);assert.equal(tapped.done.row.n,220)
const silent=lunch({ate:()=>undefined});assert(silent.end.cooked>=220,'if nobody taps, a usual crowd is assumed and fed: '+silent.end.cooked);assert(silent.end.late.length>5);assert.equal(silent.done.row.n,220,'forgotten taps do not make next week look quiet')
const four=lunch({ate:i=>i<4?22:undefined});assert.equal(four.done.row.n,220);assert.equal(four.done.guessed.length,6)
const noOut=lunch({ate:()=>24,tapOut:false});assert.equal(noOut.end.cooked,240,'forgetting to tap a tray out does not block the oven')
{const all={date,meals:240,open:720,cold:0,events:set.groups.map((g,i)=>({t:721+i,k:'ate',i,n:22}))};assert.equal(Kitchen.finish(set,log,all).left,20)
 const inOven={...all,cold:3,events:[{t:721,k:'in',n:3},...all.events]};assert.equal(Kitchen.finish(set,log,inOven).left,20,'trays that were never tapped out still count as left over')
 assert.equal(Kitchen.finish(set,log,{...all,left:40}).ate,200);assert.equal(Kitchen.finish(set,log,{...all,left:40,dry:3}).row.n,203)}
const slow=lunch({ate:()=>24,slow:6,says:true});assert.equal(slow.end.k.cook,21,'a slow tray is learned');
// Six minutes late can also be a late tap. Until somebody says which, five of them count. After "I tapped late", none.
{const ask=lunch({ate:()=>24,slow:6}),quick=lunch({ate:()=>24,slow:6,says:false}),bit=lunch({ate:()=>24,slow:4});assert(ask.end.doubt);assert.equal(ask.end.k.cook,20);assert(!quick.end.doubt);assert.equal(quick.end.k.cook,15);assert(!bit.end.doubt);assert.equal(bit.end.k.cook,19,'a few minutes are learned without asking')}
assert.equal(slow.done.cook,21);assert(slow.end.cooked>=220)
const fresh=lunch({ate:()=>12,l:log.slice(0,4)});assert.equal(fresh.plan.cold,0,'with 4 past lunches nothing is held back');assert.equal(fresh.end.cooked,240)
const longCook=lunch({ate:()=>21,s:{...set,cook:70}});assert.equal(longCook.plan.cold,0,'a tray slower than lunch is never held back')
const away={date,meals:240,events:[{t:0,k:'away',i:0},{t:0,k:'away',i:1}]};assert(Kitchen.plan(set,log,away).cold>Kitchen.plan(set,log,{...away,events:[]}).cold,'two classes away: hold more back')
const odd=lunch({meals:243,ate:()=>24});assert.equal(odd.end.cooked,243)
for(const meals of [1,9,40,190,1000])for(const tray of [1,10,100]){const p=Kitchen.plan({...set,tray},log,{date,meals,events:[]});assert(p.first>0&&p.first+p.cold*tray===meals&&p.cold>=0,`plan ${meals}/${tray}`)}
assert.equal(Kitchen.plan(set,log,{date,meals:240,events:[]}).start(19),720-7*15,'19 trays, three at a time, 15 minutes each')
// "Not now" holds for three minutes, or until the next group has eaten. Then WasteLens asks again.
{const d={...usual.day,events:[],checked:720};let t=720;while(!Kitchen.due(set,log,d,t)&&t<790){const i=Math.floor((t-720)/7.1);if(i&&d.events.length<i)d.events.push({t,k:'ate',i:i-1,n:24});t++}
 d.events.push(Kitchen.due(set,log,d,t));assert(Kitchen.model(set,log,d,t+9).call.n,'still up nine minutes later');d.events.push({t,k:'no'});assert.equal(Kitchen.model(set,log,d,t+1).call.n,0);assert.equal(Kitchen.due(set,log,d,t+1),null);assert.equal(Kitchen.due(set,log,d,t+2.9),null);assert.equal(Kitchen.due(set,log,d,t+Kitchen.AGAIN)?.k,'call','asks again');d.events.push({t:t+1,k:'ate',i:9,n:24});assert(Kitchen.model(set,log,d,t+2).call.n)}
assert.deepEqual(Kitchen.readGroups('Class 1, 22\n\n Red table ; 8\nP5: 31').groups,[{name:'Class 1',size:22},{name:'Red table',size:8},{name:'P5',size:31}]);{const set={open:720,close:795,tray:10,cook:15,oven:6,spare:3,groups:Array.from({length:10},(_,i)=>({name:'P'+i,size:22}))},day={date:'2027-01-08',meals:210,open:720,cold:0,events:[]};assert.deepEqual([Kitchen.finish(set,[],day).dry,Kitchen.finish(set,[],{...day,left:9}).row.n],[0,201],'nobody goes without on a guess');day.events=set.groups.map((g,i)=>({t:730+i,k:'ate',i,n:22}));assert.deepEqual([Kitchen.finish(set,[],day).dry,Kitchen.finish(set,[],day).row.n],[10,220],'counted: ten too many came')}assert.equal(Kitchen.readGroups('Small ones 28\nClass 2, 22').fixed,'Small ones, 28\nClass 2, 22');assert.equal(Kitchen.readGroups('Class 1\nClass 2').line,'Class 1');assert.equal(Kitchen.readGroups('Class 1').line,'Class 1','a name that ends in a number is not a count');assert.equal(Kitchen.readGroups('Class 1, 0').line,'Class 1, 0')
// Numbers the way people type them.
for(const [text,want] of [['212, 205, 221',[212,205,221]],['212 205  221',[212,205,221]],['212,205,221',[212,205,221]],['1,050, 1,020, 990',[1050,1020,990]],['1,050 990',[1050,990]],['212,205 221',[212,205,221]],['1050;990',[1050,990]],['212\n205',[212,205]],['198, 205, 5, 212',[198,205,5,212]],['1,050,1,020,990',null],['212, abc',null],['212.5 200',null],['-3 200',null]])assert.deepEqual(Kitchen.readCounts(text),want,text)
// Somebody who comes late: three trays at a time, 15 minutes each.
{const p=Kitchen.plan(set,log,{date,meals:240,events:[]});assert.equal(p.hotBy(615,720),21);assert.equal(p.hotBy(690,720),6);assert.equal(p.hotBy(710,720),0);assert.equal(p.hotBy(740,720),0)}
// What happened to the trays that stayed cold is kept, and added up.
{const day={date,meals:240,open:720,cold:3,fate:'given',events:set.groups.map((g,i)=>({t:721+i,k:'ate',i,n:20}))},r=Kitchen.finish(set,log,day).row;assert.equal(r.kept,30);assert.equal(r.fate,'given');assert.equal(Kitchen.finish(set,log,{...day,cold:0}).row.fate,undefined,'no cold trays, no answer')
 assert.deepEqual(Kitchen.fates([r,{...r,fate:'later'},{...r,fate:undefined},{date,n:5}]),{kept:90,later:30,given:30,thrown:0,unknown:30});assert.match(Kitchen.csv([r]),/2026-12-25,240,200,10,3,given away\r\n$/)}
assert.match(Kitchen.csv([{date,meals:240,n:211,left:9,cold:2}]),/2026-12-25,240,211,9,2/)
// If the phone stops: one minute for all cold trays, early enough for the busiest of the recent lunches.
{const day={date,meals:240,events:[],cold:3},t=Kitchen.alone(set,log,day);assert(t>=720&&t+set.cook<=set.close,'the trays can still be hot: '+t);assert.equal(Kitchen.alone(set,log,{...day,cold:0}),null);assert(Kitchen.alone(set,log,{...day,cold:9})<=t,'more trays start no later');assert.equal(Kitchen.alone(set,[],day),null)}
// Meals that nobody taps. The cook counts what is left over, and after three such lunches the taps are corrected.
{const day=(left,skip=0)=>({date,meals:240,open:720,cold:0,left,events:set.groups.slice(skip).map((g,i)=>({t:721+i,k:'ate',i:i+skip,n:20}))}),row=(...a)=>Kitchen.finish(set,typed,day(...a)).row
 assert.deepEqual([row(34).tapped,row(34).missed,row(34).n],[200,6,206]);assert.equal(row(null).tapped,undefined,'nobody counted the leftovers');assert.equal(row(34,2).tapped,undefined,'two groups were not counted')
 assert.equal(Kitchen.learned(typed),null);assert.equal(Kitchen.model(set,typed,day(null),730).k.lost,Live.RULE.lost,'careful until it knows');const twice=[{...row(34),date:'2026-12-04'},{...row(34),date:'2026-12-11'}];assert.equal(Kitchen.learned(twice),null)
 const known=[...typed.slice(0,5),...twice,{...row(34),date:'2026-12-18'}];assert.equal(Kitchen.learned(known),.03);assert.equal(Kitchen.finish(set,known,day(null)).ate,206,'the next lunch is corrected without counting');assert.equal(Kitchen.learned(known.map(r=>({...r,tapped:200,missed:-9}))),0);assert.equal(Kitchen.learned(known.map(r=>({...r,tapped:200,missed:99}))),.15)
 // 230 meals go, 210 are tapped. A kitchen that knows this feeds everybody, and one that does not know it yet stays close.
 const lossy=typed.map(r=>({...r,tapped:210,missed:20})),knows=lunch({ate:()=>21,l:lossy}),careful=lunch({ate:()=>21,l:typed}),sure=lunch({ate:()=>21});assert(knows.end.cooked>=230,'knows: '+knows.end.cooked);assert(careful.end.cooked>=sure.end.cooked,'a careful start never heats less')}
// The size of a group moves a third of the way to what was counted, and only for groups that were counted.
{const day={date,meals:240,open:720,cold:0,events:[{t:721,k:'ate',i:0,n:28},{t:722,k:'ate',i:1,n:null},{t:723,k:'away',i:2},{t:724,k:'ate',i:3,n:14},{t:725,k:'ate',i:4,n:20}]},s={...set,groups:set.groups.map(g=>({...g,size:22}))},x=Kitchen.sizes(s,day)
 assert.deepEqual(x.groups.map(g=>g.size).slice(0,5),[24,22,22,19,21]);assert(x.swing>Live.RULE.vary&&x.swing<=.4,'uneven groups make it careful: '+x.swing);assert.deepEqual(Kitchen.sizes(s,{...day,events:[]}).groups,s.groups,'nothing counted, nothing learned')
 let calm={...s};for(let i=0;i<9;i++)calm={...calm,...Kitchen.sizes(calm,{...day,events:s.groups.map((g,i)=>({t:721+i,k:'ate',i,n:20}))})};assert.equal(calm.swing,Live.RULE.vary,'even groups make it calm again')}
// Cold trays that were counted as hot ones. WasteLens asks, and learns nothing until it knows.
{const day={date,meals:240,open:720,cold:3,left:40,events:set.groups.map((g,i)=>({t:721+i,k:'ate',i,n:20}))},r=Kitchen.finish(set,log,day);assert(r.mixed);assert.equal(r.row.missed,undefined)
 const fixed=Kitchen.finish(set,log,{...day,left:10});assert(!fixed.mixed);assert.equal(fixed.row.missed,0);assert(!Kitchen.finish(set,log,{...day,sure:true}).mixed)}
// A changed kitchen keeps today's meals, and the groups that are away.
{const was={date,meals:240,since:600,events:[{t:601,k:'away',i:3}],hot:20,loaded:1},to={...set,groups:[{name:'New',size:9},...set.groups]},m=Kitchen.move(was,set,to);assert.equal(m.meals,240);assert.equal(m.hot,null);assert.deepEqual(Kitchen.progress(to,m.events).map(g=>g.state).slice(3,6),['todo','away','todo'])}
// The trays for the start go in load after load, and each load has its own minute.
{const s={...set,oven:3,cook:15},day={date,meals:240,events:[],cold:5,since:500},at=t=>Kitchen.firstLoads(s,log,day,t),a=at(614);assert.equal(a.hot,19);assert.equal(a.count,7);assert.equal(a.start,720-7*15);assert.equal(a.asked,0);assert.equal(at(615).asked,1);assert.equal(at(615).trays,3);assert.equal(at(630).asked,2);assert.equal(at(719).asked,7)
 const late=Kitchen.firstLoads(s,log,{...day,since:690},690);assert(late.behind);assert.equal(late.can,6,'two loads of three can still be hot')}
// The paper card. Reading it line by line puts a tray in no later than the phone does when the groups come evenly, and never on a quiet day.
{const day={date,meals:240,events:[],cold:5},even={...set,swing:Live.RULE.vary},c=Kitchen.card(even,typed,day);assert.equal(c.rows.length,10);assert.equal(c.first,190);for(const r of c.rows)r.limits.forEach((x,j)=>assert(x==null||!j||r.limits[j-1]==null||x>=r.limits[j-1],'the second tray never goes in before the first'))
 const read=n=>{let eaten=0,trays=0;for(const r of c.rows){eaten+=n;while(trays<5&&r.limits[trays]!=null&&eaten>r.limits[trays])trays++}return trays};assert.equal(read(15),0,'a quiet day');assert(190+10*read(23)>=230,'a full day is fed: '+read(23));assert(read(21)<=read(23))
 assert.deepEqual(Kitchen.card(set,typed,{...day,cold:0}).rows,[]);assert.deepEqual(Kitchen.card(set,[],{...day,cold:3}).rows,[],'no card without past lunches');assert.equal(c.start,0)
 const few={...set,cook:45,groups:set.groups.slice(0,3).map(g=>({...g,size:70}))};assert.equal(Kitchen.card(few,typed,{...day,cold:3}).start,3,'a slow oven and three big groups: nobody could decide in time')}
// A load that goes in late makes the next ones late, and says how many trays can still be hot at 12:00.
{const s={...set,oven:6},day={date,meals:220,events:[],cold:0,since:500},at=(t,more)=>Kitchen.firstLoads(s,log,{...day,...more},t),a=at(660);assert.deepEqual([a.hot,a.count,a.start,a.asked,a.can],[22,4,660,1,22]);assert.equal(at(660.5).can,22,'half a minute does not matter')
 const b=at(675,{loaded:1,loadedAt:670});assert.deepEqual([b.asked,b.put,b.next,b.baking,b.can],[1,1,685,6,18],'the oven is still full at 11:15');assert.equal(at(685,{loaded:1,loadedAt:670}).asked,2);assert.equal(at(685,{loaded:1,loadedAt:670}).baking,0)
 const c=at(719,{loaded:4,loadedAt:716});assert.deepEqual([c.put,c.done,c.baking,c.can],[4,22,4,18],'the last load is in the oven, not hot');assert.equal(at(720,{loaded:2,loadedAt:675}).can,12)}
// A new kitchen that starts late: every cold tray goes in, as many at a time as the oven takes, until it is too late.
{const s={...set,oven:6},day={date,meals:220,open:720,cold:22,events:[]},at=(t,events=[])=>Kitchen.model(s,[],{...day,events},t);let m=at(720);assert.deepEqual([m.call.say,m.call.n,m.cold],['start',6,22]);assert.deepEqual(Kitchen.due(s,[],day,720),{t:720,k:'call',n:6})
 m=at(722,[{t:721,k:'in',n:6}]);assert.deepEqual([m.call.say,m.call.n,m.cold],['wait',0,16],'the oven is full');m=at(737,[{t:721,k:'in',n:6},...[0,1,2,3,4,5].map(i=>({t:736,k:'out',i}))]);assert.equal(m.call.n,6);assert.equal(m.ready,60)
 assert.equal(at(722,[{t:720,k:'call',n:6},{t:721,k:'no'}]).call.no,true,'not now is heard');assert.equal(at(782).call.say,'late');assert.equal(Kitchen.model(s,[],{...day,cold:0},730).call.say,'none')}
// Groups that are away: the count from a paper card is scaled like any other, and a plan for a full day stays full.
{const away=[{t:0,k:'away',i:3},{t:0,k:'away',i:7}];assert.equal(Kitchen.present(set,away),.8);assert.equal(Kitchen.present(set,[]),undefined)
 const card=typed.slice(0,6).concat([{date:'2026-12-11',n:170,meals:220,typed:true,here:.8},{date:'2026-12-18',n:170,meals:220,typed:true,here:.8}]),flat=card.map(({here,...r})=>r),day={date,meals:220,events:[]};assert(Kitchen.plan(set,card,day).cold<Kitchen.plan(set,flat,day).cold,'two small days with classes away do not shrink the school')}
{const d=lunch({ate:()=>30});assert.equal(d.done.row.dry??0,d.done.dry);assert(Kitchen.odd(220,22));assert(!Kitchen.odd(30,22));assert(!Kitchen.odd(16,5));assert(Kitchen.odd(2000,205))
 const day={date,meals:240,events:[],since:500,loaded:2,loadedAt:690};assert.equal(Kitchen.move(day,set,{...set,open:730}).loaded,2,'a new opening time does not empty the oven');assert.equal(Kitchen.move(day,set,{...set,oven:6}).loaded,undefined)}
console.log('kitchen ok: usual held',usual.plan.cold,'heated',usual.calls,'| quiet kept',quiet.end.cold,'| tapped only cooked',tapped.end.cooked,'| silent cooked',silent.end.cooked,'| slow oven learned',slow.end.k.cook)
