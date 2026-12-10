// Keep character offsets stable for existing bookmarks and annotations.
function flow(raw){
 return raw.replace(/[^\n]+\n(?=[^\n])/g,(line,i)=>{
  const a=line.trim(), b=raw.slice(i+line.length,i+line.length+80).trimStart()
  if(!a||!b||/^(chapter|book|part)\s+[\divxlc]+\b/i.test(a)||/^[A-Z\d ]+$/.test(a)&&a.length>2)return line
  if(/[.!?…。！？][”’"')]*$/.test(a)&&!/\b(Mr|Mrs|Ms|Dr|St|Prof)\.$/.test(a))return line
  if(/^[“"]/.test(b)||/^(chapter|part|book)\s+\d/i.test(b))return line
  return line.slice(0,-1)+(/[-—‐]$/.test(a)?'\u2060':' ')
 })
}
// Map the inserted paragraph separators back to the original IndexedDB offsets.
export function source(rows,type){
 const pieces=[]
 let length=0
 for(const row of rows){
 if(length&&!/^\s/.test(row.text)){
 pieces.push(type==='pdf'?'\n ':'\n\n')
 length+=2
 }
 row.display=length
 pieces.push(row.text)
 length+=row.text.length
 }
 const text=flow(pieces.join(''))
 function locate(n,key){
 let l=0,h=rows.length
 while(l+1<h){
 const m=(l+h)>>1
 if(rows[m][key]<=n)l=m
 else h=m
 }
 return rows[l]
 }
 return {text,display(n){
 const r=locate(n,'start')
 return r.display+n-r.start
 },position(n){
 const r=locate(n,'display')
 const d=Math.min(r.text.length,n-r.display)
 return {i:r.i,r:d/r.text.length,offset:r.start+d}
 }}
}
export function* paginate(text,probe){
 const height=probe.clientHeight
 let start=0
 while(start<text.length){
 let low=start,high=Math.min(text.length,start+4096)
 function fits(end){
 probe.textContent=text.slice(start,end)
 return probe.scrollHeight<=height
 }
 while(fits(high)){
 low=high
 if(high===text.length)break
 high=Math.min(text.length,start+2*(high-start))
 }
 while(high-low>1){
 const m=Math.floor((low+high)/2)
 if(fits(m))low=m
 else high=m
 }
 if(low===start)throw Error('阅读区域太小，请扩大窗口。')
 if(low<text.length&&!/\s/.test(text[low])){
 const word=text.slice(start,low).match(/\S+$/)
 if(word&&word.index>0&&text.slice(start,start+word.index).trim())low=start+word.index
 if(/[\uDC00-\uDFFF]/.test(text[low]))low--
 }
 if(low<=start)throw Error('阅读区域太窄。')
 // Move the unfinished sentence together when it fits on a fresh page.
 if(low<text.length){
  const chunk=text.slice(start,low)
  let cut=0
  for(const m of chunk.matchAll(/[.!?][”’"')]*\s+|\n+/g)){
   if(!/\b(?:Mr|Mrs|Ms|Dr|St|Prof|[A-Z])\.$/.test(chunk.slice(Math.max(0,m.index-5),m.index+1)))cut=m.index+m[0].length
  }
  if(cut>0&&chunk.slice(cut).trim()&&chunk.slice(0,cut).trim()){
   const rest=text.slice(start+cut,start+cut+4096)
   const next=rest.search(/[.!?][”’"')]*(?=\s|$)|\n/)
   if(next>=0||start+cut+rest.length===text.length){
    probe.textContent=next<0?rest:rest.slice(0,next+1)
    if(probe.scrollHeight<=height)low=start+cut
   }
  }
 }
 let end=low
 while(end<text.length&&/\s/.test(text[end]))end++
 yield {start,low,end}
 start=end
 }
}
