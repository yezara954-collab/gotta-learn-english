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
for(const el of [fonts[0],direction])el.onchange=()=>{
 if(el===direction)prefs.direction=el.value
 else {prefs.font=Number(el.value);apply()}
 db.settings.put({key:'reading',time:Date.now(),...prefs}).catch(()=>alert('阅读偏好保存失败'))
}

export async function lockFont(book){
 const font=book.font||prefs.font
 if(!book.font)await db.books.update(book.id,{font})
 function display(value){
  document.documentElement.style.setProperty('--size',value+'px')
  fonts[1].value=value
  document.querySelector('#layerLabel').textContent='当前批注属于：'+value+' 字号'
 }
 display(font)
 fonts[1].onchange=async()=>{
  const value=Number(fonts[1].value)
  if(!confirm('修改字号会导致已有手写批注错位。新字号使用独立批注层，切回原字号即可看到原批注。继续？'))return display(book.font)
  await db.books.update(book.id,{font:value})
  display(value)
  document.dispatchEvent(new CustomEvent('bookfont',{detail:value}))
 }
 return font
}
