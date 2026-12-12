import {lockFont} from './settings.js'
import * as ink from "./ink.js"
import {tap,render,prepare,closeCard,mode} from "./words.js"
import {db} from './db.js'
import {source,paginate} from './pagination.js'
import {gestures} from './gestures.js'
const article=document.querySelector('article'),pages=[...article.children]
const probe=document.querySelector('#probe'),count=document.querySelector('#count')
let book,src,anchor,index,cols,list,done,timer,geometry,lastWrite
let ready=false
function save(){
 const p=src.position(anchor)
 const progress=done&&index+cols>=list.length?book.total:p.offset
 const id=book.id
 const completed=progress===book.total
 lastWrite=db.transaction('rw',db.positions,db.books,async()=>{
  await db.positions.put({...p,id,progress})
  if(completed)await db.books.update(id,{finished:true})
 })
 lastWrite.catch(()=>document.querySelector('#msg').textContent='阅读位置保存失败')
}
function paint(){
 closeCard()
 for(let k=0;k<2;k++){
 const page=k<cols&&list[index+k]
 pages[k].dataset.start=page?page.start:""
 pages[k].dataset.number=index+k+1
 render(pages[k],page,src.text)
 }
 ink.draw(pages)
 save()
}
function counter(){
 const right=Math.min(list.length,index+cols)
 count.textContent=(index+1)+(right>index+1?'–'+right:'')+' / '+(done?list.length:'…')
}
function layout(){
 if(!ready||!src||!article.clientHeight)return
 cols=matchMedia('(orientation:landscape)').matches?2:1
 const gap=cols===2?16:0
 const zoom=Math.min((article.clientWidth-gap)/cols/800,article.clientHeight/1100)
 article.style.setProperty('--zoom',zoom)
 pages.forEach((page,k)=>{
  page.style.display=k<cols?'block':'none'
  page.style.left=(article.clientWidth/2+(cols===2?(k-.5)*(800*zoom+gap):0))+'px'
 })
 const key=book.font
 if(key===geometry){
  if(index>=0){
   const target=list.findIndex(page=>page.end>anchor)
   index=Math.floor(Math.max(0,target)/cols)*cols
   paint();counter()
  }
  return
 }
 geometry=key
 ink.setFont(key)
 clearTimeout(timer)
 probe.style.width='800px'
 probe.style.height='1100px'
 list=[]
 done=false
 index=-1
 pages.forEach(p=>p.textContent='')
 count.textContent='分页中…'
 const it=paginate(src.text,probe)
 function batch(){
 try{
 const until=performance.now()+10
 do{
 const part=it.next()
 if(part.done){done=true;break}
 list.push(part.value)
 }while(performance.now()<until)
 if(index<0&&(done||list.at(-1).end>anchor)){
 const n=list.findIndex(p=>p.end>anchor)
 const first=Math.floor((n<0?list.length-1:n)/cols)*cols
 if(done||first+cols<=list.length){index=first;paint()}
 }
 if(jumpDialog.open)checkJump()
 if(index>=0)counter()
 if(!done)timer=setTimeout(batch,8)
 else{
 probe.textContent=''
 if(index+cols>=list.length)save()
 }
 }catch(e){count.textContent=e.message}
 }
 batch()
}
function turn(d){
 if(!src||index<0)return
 const n=index+d*cols
 if(n<0||n>=list.length||(!done&&n+cols>list.length))return
 index=n
 anchor=list[n].start
 paint()
 counter()
}
export async function openBook(b,p){
 const rows=await db.chapters.where('id').equals(b.id).sortBy('i')
 if(!rows.length)throw Error('未找到正文')
 ready=false
 book=b
 book.font=await lockFont(b)
 src=source(rows,b.type)
 await prepare(b,src.text)
 await ink.load(b.id)
 anchor=src.display(Math.min(b.total-1,p?.offset??0))
 document.querySelector('#title').textContent=b.name
 await document.fonts.ready
 ready=true
 geometry=null
 layout()
}
export async function leave(){
 ready=false
 jumpDialog.close()
 ink.off()
 clearTimeout(timer)
 mode(false)
 src=null
 pages.forEach(p=>p.textContent='')
 probe.textContent=''
 list=[]
 await lastWrite
}
 ink.setup(turn,mode)
gestures(article,turn,tap)
article.tabIndex=0
let pending
function resized(){
 ink.finish()
 clearTimeout(pending)
 pending=setTimeout(async()=>{
  await document.fonts.ready
  requestAnimationFrame(()=>requestAnimationFrame(layout))
 },75)
}
new ResizeObserver(resized).observe(article)
window.addEventListener('resize',resized)
window.addEventListener('orientationchange',resized)
window.visualViewport?.addEventListener('resize',resized)
document.addEventListener('bookfont',e=>{if(ready){ink.finish();book.font=e.detail;layout()}})

const jumpDialog=document.querySelector('#jumpDialog')
const jumpNumber=document.querySelector('#jumpNumber')
const jumpHint=document.querySelector('#jumpHint')
let requestedPage=null
document.querySelector('#openJump').onclick=()=>{
 if(!ready)return
 requestedPage=null
 jumpNumber.value=String(Math.max(1,index+1))
 jumpHint.textContent=done?'共 '+list.length+' 页':'正在分页，可先输入目标页码。'
 jumpDialog.showModal()
 jumpNumber.focus()
 jumpNumber.select()
}
document.querySelector('#cancelJump').onclick=()=>jumpDialog.close()
jumpNumber.oninput=()=>{requestedPage=null;jumpHint.textContent=''}
document.querySelector('#jumpForm').onsubmit=e=>{
 e.preventDefault()
 const value=jumpNumber.value.trim()
 if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<1){
  jumpHint.textContent='请输入从 1 开始的整数页码。'
  return
 }
 requestedPage=Number(value)
 checkJump()
}
function checkJump(){
 if(requestedPage===null)return
 if(done&&requestedPage>list.length){
  jumpHint.textContent='本书共 '+list.length+' 页，请重新输入。'
  requestedPage=null
  return
 }
 const first=Math.floor((requestedPage-1)/cols)*cols
 if(requestedPage>list.length||(!done&&first+cols>list.length)){
  jumpHint.textContent='正在定位第 '+requestedPage+' 页…'
  return
 }
 index=first
 anchor=list[requestedPage-1].start
 requestedPage=null
 jumpDialog.close()
 paint()
 counter()
}
