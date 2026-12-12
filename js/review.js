import {db} from './db.js'
import {intervals} from './review-config.js'

const panel=document.querySelector('#reviewCard')
const normalize=text=>text.trim().toLowerCase().replaceAll('’',"'").replaceAll('‐','-')
function element(tag,label,action){
 const node=document.createElement(tag)
 node.textContent=label
 if(action)node.onclick=action
 panel.append(node)
 return node
}
export async function review(show){
 const rows=await db.words.toArray()
 const groups=new Map()
 for(const row of rows){
  const key=normalize(row.word)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(row)
 }
 const cards=[...groups.values()].map(entries=>{
  const state=entries.map(row=>row.review).filter(s=>s&&Number.isInteger(s.level)&&s.level>=0&&s.level<intervals.length&&Number.isFinite(s.due)).sort((a,b)=>b.time-a.time)[0]
  return {entries,state,word:entries[0].word}
 })
 const now=Date.now()
 const fresh=cards.filter(card=>!card.state)
 const due=cards.filter(card=>card.state?.due<=now).sort((a,b)=>a.state.due-b.state.due)
 const queue=[...due,...fresh]
 const mastered=cards.filter(card=>card.state?.level===intervals.length-1).length
 show('review')
 panel.replaceChildren()
 element('p','待复习 '+due.length+'　新词 '+fresh.length+'　已掌握 '+mastered)
 if(!queue.length){
  const rounds=(await db.settings.get('reviewRounds'))?.count||0
  if(cards.length){const badge=document.createElement('img');badge.src='assets/stickers/'+(rounds>0&&rounds%2===0?'guitar':'heart')+'.png';badge.className='completedBadge';badge.alt='';panel.append(badge)}
  element('h2',cards.length?'今日当前到期的单词已复习完成':'还没有收藏单词')
  if(cards.length)element('p','下次复习时间 '+new Date(Math.min(...cards.map(c=>c.state.due))).toLocaleString())
  else element('p','在阅读页查词并加入生词本后，即可开始复习。')
  return
 }
 element('button','开始复习',()=>cardAt(0))
 function cardAt(index){
  if(index===queue.length)return review(show)
  const card=queue[index],row=card.entries[0]
  panel.replaceChildren()
  element('small',(index+1)+' / '+queue.length)
  element('h1',card.word)
  const flip=element('button','查看释义与原句',()=>{
   flip.remove()
   element('div',row.detail).className='definition'
   element('blockquote',row.sentence)
   element('small',row.name)
   for(const rating of ['忘了','模糊','记得']){
    element('button',rating,()=>rating==='记得'?spell():save(rating))
   }
  })
  function spell(){
   panel.replaceChildren()
   element('h2','补全原句')
   const masked=row.sentence.replace(/[a-z]+(?:['’‐-][a-z]+)*/gi,token=>normalize(token)===normalize(card.word)?'_____':token)
   element('blockquote',masked)
   const input=element('input','')
   input.setAttribute('aria-label','拼写答案')
   input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none'
   const status=element('p','')
   function submit(){
    if(normalize(input.value)===normalize(card.word))return save('记得')
    status.textContent='拼写有误，请再试一次。';input.select()
   }
   element('button','检查拼写',submit)
   element('button','忘了',()=>save('忘了'))
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit()}
   input.focus()
  }
  let busy=false
  async function save(rating){
   if(busy)return
   busy=true
   const previous=card.state?.level??-1
   const level=rating==='忘了'?0:rating==='模糊'?Math.max(0,previous-1):Math.min(intervals.length-1,previous+1)
   const time=Date.now(),state={level,time,due:time+intervals[level]*60000}
   try{
    await db.transaction('rw',db.words,db.settings,async()=>{
     if(index+1===queue.length){
      const rounds=await db.settings.get('reviewRounds')
      await db.settings.put({key:'reviewRounds',count:(rounds?.count||0)+1,time})
     }
     for(const row of card.entries)await db.words.update(row.key,{review:state})
    })
   }catch{busy=false;element('p','进度保存失败，请重试。');return}
   if(!document.querySelector('#review').hidden)cardAt(index+1)
  }
 }
}
