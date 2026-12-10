import * as ink from "./ink.js"
import {tap,render,prepare,closeCard,mode} from "./words.js"
import {db} from './db.js'
import {source,paginate} from './pagination.js'
import {gestures} from './gestures.js'
const article=document.querySelector('article'),pages=[...article.children]
const probe=document.querySelector('#probe'),count=document.querySelector('#count')
let book,src,anchor,index,cols,list,done,timer,geometry,lastWrite
function save(){
 const p=src.position(anchor)
 const progress=done&&index+cols>=list.length?book.total:p.offset
 lastWrite=db.positions.put({...p,id:book.id,progress})
 lastWrite.catch(()=>document.querySelector('#msg').textContent='阅读位置保存失败')
}
function paint(){
 closeCard()
 for(let k=0;k<2;k++){
 const page=k<cols&&list[index+k]
 pages[k].dataset.start=page?page.start:""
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
 if(!src||!article.clientHeight)return
 const width=Math.min(...pages.map(p=>p.getBoundingClientRect().width).filter(Boolean))
 const h=pages[0].clientHeight
 const key=[width,h,getComputedStyle(pages[0]).fontSize,pages[1].clientWidth].join('/')
 if(key===geometry)return
 closeCard()
 geometry=key
 clearTimeout(timer)
 cols=pages[1].clientWidth?2:1
 probe.style.width=width+'px'
 probe.style.height=h+'px'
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
 book=b
 src=source(rows,b.type)
 await prepare(b,src.text)
 await ink.load(b.id)
 anchor=src.display(Math.min(b.total-1,p?.offset??0))
 document.querySelector('#title').textContent=b.name
 geometry=null
 layout()
}
export async function leave(){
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
new ResizeObserver(layout).observe(article)
document.addEventListener('typesize',layout)
