const version='stage71-hardcovers', assets=[
 "assets/icons/apple-touch-icon.png",
 "assets/icons/icon-192.png",
 "assets/icons/icon-512.png",
 "css/base.css",
 "css/reader.css",
 "css/settings.css",
 "index.html",
 "js/app.js",
 "js/backup.js",
 "js/db.js",
 "js/gestures.js",
 "js/importer.js",
 "js/pagination.js",
 "js/pwa.js",
 "js/reader.js",
 "js/settings.js",
 "manifest.webmanifest",
 "parsers/epub.js",
 "parsers/pdf.js",
 "vendor/dexie.min.js",
 "vendor/jszip.min.js",
 "vendor/mammoth.browser.min.js",
 "vendor/pdf.min.mjs",
 "vendor/pdf.worker.min.mjs",
 "workers/import-worker.js"
]
assets.push('js/review.js','js/review-config.js','js/ink.js',"js/words.js",...Array.from("abcdefghijklmnopqrstuvwxyz",c=>"dict/"+c+".json"))
assets.push('css/stickers.css',...['rest','cassette','star','smile'].map(name=>'assets/stickers/'+name+'.png'))
assets.push(...['reading','sleeping','heart','guitar'].map(name=>'assets/stickers/'+name+'.png'))
const prefix='gle:'+self.registration.scope+':', key=prefix+version
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets.map(a=>new Request(a,{cache:'reload'})))))
self.onmessage=e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())}
self.onactivate=e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==key)await caches.delete(name)
 await clients.claim()
})())
self.onfetch=e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
 const c=await caches.open(key)
 return await c.match(e.request.mode==='navigate'?'index.html':e.request)||fetch(e.request)
 })())
}
