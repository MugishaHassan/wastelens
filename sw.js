'use strict'
// Keeps WasteLens working without a connection. A new file is used if it comes within a second and a half, otherwise the saved one.
const NAME='wastelens-10',FILES=['./','index.html','kitchen.html','proof.html','style.css','live.js','line.js','trial.js','stage.js','watch.js','kitchen-core.js','kitchen.js','proof.js','data/replay.js','data/results.js','data/nantes.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png']
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES)))})
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('wastelens-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>clients.claim())))
addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return
 const fresh=fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(NAME).then(c=>c.put(e.request,copy))}return r}),late=new Promise((_,no)=>setTimeout(no,1500))
 e.respondWith(Promise.race([fresh,late]).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||fresh)))
 e.waitUntil(fresh.catch(()=>{}))
})
