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
 article.classList.remove('writing')
 $('pen').setAttribute('aria-pressed','false')
 $('tools').hidden=true
 $('title').hidden=false
}
export function setup(turn,mode){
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
function repaint(){
 for(const l of layers){
  l.ctx.clearRect(0,0,l.width,l.height)
  l.hits=[]
  for(const s of strokes){
   let prev
   style(l.ctx,s)
   for(const [key,dx,dy,p] of s.points){
    const r=l.map.get(key)
    if(!r){prev=null;continue}
    const pt=[r.x+dx*l.em,r.y+dy*l.em,p]
    if(prev&&Math.hypot(pt[0]-prev[0],pt[1]-prev[1])>l.em*1.4)prev=null
    segment(l.ctx,prev||pt,pt,s)
    l.hits.push([pt,s])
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
   current={kind:e.pointerType,id:e.pointerId,layer,rect:canvas.getBoundingClientRect(),raw:[],color:$('brush').value,size:+$('weight').value}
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
  const hit=l.hits.find(([pt])=>Math.hypot(x-pt[0],y-pt[1])<12)
  if(hit)commit(hit[1],false)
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
 // Compact strokes keep one anchor. Long underlines follow each word across wraps.
 const mid=raw[Math.floor(raw.length/2)]
 const compact=raw.every(([x,y])=>Math.abs(x-mid[0])<3*l.em&&Math.abs(y-mid[1])<3*l.em)
 const anchor=nearest(...mid)
 const points=raw.map(([x,y,p])=>{
  const k=compact?anchor:nearest(x,y),r=l.map.get(k)
  return [k,(x-r.x)/l.em,(y-r.y)/l.em,p]
 })
 commit({key:crypto.randomUUID(),id:book,time:Date.now(),points,color,size},true)
}
