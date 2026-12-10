import {db} from './db.js'
const $=id=>document.getElementById(id)
const article=document.querySelector('article')
const colors={blue:'#194bc4',red:'#ce2946',black:'#142033',light:'#ffda19'}
let book,strokes=[],past=[],future=[],layers=[],current
function buttons(){
 $('undo').disabled=!past.length
 $('redo').disabled=!future.length
}
export async function load(id){
 book=id
 strokes=(await db.ink.where('id').equals(id).toArray()).sort((a,b)=>a.time-b.time)
 past=[];future=[];buttons()
}
export function off(){
 finish()
 erase(false)
 article.classList.remove('writing')
 $('pen').setAttribute('aria-pressed','false')
 $('tools').hidden=true
 $('title').hidden=false
}
function erase(on){
 $('eraser').setAttribute('aria-pressed',String(on))
}
export function setup(turn,mode){
 $('eraser').onclick=()=>{finish();erase($('eraser').getAttribute('aria-pressed')!=='true')}
 $('brush').onchange=()=>erase(false)
 for(const id of ['reading','lookup'])$(id).addEventListener('click',off,true)
 $('pen').onclick=()=>{
  mode(false)
  if(! $('tools').hidden)return off()
  $('reading').classList.remove('primary')
  $('reading').setAttribute('aria-pressed','false')
  $('pen').setAttribute('aria-pressed','true')
  $('tools').hidden=false
  $('title').hidden=true
  article.classList.add('writing')
 }
 $('prev').onclick=()=>{finish();turn(-1)}
 $('next').onclick=()=>{finish();turn(1)}
 $('undo').onclick=()=>historyStep(past,future,true)
 $('redo').onclick=()=>historyStep(future,past,false)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()})
}
function historyStep(from,to,reverse){
 finish()
 const change=from.pop()
 if(!change)return
 to.push(change)
 apply(change.stroke,reverse?!change.add:change.add)
}
function apply(s,add){
 if(add)strokes.push(s)
 else strokes=strokes.filter(t=>t.key!==s.key)
 const op=add?db.ink.put(s):db.ink.delete(s.key)
 op.catch(()=>$('msg').textContent='批注未能保存，请检查剩余空间。')
 buttons()
 repaint()
}
function commit(stroke,add){
 past.push({stroke,add})
 if(past.length>100)past.shift()
 future=[]
 apply(stroke,add)
}
function segment(ctx,a,b,s){
 ctx.lineWidth=s.size*(s.color==='light'?7:.4+1.2*b[2])
 ctx.beginPath()
 ctx.moveTo(a[0],a[1])
 ctx.lineTo(b[0],b[1])
 ctx.stroke()
}
function style(ctx,s){
 ctx.globalAlpha=s.color==='light'?.08:1
 ctx.strokeStyle=colors[s.color]
 ctx.lineCap='round'
}
// Translate neighbouring strokes as one unit, without mutating their saved coordinates.
function groups(l){
 const boxes=new Map()
 for(const s of strokes){
  const key=s.points[0][0],r=l.map.get(key)
  if(!r||!s.points.every(p=>p[0]===key))continue
  const b=boxes.get(key)||{left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
  for(const [,dx,dy] of s.points){
   const x=r.x+dx*l.em,y=r.y+dy*l.em
   b.left=Math.min(b.left,x);b.right=Math.max(b.right,x)
   b.top=Math.min(b.top,y);b.bottom=Math.max(b.bottom,y)
  }
  boxes.set(key,b)
 }
 for(const b of boxes.values()){
  b.x=Math.max(2-b.left,Math.min(0,l.width-2-b.right))
  b.y=Math.max(2-b.top,Math.min(0,l.height-2-b.bottom))
 }
 return boxes
}
function repaint(){
 for(const l of layers){
  l.ctx.clearRect(0,0,l.width,l.height)
  l.hits=[]
  l.boxes=groups(l)
  for(const s of strokes){
   let prev
   const first=s.points[0][0]
   const shift=s.points.every(p=>p[0]===first)?l.boxes.get(first):null
   style(l.ctx,s)
   for(const [key,dx,dy,p] of s.points){
    const r=l.map.get(key)
    if(!r){prev=null;continue}
    const pt=[r.x+dx*l.em+(shift?.x||0),r.y+dy*l.em+(shift?.y||0),p]
    if(prev&&prev.key!==key&&Math.abs(l.map.get(prev.key).y-r.y)>l.em)prev=null
    pt.key=key
    segment(l.ctx,prev||pt,pt,s)
    l.hits.push([prev||pt,pt,s])
    prev=pt
   }
  }
 }
}
export function draw(pages){
 finish()
 layers=[]
 for(const page of pages){
  if(!page.clientWidth||page.dataset.start==='')continue
  const canvas=document.createElement('canvas')
  page.append(canvas)
  const rect=canvas.getBoundingClientRect(),{width,height}=rect
  const scale=Math.min(devicePixelRatio,2)
  canvas.width=Math.ceil(width*scale)
  canvas.height=Math.ceil(height*scale)
  const ctx=canvas.getContext('2d')
  ctx.scale(scale,scale)
  const map=new Map()
  for(const word of page.querySelectorAll('[data-at]')){
   const r=word.getBoundingClientRect()
   map.set(+word.dataset.at,{x:r.left-rect.left,y:r.top-rect.top+r.height/2,w:r.width})
  }
  if(!map.size)map.set(+page.dataset.start,{x:0,y:0,w:width})
  const layer={map,ctx,width,height,em:parseFloat(getComputedStyle(page).fontSize)}
  layers.push(layer)
  canvas.onpointerdown=e=>{
   if(e.pointerType==='touch'&&($('inputKind').value==='pen'||!e.isPrimary||e.width>42||e.height>42))return
   if(current&&e.pointerType==='pen'&&current.kind==='touch'){current=null;repaint()}
   if(current||e.button!==0)return
   e.preventDefault()
   canvas.setPointerCapture(e.pointerId)
   current={kind:e.pointerType,id:e.pointerId,layer,rect:canvas.getBoundingClientRect(),raw:[],color:$('eraser').getAttribute('aria-pressed')==='true'?'erase':$('brush').value,size:+$('weight').value}
   style(ctx,current)
   move(e)
  }
  canvas.onpointermove=e=>{
   const samples=e.getCoalescedEvents?.()
   for(const point of samples?.length?samples:[e])move(point)
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
   if(e.pointerId===current?.id)finish()
  }
 }
 repaint()
}
function move(e){
 const c=current
 if(!c||c.id!==e.pointerId)return
 const x=e.clientX-c.rect.left,y=e.clientY-c.rect.top
 const l=c.layer
 if(c.color==='erase'){
  const hit=l.hits.findLast(([a,b])=>{
   const dx=b[0]-a[0],dy=b[1]-a[1]
   const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)))
   return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)<6+c.size*2
  })
  if(hit)commit(hit[2],false)
  return
 }
 const pt=[x,y,e.pointerType==='pen'?e.pressure:.5]
 const last=c.raw.at(-1)||pt
 if(c.raw.length&&Math.hypot(x-last[0],y-last[1])<.4)return
 segment(l.ctx,last,pt,c)
 c.raw.push(pt)
}
function finish(){
 const c=current
 current=null
 if(!c?.raw.length)return
 const {raw,layer:l,color,size}=c
 function nearest(x,y){
  let best,dist=Infinity
  for(const [key,r] of l.map){
   const d=Math.max(0,r.x-x,x-r.x-r.w)**2+(y-r.y)**2
   if(d<dist){best=key;dist=d}
  }
  return best
 }
 // Only underlines track multiple words. Keep loops, letters and symbols rigid.
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const [x,y] of raw){
  left=Math.min(left,x);right=Math.max(right,x)
  top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 const cx=(left+right)/2,cy=(top+bottom)/2
 const line=right-left>2*l.em&&bottom-top<.55*l.em
 let anchor=nearest(cx,cy)
 if(!line){
  let best=l.em*.72
  for(const [key,b] of l.boxes){
   if(Math.max(right,b.right+b.x)-Math.min(left,b.left+b.x)>9*l.em)continue
   const d=Math.hypot(Math.max(0,b.left+b.x-right,left-b.right-b.x),Math.max(0,b.top+b.y-bottom,top-b.bottom-b.y))
   if(d<best){best=d;anchor=key}
  }
 }
 const offset=line?null:l.boxes.get(anchor)
 const points=raw.map(([x,y,p])=>{
  const k=line?nearest(x,cy):anchor,r=l.map.get(k)
  return [k,(x-r.x-(offset?.x||0))/l.em,(y-r.y-(offset?.y||0))/l.em,p]
 })
 commit({key:crypto.randomUUID(),id:book,time:Date.now(),points,color,size},true)
}
