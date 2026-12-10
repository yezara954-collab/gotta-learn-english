onmessage=async ({data:{type,buf}})=>{
 try{
 if(type==='docx'){
 importScripts('../vendor/mammoth.browser.min.js')
 postMessage([(await mammoth.extractRawText({arrayBuffer:buf})).value])
 }else if(type==='txt'){
 const bytes=new Uint8Array(buf)
 let text
 if(bytes[0]===255&&bytes[1]===254)text=new TextDecoder('utf-16le').decode(buf)
 else if(bytes[0]===254&&bytes[1]===255)text=new TextDecoder('utf-16be').decode(buf)
 else try{text=new TextDecoder('utf8',{fatal:true}).decode(buf)}catch{text=new TextDecoder('gb18030').decode(buf)}
 if(text.includes('\0'))throw Error()
 postMessage(text.replace(/\r\n?/g,'\n').split(/(?=^(?:chapter|part|book)\s+[\divxlc]+\b)/gim))
 }else{
 importScripts('../vendor/jszip.min.js')
 const z=await JSZip.loadAsync(buf)
 const parts=Object.create(null)
 for(const [k,v] of Object.entries(z.files)){
 if(/\.(?:xml|opf|x?html?|xht)$/i.test(k))parts[k]=await v.async('string')
 }
 postMessage(parts)
 }
 }catch{postMessage(null)}
}
