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
 strokes=(await db.fixedInk.where('id').equals(id).toArray()).sort((a,b)=>a.time-b.time)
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
 const op=add?db.fixedInk.put(s):db.fixedInk.delete(s.key)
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
let font
export function setFont(value){font=value;past=[];future=[];buttons()}
function repaint(){
 for(const layer of layers){
  const {ctx}=layer
  ctx.clearRect(0,0,800,1100)
  layer.hits=[]
  for(const stroke of strokes){
   if(stroke.font!==font||stroke.page!==layer.page)continue
   style(ctx,stroke)
   let previous
   for(const [x,y,pressure] of stroke.points){
    const point=[x*800,y*1100,pressure]
    segment(ctx,previous||point,point,stroke)
    layer.hits.push([previous||point,point,stroke])
    previous=point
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
  const scale=Math.min(devicePixelRatio*(window.visualViewport?.scale||1),4)
  canvas.width=Math.ceil(width*scale)
  canvas.height=Math.ceil(height*scale)
  const ctx=canvas.getContext('2d')
  ctx.scale(canvas.width/800,canvas.height/1100)
  const layer={ctx,page:Number(page.dataset.number)}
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
 const x=Math.min(800,Math.max(0,(e.clientX-c.rect.left)*800/c.rect.width))
 const y=Math.min(1100,Math.max(0,(e.clientY-c.rect.top)*1100/c.rect.height))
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
 const pt=[x,y,e.pointerType==='pen'?e.pressure:.5,e.timeStamp]
 const last=c.raw.at(-1)||pt
 if(c.raw.length&&Math.hypot(x-last[0],y-last[1])<.4)return
 segment(l.ctx,last,pt,c)
 c.raw.push(pt)
}
export function finish(){
 const stroke=current
 current=null
 if(!stroke?.raw.length)return
 const {raw,color,size,layer}=stroke
 const points=raw.map(([x,y,p,t])=>[x/800,y/1100,p,t-raw[0][3]])
 commit({key:crypto.randomUUID(),id:book,page:layer.page,font,layoutVersion:1,
  tool:color==='light'?'highlighter':'pen',color,size,time:Date.now(),points},true)
}
