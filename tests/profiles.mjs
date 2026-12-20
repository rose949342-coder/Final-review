import assert from 'node:assert/strict'
import {actions,observe,openBrowser,errorReport,serve} from './browser-kit.mjs'
import seed from './shape.mjs'
import {createSession} from '../src/lib/study.js'

const engine=process.argv[2]||'chrome'
const site=await serve()
const browser=await openBrowser(engine)
// 防止 WebKit 的缓存 worker 抢先处理拦截测试的虚拟域名。离线缓存另由 tests/browser.mjs 测试。
const ctx=await browser.newContext({serviceWorkers:'block'})
const p=await ctx.newPage()
const addresses=['https://first.invalid/v1','https://second.invalid/v1']
const watch=observe(p,{allow:addresses})
const {act,first,wait,nav,click,text,documents}=actions(p)
const sent=[]
const secrets=['only-first-test-key','only-second-test-key']
await p.route(/^https:/,async route=>{
  const req=route.request()
  if(!addresses.some(url=>req.url()===url+'/chat/completions'))return route.abort()
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type'}})
  sent.push({url:req.url(),key:req.headers().authorization,model:req.postDataJSON().model})
  await route.fulfill({json:{choices:[{message:{content:'{"lines":["连接成功"]}'}}]}})
})
async function configure(page,n) {
  const a=actions(page)
  await a.wait('#model-form')
  await a.first('[name=endpoint]').fill(addresses[n])
  await a.first('[name=model]').fill('model-'+n)
  await a.first('[name=enabled]').check()
  await a.first('[name=apiKey]').fill(secrets[n])
  await a.click('#model-form [type=submit]')
  await a.wait('[name=apiKey][placeholder*="已填写"]')
}
async function testCall(){
  await act('test-model')
  await p.locator('#model-status').filter({hasText:'连接成功'}).waitFor()
}
try{
  // Emulate a pre-upgrade storage layout in a completely isolated browser context.
  await p.goto(site.url+'#/home')
  await wait('.journey')
  const draft=createSession({title:'旧版草稿',ids:[seed.questions[0].id]})
  const writeLegacy=pack=>p.evaluate(async({pack,draft})=>{
    const db=await new Promise((resolve,reject)=>{
      const op=indexedDB.open('review-isle-v1')
      op.onsuccess=()=>resolve(op.result)
      op.onerror=()=>reject(op.error)
    })
    const transaction=db.transaction(['meta','content','sessions'],'readwrite')
    transaction.objectStore('meta').delete('courses')
    transaction.objectStore('content').put({id:'current',pack})
    transaction.objectStore('sessions').put(draft)
    await new Promise((resolve,reject)=>{transaction.oncomplete=resolve;transaction.onerror=reject})
    db.close()
  },{pack,draft})
  await writeLegacy({...seed,example:true,id:'sample-calculus-1'})
  await p.reload()
  await wait('.hero-actions a[href="#/practice/import"]')
  await act('subject')
  assert.equal(await p.locator('dialog [data-act=switch-subject]').count(),0)
  await act('close')
  await writeLegacy({...seed,subject:'高等数学'})
  await p.reload()
  await wait('.hero-actions a[href="#/quiz/'+draft.id+'"]')
  await documents('text')
  await first('#text-area textarea').fill('学科：法语\n知识点：虚拟式\n课堂笔记。')
  await click('#paste-actions button')
  await wait('#import-review')
  await act('close')
  await nav('home')
  assert.match(await text('.hero-meta'),/高等数学/)
  assert.equal(sent.length,0)
  await nav('settings/model')
  await configure(p,0)
  await testCall()
  await act('new-profile')
  await first('#new-profile input').fill('小唐')
  await click('[form=new-profile]')
  await wait('[name=profileName][value="小唐"]')
  await configure(p,1)
  await testCall()
  await first('#profile-choice').selectOption('default')
  await wait('[name=model][value="model-0"]')
  await testCall()
  assert.equal(sent.length,3)
  assert.ok(await p.evaluate(()=>!JSON.stringify(localStorage).includes('test-key')))
  const second=await ctx.newPage()
  const two=actions(second)
  await second.goto(site.url+'#/settings/model')
  await two.wait('#model-form')
  assert.match(await two.first('[name=apiKey]').getAttribute('placeholder'),/输入自己的/)
  await configure(second,1)
  await p.reload()
  await wait('[name=model][value="model-1"]')
  await act('test-model')
  await p.locator('#model-status').filter({hasText:'Key'}).waitFor()
  assert.equal(sent.length,3)
  for(const [i,n] of [0,1,0].entries())assert.deepEqual(sent[i],{url:addresses[n]+'/chat/completions',key:'Bearer '+secrets[n],model:'model-'+n})
  await second.close()
  await nav('home')
  await wait('.hero-actions [href="#/quiz/'+draft.id+'"]')
  watch.check()
  console.log('✓',engine,'内置草稿清理、个人同名草稿保留、取消导入、个人模型配置与跨标签页密钥边界。')
}catch(e){await errorReport(p,watch);throw e}
finally{await browser.close();await site.stop()}
