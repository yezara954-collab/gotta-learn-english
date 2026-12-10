export async function pdf(buf,status){
 const lib=await import('../vendor/pdf.min.mjs')
 lib.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdf.worker.min.mjs',import.meta.url).href
 const task=lib.getDocument({data:buf,isEvalSupported:false,useSystemFonts:true,useWorkerFetch:false})
 try{
 const doc=await task.promise, pages=[]
 for(let i=1;i<=doc.numPages;i++){
 status('正在提取 PDF '+i+' / '+doc.numPages)
 const page=await doc.getPage(i)
 const {items}=await page.getTextContent()
 pages.push(items.map(t=>t.str+(t.hasEOL?'\n':'')).join(''))
 page.cleanup()
 }
 return pages
 }finally{await task.destroy()}
}
