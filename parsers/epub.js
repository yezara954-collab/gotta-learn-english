export function epub(files){
 const parse=s=>new DOMParser().parseFromString(s,'application/xml')
 const path=parse(files['META-INF/container.xml']).querySelector('rootfile').getAttribute('full-path')
 const doc=parse(files[path])
 const items=new Map([...doc.querySelectorAll('manifest item')].map(n=>[n.id,n.getAttribute('href')]))
 return [...doc.querySelectorAll('spine itemref')].map(n=>{
 const href=items.get(n.getAttribute('idref'))
 const key=decodeURIComponent(new URL(href,'https://book.invalid/'+path).pathname.slice(1))
 if(!Object.hasOwn(files,key))throw Error()
 const body=parse(files[key].replaceAll('&nbsp;',' ')).querySelector('body')
 if(!body)throw Error()
 body.querySelectorAll('style,script').forEach(e=>e.remove())
 body.querySelectorAll('p,div,br,h1,h2,h3,li,tr').forEach(e=>e.append('\n'))
 return body.textContent
 })
}
