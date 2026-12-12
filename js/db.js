export const db=new Dexie('gle:'+new URL('../',import.meta.url).pathname)
db.version(1).stores({books:'id',chapters:'[id+i],id',positions:'id',settings:'key'})
export async function save(name,{type,chunks}){
 const id=crypto.randomUUID()
 let start=0
 const rows=chunks.map((text,i)=>{
 const row={id,i,text,start}
 start+=text.length
 return row
 })
 await db.transaction('rw',db.books,db.chapters,async()=>{
 await db.books.add({id,name,type,total:start,size:rows.length,created:Date.now()})
 await db.chapters.bulkAdd(rows)
 })
}
db.version(2).stores({words:'key'})
db.version(3).stores({ink:'key,id'})
db.version(4).stores({fixedInk:'key,id,[id+font+page]'})
