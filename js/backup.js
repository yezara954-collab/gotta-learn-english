import {db} from './db.js'
export async function backup(){
 const data={format:'GLE-1'}
 await db.transaction('r',db.tables,async()=>{
 for(const t of db.tables)data[t.name]=await t.toArray()
 })
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
 a.download='GLE-'+new Date().toISOString().slice(0,10)+'.json'
 document.body.append(a)
 a.click()
 a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 await db.settings.put({key:'export',time:Date.now()})
}
export async function restore(file){
 let data
 try{
 data=JSON.parse(await file.text())
 const check=v=>{if(!v)throw Error()}
 data.words??=[]
 data.ink??=[]
 data.fixedInk??=[]
 for(const s of data.fixedInk)check(typeof s.id==="string"&&typeof s.key==="string"&&s.layoutVersion===1&&Number.isInteger(s.page)&&s.page>0&&[18,22,26].includes(s.font)&&[1,2,4].includes(s.size)&&["black","light","red","blue"].includes(s.color)&&s.points.length>0&&s.points.every(p=>p.length===4&&p.every(Number.isFinite)&&p.slice(0,3).every(v=>v>=0&&v<=1)))
 for(const s of data.ink)check(typeof s.key==="string"&&typeof s.id==="string"&&["blue","black","red","light"].includes(s.color)&&[1,2,4].includes(s.size)&&Array.isArray(s.points)&&s.points.length>0&&s.points.every(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)))
 for(const w of data.words)check(["key","sentence","word","name","detail"].every(k=>typeof w[k]==="string"))
 check(data.format==='GLE-1'&&db.tables.every(t=>Array.isArray(data[t.name])))
 const books=new Map()
 for(const b of data.books){
 check(typeof b.name==='string'&&b.name.trim()&&typeof b.id==='string'&&b.id&&!books.has(b.id)&&Number.isSafeInteger(b.size)&&b.size>0)
 books.set(b.id,{b,n:0,sum:0})
 }
 for(const row of data.chapters){
 const x=books.get(row.id)
 check(row.i===x.n++&&row.start===x.sum&&typeof row.text==='string'&&row.text.length)
 x.sum+=row.text.length
 }
 for(const {b,n,sum} of books.values())check(n===b.size&&sum===b.total)
 for(const p of data.positions){
 const {b}=books.get(p.id)
 check(Number.isInteger(p.i)&&p.i>=0&&p.i<b.size&&Number.isFinite(p.r)&&p.r>=0&&p.r<=1&&Number.isFinite(p.offset)&&p.offset>=0&&p.offset<=b.total)
 }
 for(const s of data.settings)check(typeof s.key==='string'&&Number.isFinite(s.time))
 }catch{throw Error('备份格式或内容不完整，原数据未改动。')}
 if(!confirm('将用备份中的 '+data.books.length+' 本书替换当前全部数据，确定继续？'))return false
 await db.transaction('rw',db.tables,async()=>{
 for(const t of db.tables){await t.clear();await t.bulkAdd(data[t.name])}
 await db.settings.put({key:'start',time:Date.now()})
 })
 return true
}
