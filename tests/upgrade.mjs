import assert from 'node:assert/strict'
import {openBrowser,serve,actions,observe,errorReport} from './browser-kit.mjs'

// 在本机隔离上下文保持旧标签页打开，模拟升级时旧入口和按需加载解析器的缓存。
const engine=process.argv[2]||'chrome'
const site=await serve()
const browser=await openBrowser(engine)
const context=await browser.newContext()
const p=await context.newPage()
const watch=observe(p)
const {wait,nav}=actions(p)
const prefix='review-isle-'+site.url+'-'
try {
  const previous=await context.newPage()
  const init=site.url+'setup.html'
  await previous.route(init,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><title>cache</title>'}))
  await previous.goto(init)
  await previous.unroute(init)
  const before=await previous.evaluate(async prefix=>{
    const empty=await fetch('index.html')
    const counts=[]
    for(const name of [prefix+'first',prefix+'last','unrelated']){
      const cache=await caches.open(name)
      for(const file of ['index.html','start.html','assets/index-v1.js','assets/word97-previous.js','assets/unused.json']){
        await cache.put(new URL(file,location.href).href,empty.clone())
      }
      counts.push((await cache.keys()).length)
    }
    return counts
  },prefix)
  assert.deepEqual(before,[5,5,5])
  await p.goto(site.url+'#/home')
  await wait('.journey')
  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:15000})
  const snapshot=await p.evaluate(async()=>{
    const state={}
    for(const key of await caches.keys())state[key]=(await (await caches.open(key)).keys()).map(r=>new URL(r.url).pathname)
    return state
  })
  assert.equal(snapshot[prefix+'first'],undefined)
  assert.deepEqual(snapshot[prefix+'last'],['/assets/word97-previous.js'])
  assert.equal(snapshot.unrelated.length,5)
  assert.equal(Object.keys(snapshot).length,3)
  await p.reload()
  await wait('.journey')
  await previous.close()
  if(engine==='webkit')await site.stop()
  else await p.context().setOffline(true)
  await p.goto(site.url+'index.html#/home')
  await wait('.journey')
  await nav('practice')
  await wait('[data-act=import-material]')
  assert.equal(await p.locator('.chapter-main,.study-deck,.paper').count(),0)
  watch.check()
  console.log('✓',engine,'升级清除旧入口，保留解析器和其他应用缓存，离线返回空白工作区。')
}catch(e){
  await errorReport(p,watch)
  throw e
}finally{
  await browser.close()
  await site.stop()
}
