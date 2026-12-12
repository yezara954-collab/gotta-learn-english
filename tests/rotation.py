"""Run against the unpacked app served over HTTP. Pass its URL as argv[1]."""
import os,sys,tempfile
from playwright.sync_api import sync_playwright
with sync_playwright() as api,tempfile.TemporaryDirectory() as profile:
 def launch():
  return api.chromium.launch_persistent_context(profile,executable_path=os.getenv("CHROME") or None,args=['--no-sandbox'],viewport={'width':820,'height':1180})
 ctx=launch()
 def open_app():
  global p
  p=ctx.pages[0]
  p.on('dialog',lambda d:d.accept())
  p.goto(sys.argv[1])
 open_app()
 p.set_input_files('#book',dict(name='rotation.txt',mimeType='text/plain',buffer=(b'The little mice ran across the kitchen. '*500)))
 def read():
  p.locator('.cover').first.click()
  p.wait_for_selector('canvas')
 def rotate(w,h):
  p.set_viewport_size(dict(width=w,height=h))
  p.wait_for_timeout(220)
 def point(page):
  word=p.locator('.page').nth(page).locator('[data-word=mice]').first
  word.wait_for(state="visible");p.wait_for_timeout(100)
  r=word.bounding_box()
  return r['x']+r['width']/2,r['y']+r['height']-1
 def mark(page):
  x,y=point(page)
  p.mouse.move(x-4,y);p.mouse.down();p.mouse.move(x+4,y);p.mouse.up()
 def visible(page):
  x,y=point(page)
  return p.locator('.page canvas').nth(page).evaluate("""(c,[x,y])=>{const r=c.getBoundingClientRect();return c.getContext('2d').getImageData((x-r.left)*c.width/r.width-2,(y-r.top)*c.height/r.height-2,5,5).data.some(v=>v)}""",[x,y])
 read();p.click('#pen');mark(0)
 rotate(1180,820);assert visible(0)
 mark(1)
 for i in range(5):
  rotate(820,1180);assert visible(0)
  p.click('#next');assert visible(0);p.click('#prev')
  rotate(1180,820);assert visible(0) and visible(1)
 p.select_option('#read .font','26');p.wait_for_timeout(300);assert not visible(0)
 p.select_option('#read .font','22');p.wait_for_timeout(300);assert visible(0)
 p.click('#eraser');p.mouse.click(*point(1));assert not visible(1)
 p.click('#undo');assert visible(1)
 p.click('#redo');assert not visible(1)
 p.click('#undo');assert visible(1)
 rotate(1180,580);assert visible(1)
 rotate(1180,820);assert visible(1)
 session=ctx.new_cdp_session(p)
 for scale in (1.4,1):
  session.send("Emulation.setPageScaleFactor",{"pageScaleFactor":scale});p.wait_for_timeout(250);assert visible(0)
 p.click("#eraser");x,y=point(0);p.mouse.move(x,y+14);p.mouse.down();p.mouse.move(x+6,y+14)
 rotate(820,1180);p.mouse.up();rotate(1180,820)
 assert p.evaluate("async()=>(await (await import('./js/db.js')).db.fixedInk.count())===3")
 p.reload();read();assert visible(1)
 ctx.close();ctx=launch();open_app();read();assert visible(0)
 rotate(1180,820);assert visible(1)
 ctx.close();print('PASS')
