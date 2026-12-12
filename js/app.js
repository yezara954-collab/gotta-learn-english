import {review} from './review.js'
import {study} from './words.js'
import {loadSettings} from './settings.js'
import {db,save} from './db.js'
import {extract} from './importer.js'
import {backup,restore} from './backup.js'
import {openBook,leave} from './reader.js'
import {init} from './pwa.js'
const $=id=>document.getElementById(id)
const msg=s=>$('msg').textContent=s
function show(id){
 document.querySelectorAll('section').forEach(s=>s.hidden=s.id!==id)
 $('remind').hidden=id!=='home'
 msg('')
}
let busy=false
function run(fn){
 return async()=>{
 if(busy)return
 busy=true
 msg('')
 try{await fn()}catch(e){
 console.error(e)
 msg(/quota/i.test(e.name+e.message)?'设备存储空间不足，请释放空间后重试。':'操作失败，'+e.message)
 }finally{busy=false}
 }
}
function button(label,fn){
 const el=document.createElement('button')
 el.textContent=label
 el.onclick=run(fn)
 return el
}
function cleanTitle(name){
 const domain=String.raw`(?:www\.)?(?:z-library|z-lib|1lib|b-ok)\.[a-z]{2,12}`
 const source=new RegExp(String.raw`\s*[(（\[]\s*${domain}(?:\s*[,，;；]\s*${domain})*\s*[)）\]]$`,'i')
 let title=name.trim(), before
 do{
  before=title
  title=title.replace(/\.(?:pdf|docx|epub|txt)$/i,'').replace(source,'').trim()
 }while(title!==before)
 return title||name
}
async function shelf(){
 show('home')
 const books=await db.books.toArray(), grid=$('grid')
 grid.replaceChildren()
 if(!books.length)grid.textContent='书架还是空的，请导入第一本书。'
 for(const b of books.sort((a,b)=>b.created-a.created)){
 if(!b.manualTitle)b.name=cleanTitle(b.name)
 const p=await db.positions.get(b.id)
 if(p?.progress>=b.total&&!b.finished){await db.books.update(b.id,{finished:true});b.finished=true}
 const card=document.createElement('div')
 const cover=button(b.name,async()=>{
 show('read')
 try{await openBook(b,p)}catch(e){show('home');throw e}
 })
 cover.className='cover'
 const title=document.createElement('span')
 title.textContent=b.name
 const art=document.createElement('img')
 art.src='assets/stickers/'+(b.finished?'sleeping':'reading')+'.png'
 art.alt=b.finished?'已读完':'阅读中'
 cover.replaceChildren(title,art)
 const bar=document.createElement('progress')
 bar.max=b.total
 bar.value=p?.progress??p?.offset??0
 cover.append(bar,Math.floor(bar.value/b.total*100)+'%')
 const actions=document.createElement('div')
 actions.className='row'
 actions.append(button('重命名',async()=>{
 const name=prompt('输入书名',b.name)?.trim()
 if(name){await db.books.update(b.id,{name,manualTitle:true});await shelf()}
 }),button('删除',async()=>{
 if(!confirm('删除《'+b.name+'》及阅读记录？'))return
 await db.transaction('rw',db.tables,async()=>{
 await db.fixedInk.where("id").equals(b.id).delete()
 await db.books.delete(b.id)
 await db.ink.where("id").equals(b.id).delete()
 await db.positions.delete(b.id)
 await db.chapters.where('id').equals(b.id).delete()
 })
 await shelf()
 }))
 card.append(cover,actions)
 grid.append(card)
 }
 await dates()
}
async function dates(){
 const time=(await db.settings.get('export'))?.time
 const start=(await db.settings.get('start'))?.time
 $('last').textContent=time?'上次导出请求 '+new Date(time).toLocaleString():'尚未导出备份'
 $('remind').textContent=Date.now()-(time||start)>=604800000?'已有 7 天未导出，请前往设置备份。':''
}
function pick(btn,input,fn){
 $(btn).onclick=()=>{if(!busy)$(input).click()}
 $(input).onchange=run(async()=>{
 const file=$(input).files[0]
 $(input).value=''
 if(file)await fn(file)
 })
}
pick('add','book',async file=>{
 msg('正在解析文件…')
 const data=await extract(file,msg)
 await save(cleanTitle(file.name),data)
 await shelf()
 msg('导入成功')
})
pick('restore','json',async file=>{if(await restore(file)){await loadSettings();await shelf();msg('备份已恢复')}})
$("vocab").onclick=run(()=>study(show))
 document.getElementById("practice").onclick=run(()=>review(show))
 document.getElementById("reviewBack").onclick=run(()=>study(show))
$('settings').onclick=run(async()=>{show('prefs');$('bookLayers').textContent=(await db.books.toArray()).filter(b=>b.font).map(b=>b.name+' · 当前批注属于：'+b.font+' 字号').join(' ｜ ');await dates()})
$('export').onclick=run(async()=>{await backup();await dates();msg('已请求下载，请确认 JSON 文件已保存。')})
for(const b of document.querySelectorAll('.back'))b.onclick=run(async()=>{await leave();await shelf()})
$('clearLocal').onclick=run(async()=>{
 const counts=await Promise.all([db.books.count(),db.words.count(),db.ink.count(),db.fixedInk.count()])
 const answer=prompt('将永久清除本机的 '+counts[0]+' 本书、'+counts[1]+' 条生词、'+(counts[2]+counts[3])+' 笔批注，以及阅读位置、复习进度和设置。输入「清除」确认。')
 if(answer?.trim()!=='清除'){msg('已取消，数据已保留。');return}
 await db.transaction('rw',db.tables,async()=>{
  for(const table of db.tables)await table.clear()
  await db.settings.put({key:'start',time:Date.now()})
 })
 await loadSettings()
 await shelf()
 msg('本机数据已清除。')
})
async function persist(){
 let ok=false
 try{ok=await navigator.storage?.persist?.()}catch{}
 $('persist').textContent=ok?'已获持久存储权限，仍请定期备份。':'未获得持久存储权限，请定期备份。'
}
init()
persist()
run(async()=>{
 await loadSettings()
 if(!await db.settings.get('start'))await db.settings.put({key:'start',time:Date.now()})
 await shelf()
})()
