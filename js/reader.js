import {db} from './db.js'
const article=document.querySelector('article')
let book,row,ratio=0,timer
export async function remember(){
 clearTimeout(timer)
 if(!row)return
 const max=article.scrollHeight-article.clientHeight
 const r=max>0?Math.min(1,Math.max(0,article.scrollTop/max)):0
 ratio=r
 const offset=row.start+Math.round(row.text.length*(max<=0?1:r))
 await db.positions.put({id:book.id,i:row.i,r,offset})
}
export async function openBook(b,i,r=0){
 const chapter=await db.chapters.get([b.id,i])
 if(!chapter)throw Error('找不到正文，请从备份恢复。')
 row=chapter
 book=b
 document.querySelector('#title').textContent=b.name
 document.querySelector('#prev').disabled=i===0
 document.querySelector('#next').disabled=i===b.size-1
 document.querySelector('#count').textContent=(i+1)+' / '+b.size
 article.textContent=row.text
 article.scrollTop=r*(article.scrollHeight-article.clientHeight)
 await remember()
}
export function step(d){return openBook(book,row.i+d)}
export async function leave(){await remember();row=null}
article.onscroll=()=>{
 if(!row)return
 clearTimeout(timer)
 timer=setTimeout(()=>remember().catch(()=>document.querySelector('#msg').textContent='位置保存失败，请检查剩余空间。'),120)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&row)remember()})
window.addEventListener('resize',()=>{if(row)article.scrollTop=ratio*(article.scrollHeight-article.clientHeight)})
