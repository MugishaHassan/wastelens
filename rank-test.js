'use strict'
// Freeze the five highest averages at each cutoff. Only count waste measured later.
function rankHistory(records,stream,engine){
 const blocks=[]
 for(let i=records.length-20;i>=20 && blocks.length<6;i-=20){
  const rank=engine.menus(records.slice(0,i),stream)
  const later=records.slice(i,i+20)
  const ids=rank.slice(0,5).map(r=>r.menu)
  const high=engine.metric(later.filter(r=>ids.includes(r.menu)),stream)
  const rest=engine.metric(later.filter(r=>!ids.includes(r.menu)),stream)
  const usable=rank.length>5&&high.count>0&&rest.count>0
  blocks.unshift({from:later[0].date,through:later[19].date,ids,high,rest,usable,prior:i})
 }
 return blocks
}
if(typeof module!=='undefined')module.exports=rankHistory
