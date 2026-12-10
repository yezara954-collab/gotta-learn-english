import {db} from './db.js'
export const prefs={font:22,direction:'x'}
const fonts=document.querySelectorAll('.font')
const direction=document.querySelector('#direction')
function apply(){
 for(const el of fonts)el.value=prefs.font
 direction.value=prefs.direction
 document.documentElement.style.setProperty('--size',prefs.font+'px')
 document.dispatchEvent(new Event('typesize'))
}
export async function loadSettings(){
 const saved=await db.settings.get('reading')
 prefs.font=[18,22,26].includes(saved?.font)?saved.font:22
 prefs.direction=saved?.direction==='y'?'y':'x'
 apply()
}
for(const el of [...fonts,direction])el.onchange=()=>{
 if(el===direction)prefs.direction=el.value
 else {prefs.font=Number(el.value);apply()}
 db.settings.put({key:'reading',time:Date.now(),...prefs}).catch(()=>alert('阅读偏好保存失败'))
}
