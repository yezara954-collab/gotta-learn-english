import {pdf} from '../parsers/pdf.js'
import {epub} from '../parsers/epub.js'
function unpack(type,buf){
 return new Promise((resolve,reject)=>{
 const w=new Worker(new URL('../workers/import-worker.js',import.meta.url))
 const timer=setTimeout(()=>finish(null),120000)
 function finish(value){
 clearTimeout(timer)
 w.terminate()
 value?resolve(value):reject(Error())
 }
 w.onmessage=e=>finish(e.data)
 w.onerror=()=>finish(null)
 w.postMessage({type,buf},[buf])
 })
}
export async function extract(file,status){
 const type=file.name.split('.').pop().toLowerCase()
 if(!['pdf','epub','txt','docx'].includes(type))throw Error('请选择 PDF、DOCX、TXT 或 EPUB 文件。')
 if(!file.size)throw Error('文件为空。')
 const buf=await file.arrayBuffer()
 let parts
 try{
 parts=type==='pdf'?await pdf(buf,status):await unpack(type,buf)
 if(type==='epub')parts=epub(parts)
 }catch(e){
 throw Error(e.name==='PasswordException'?'无法打开加密 PDF。':type.toUpperCase()+' 解析失败，请检查格式、文件完整性及密码或 DRM 保护。')
 }
 const chunks=[]
 for(let s of parts){
 s=s.trim()
 while(s.length>5000){
 let end=Math.max(s.lastIndexOf('\n',5000),s.lastIndexOf(' ',5000))
 if(end<3000)end=5000
 chunks.push(s.slice(0,end))
 s=s.slice(end)
 }
 if(s.trim())chunks.push(s)
 }
 if(!chunks.length)throw Error('未提取到可读文字。扫描版 PDF 请先进行 OCR，受保护的文件无法导入。')
 return {type,chunks}
}
