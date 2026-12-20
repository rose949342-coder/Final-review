/* 构建时注入本版本资源清单，严格限定为注册范围内的静态资源。 */
const prefix='review-isle-'+self.registration.scope+'-'
const cacheName=prefix+'1d9ad311143c5254'
const files=["THIRD-PARTY-NOTICES.txt","assets/_commonjs-dynamic-modules-TDtrdbi3.js","assets/_commonjsHelpers-Cpj98o6Y.js","assets/index-C5C3A5Vi.js","assets/index-YZBWeyMF.css","assets/isle-text-K5Ng_9uk.woff","assets/isle-title-DvhdtFS1.woff","assets/jszip.min-DwhuXT90.js","assets/mammoth.browser.min-OjhOQae0.js","assets/papaparse.min-CgN8840N.js","assets/pdf-CNChj48Y.js","assets/word97-iKP1WsNS.js","index.html","start.html"]
const absolute=path=>new URL(path,self.registration.scope).href
const assets=new Set(files.map(absolute))

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    await cache.addAll(files.map(path=>new Request(absolute(path),{cache:'reload'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    // 正在作答的旧页面可能仍需按需加载旧版解析器，不刷新现有页面。
    const previous=(await caches.keys()).filter(name=>name.startsWith(prefix)&&name!==cacheName)
    for(const name of previous.slice(0,-1)) await caches.delete(name)
    const last=previous.at(-1)
    if(last) {
      // 旧页面只可能再请求懒加载的文档解析器。旧入口和旧数据不应从缓存复活。
      const cache=await caches.open(last)
      const parsers=/^(?:_commonjs[^/]*|jszip\.min|mammoth\.browser\.min|papaparse\.min|pdf|word97)-[\w-]+\.js$/
      const folder=absolute('assets/')
      for(const request of await cache.keys()) {
        const url=request.url
        if(!url.startsWith(folder)||assets.has(url)||!parsers.test(url.slice(folder.length)))await cache.delete(request)
      }
      if(!(await cache.keys()).length)await caches.delete(last)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const {request}=event
  if(request.method!=='GET') return
  const url=new URL(request.url)
  const key=url.origin+url.pathname
  const target=key===self.registration.scope?absolute('index.html'):key
  if(!assets.has(target)) {
    if(target.startsWith(absolute('assets/'))) event.respondWith((async()=>{
      for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName) {
        const old=await caches.open(name)
        const match=await old.match(target)
        if(match)return match
      }
      return fetch(request)
    })())
    return
  }
  event.respondWith((async()=>{
    // 在线打开首页优先更新，弱网与离线可回退至完整缓存。绝不强制刷新已打开的答卷。
    if(request.mode==='navigate'&&(target===absolute('start.html')||target===absolute('index.html'))){
      const controller=new AbortController()
      const timer=setTimeout(()=>controller.abort(),2500)
      try {
        const current=await fetch(request,{cache:'no-store',signal:controller.signal})
        if(current.ok&&current.headers.get('content-type')?.includes('text/html'))return current
      } catch {} finally {clearTimeout(timer)}
    }
    const cache=await caches.open(cacheName)
    return (await cache.match(target))||fetch(request)
  })())
})
