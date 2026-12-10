// Map the inserted paragraph separators back to the original IndexedDB offsets.
export function source(rows){
 const pieces=[]
 let length=0
 for(const row of rows){
 if(length&&!/^\s/.test(row.text)){
 pieces.push('\n\n')
 length+=2
 }
 row.display=length
 pieces.push(row.text)
 length+=row.text.length
 }
 const text=pieces.join('')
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
 let end=low
 while(end<text.length&&/\s/.test(text[end]))end++
 yield {start,low,end}
 start=end
 }
}
