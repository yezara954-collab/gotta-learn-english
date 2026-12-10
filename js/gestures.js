import {prefs} from './settings.js'
export function gestures(el,turn,tap){
 let start
 el.onpointerdown=e=>{
 if(el.classList.contains("writing")){start=null;return}
 if(!e.isPrimary||e.button!==0){start=null;return}
 start=e
 el.setPointerCapture(e.pointerId)
 }
 el.onpointercancel=()=>start=null
 el.onpointerup=e=>{
 const a=start
 start=null
 if(!a||a.pointerId!==e.pointerId)return
 const dx=e.clientX-a.clientX,dy=e.clientY-a.clientY
 const [main,cross]=prefs.direction==='x'?[dx,dy]:[dy,dx]
 if(Math.abs(main)>40&&Math.abs(main)>Math.abs(cross)*1.2)return turn(-Math.sign(main))
 if(Math.hypot(dx,dy)>12||e.timeStamp-a.timeStamp>450)return
 if(tap(e))return
 const rect=el.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width
 if(x<.33||x>.67)turn(x<.33?-1:1)
 }
}
