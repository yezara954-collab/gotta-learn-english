export async function init(){
 const status=document.querySelector('#offline'),btn=document.querySelector('#update')
 try{
 const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
 let updating=false
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)location.reload()})
 function watch(){
 const worker=reg.installing
 if(reg.waiting&&navigator.serviceWorker.controller)btn.hidden=false
 if(worker)worker.onstatechange=()=>{
 if(worker.state==='installed'&&navigator.serviceWorker.controller)btn.hidden=false
 if(worker.state==='redundant')status.textContent='缓存未完成，请联网重新打开。'
 }
 }
 reg.onupdatefound=watch
 watch()
 btn.onclick=()=>{updating=true;reg.waiting?.postMessage('activate')}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})})
 reg.update().catch(()=>{})
 await navigator.serviceWorker.ready
 status.textContent='可离线使用'
 }catch{status.textContent='离线缓存不可用，请使用 HTTPS 并联网重试。'}
}
