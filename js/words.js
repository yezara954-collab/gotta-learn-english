import {db} from './db.js'
const $=id=>document.getElementById(id)
function add(parent,tag,label,action){
 const el=document.createElement(tag)
 el.textContent=label
 if(action)el.onclick=action
 parent.append(el)
 return el
}
const card=add(document.body,'div','')
card.id='entry'
card.hidden=true
card.setAttribute('role','dialog')
let active=false,book,text,known,serial=0
export function closeCard(){
 stopSpeech()
 serial++
 card.hidden=true
 document.querySelector('.chosen')?.classList.remove('chosen')
}
export function mode(on){
 closeCard()
 active=on
 for(const [id,value] of [['reading',!on],['lookup',on]]){
  $(id).classList.toggle('primary',value)
  $(id).setAttribute('aria-pressed',value)
 }
}
$('reading').onclick=()=>mode(false)
$('lookup').onclick=()=>mode(!active)
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCard()})
export async function prepare(b,s){
 book=b
 text=s
 known=new Set((await db.words.toArray()).map(w=>w.word))
}
export function render(el,page,s){
 el.replaceChildren()
 if(!page)return
 const str=s.slice(page.start,page.low)
 let prev=0
 for(const m of str.matchAll(/[a-zA-Z]+(?:['’‐-][a-zA-Z]+)*/g)){
  el.append(str.slice(prev,m.index))
  const span=add(el,'span',m[0])
  span.dataset.at=page.start+m.index
  span.dataset.word=m[0].toLowerCase().replaceAll('’',"'").replaceAll('‐','-')
  if(known.has(span.dataset.word))span.className='known'
  prev=m.index+m[0].length
 }
 el.append(str.slice(prev))
}
const cache=new Map()
async function local(word){
 const c=word[0]
 if(!/^[a-z]$/.test(c))return
 if(!cache.has(c)){
  const res=await fetch(new URL('../dict/'+c+'.json',import.meta.url))
  if(!res.ok)throw Error()
  const data=await res.json()
  if(cache.size>=3)cache.delete(cache.keys().next().value)
  cache.set(c,data)
 }
 const d=cache.get(c)
 return Object.hasOwn(d,word)?d[word]:null
}
async function define(word){
 try{
  let key=word,entry=await local(key)
  if(!entry&&word.endsWith("'s")){key=word.slice(0,-2);entry=await local(key)}
  if(entry){
   let [ipa,en,zh,root]=entry
   if(root&&(!en||!zh)){
    const base=await local(root)
    if(base){en||=base[1];zh||=base[2]}
   }
   const pos=[...new Set([... (zh+'\n'+en).matchAll(/^(adj|adv|interj|prep|pron|conj|num|art|aux|vt|vi|n|v|a|r|s)\.?\s/gm)].map(m=>m[1]))]
   return ['ECDICT · 离线'+(root?' · 原形 '+root:''),'音标 '+(ipa?'/'+ipa+'/':'暂无')+'　词性 '+(pos.join(' / ')||'未标注'),'中文 '+(zh||'暂无'),'英文 '+(en||'暂无')].join('\n')
  }
 }catch{}
 if(navigator.onLine){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500)
  try{
   const res=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word),{signal:controller.signal,referrerPolicy:'no-referrer'})
   if(res.ok){
    const [item]=await res.json()
    return ['Free Dictionary API · 在线','音标 '+(item.phonetic||item.phonetics.find(x=>x.text)?.text||'暂无'),'中文 暂无',...item.meanings.map(m=>m.partOfSpeech+' · '+m.definitions[0].definition),item.license?.name,item.license?.url,item.sourceUrls?.[0]].filter(Boolean).join('\n')
   }
  }catch{}finally{clearTimeout(timer)}
 }
 return '暂未查到释义，可先保存原句，联网后重试。'
}
function sentence(at){
 const lo=text.lastIndexOf('\n',at)+1,hi=text.indexOf('\n',at)
 const para=text.slice(lo,hi<0?undefined:hi)
 if(Intl.Segmenter){
  const seg=new Intl.Segmenter('en',{granularity:'sentence'}).segment(para)
  if(seg.containing)return seg.containing(at-lo).segment.trim()
 }
 return para.trim()
}
export function tap(e){
 if(!active)return false
 const x=e.clientX,y=e.clientY
 const span=document.elementFromPoint(x,y)?.closest('article [data-word]')
 closeCard()
 if(!span)return true
 const id=serial,word=span.dataset.word,at=Number(span.dataset.at)
 const rect=[...span.getClientRects()].find(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)||span.getBoundingClientRect()
 const example=sentence(at),key=JSON.stringify([book.id,at,word]),name=book.name
 card.replaceChildren()
 card.hidden=false
 span.classList.add('chosen')
 const head=add(card,'header','')
 add(head,'b',span.textContent)
 speakButton(head,word)
 const save=add(head,'button','加入生词本')
 save.disabled=true
 add(head,'button','关闭',closeCard)
 const detail=add(card,'div','正在查询…')
 add(card,'small','原句例句')
 add(card,'p',example)
 const above=rect.top>innerHeight-rect.bottom
 Object.assign(card.style,{
  left:Math.max(10,Math.min(innerWidth-card.offsetWidth-10,x-card.offsetWidth/2))+'px',
  top:above?'auto':rect.bottom+8+'px',
  bottom:above?innerHeight-rect.top+8+'px':'auto',
  maxHeight:Math.max(rect.top,innerHeight-rect.bottom)-20+'px'
 })
 card.scrollTop=0
 Promise.all([define(word),db.words.get(key)]).then(([result,existing])=>{
  if(id!==serial)return
  detail.textContent=result
  if(existing){save.textContent='已加入';return}
  save.disabled=false
  save.onclick=async()=>{
   save.disabled=true
   try{
    await db.words.put({key,name,word,sentence:example,detail:result,time:Date.now()})
    known.add(word)
    document.querySelectorAll('article [data-word]').forEach(s=>{if(s.dataset.word===word)s.classList.add('known')})
    save.textContent='已加入'
   }catch{save.disabled=false;save.textContent='保存失败，重试'}
  }
 }).catch(()=>detail.textContent='查询失败，请重试')
 return true
}
let voice
function stopSpeech(){
 if(voice){voice.onerror=null;voice=null;window.speechSynthesis?.cancel()}
}
window.addEventListener('pagehide',stopSpeech)
function speakButton(parent,word){
 const btn=add(parent,'button','发音',()=>{
  stopSpeech()
  const fail=()=>{btn.textContent='重试发音';$('msg').textContent='发音不可用，请检查设备的英语语音与网络。'}
  $('msg').textContent=''
  try{
   const engine=window.speechSynthesis
   voice=new SpeechSynthesisUtterance(word)
   voice.lang='en-US'
   const local=engine.getVoices().find(v=>v.localService&&v.lang.replace('_','-')==='en-US')
   if(local)voice.voice=local
   voice.rate=.9
   voice.onerror=fail
   btn.textContent='发音'
   engine.speak(voice)
  }catch{fail()}
 })
 btn.classList.add('pronounce')
 btn.setAttribute('aria-label','发音 '+word)
}
export async function study(show){
 let rows=(await db.words.toArray()).sort((a,b)=>b.time-a.time)
 const filter=$('filter'),list=$('list'),lesson=$('lesson')
 let matches,index=0
 filter.value=''
 function refresh(){
  const q=filter.value.trim().toLowerCase()
  matches=rows.filter(w=>(w.word+' '+w.name).toLowerCase().includes(q))
  $('total').textContent=rows.length+' 条'
  list.replaceChildren()
  matches.forEach((w,i)=>add(list,'button',w.word,()=>select(i)))
  select(Math.min(index,Math.max(0,matches.length-1)))
 }
 function select(i){
  stopSpeech()
  index=i
  lesson.replaceChildren()
  const w=matches[i]
  if(!w){
   add(lesson,'h2',rows.length?'没有匹配的生词':'还没有收藏单词')
   add(lesson,'p',rows.length?'试试其他拼写或书名。':'在阅读页选择「查词」，轻点单词后选择「加入生词本」。')
   return
  }
  list.querySelector('[aria-current]')?.removeAttribute('aria-current')
  list.children[i].setAttribute('aria-current','true')
  list.children[i].scrollIntoView({block:'nearest',inline:'nearest'})
  const bar=add(lesson,'div','')
  bar.className='row'
  add(bar,'button','上一词',()=>select(i-1)).disabled=i===0
  add(bar,'small',(i+1)+' / '+matches.length)
  add(bar,'button','下一词',()=>select(i+1)).disabled=i+1===matches.length
  const title=add(lesson,'div','')
  title.className='row'
  add(title,'h1',w.word)
  speakButton(title,w.word)
  const lines=w.detail.split('\n')
  const ipa=lines.findIndex(s=>s.startsWith('音标 '))
  if(ipa>=0)add(lesson,'div',lines.splice(ipa,1)[0])
  const toggle=add(lesson,'button','隐藏释义',()=>{
   meaning.hidden=!meaning.hidden
   toggle.textContent=meaning.hidden?'显示释义':'隐藏释义'
  })
  const meaning=add(lesson,'div',lines.join('\n'))
  meaning.className='meaning'
  add(lesson,'h3','书中原句')
  const sentence=add(lesson,'blockquote','')
  for(const part of w.sentence.split(/([a-zA-Z]+(?:['’‐-][a-zA-Z]+)*)/g)){
   if(part.toLowerCase().replaceAll('’',"'").replaceAll('‐','-')===w.word)add(sentence,'mark',part)
   else sentence.append(part)
  }
  add(lesson,'small',w.name)
  add(lesson,'button','移除收藏',async()=>{
   if(!confirm('移除这条生词和原句？'))return
   try{await db.words.delete(w.key)}catch{$('msg').textContent='移除失败，请重试';return}
   rows=rows.filter(r=>r.key!==w.key)
   refresh()
  })
  lesson.scrollTop=0
 }
 filter.oninput=()=>{index=0;refresh()}
 show('study')
 refresh()
}
