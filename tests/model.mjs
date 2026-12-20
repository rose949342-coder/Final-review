import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {actions,observe,openBrowser,errorReport,single} from './browser-kit.mjs'
import {addDays,dateKey} from '../src/lib/study.js'

const engine=process.argv[2]||'chrome'
const browser=await openBrowser(engine)
const p=await browser.newPage({timezoneId:'Asia/Shanghai'})
const endpoint='https://test-model.invalid/v1'
const requestPath=endpoint+'/chat/completions'
const monitor=observe(p,{allow:[requestPath],expectedErrors:['Failed to load resource: the server responded with a status of 503','Failed to load resource: the server responded with a status of 503 (Service Unavailable)']})
const {click,first,act,nav,wait,text,done,download}=actions(p)
let calls=0,mode='ok'
const outputs=[]
const key='automated-local-test-only'
await p.route('https://**/*',async route=>{
  const req=route.request()
  if(req.url()!==requestPath) return route.abort()
  if(req.method()==='OPTIONS') return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type'}})
  const request=req.postDataJSON()
  calls++
  assert.equal(req.headers().authorization,'Bearer '+key)
  assert.equal(request.model,'mock-1')
  assert.equal(req.method(),'POST')
  const body=JSON.parse(request.messages[1].content)
  outputs.push(body)
  if(mode==='failed') return route.fulfill({status:503,body:'service failure'})
  const lines=body.test?['连接成功']:body.weeks?body.weeks.map((w,i)=>`周建议 ${i+1}`):
    body.pages?['资料复习建议 <script>window.unsafe=true</script>']:['统计解读样本']
  const content=mode==='invalid'?'oops':JSON.stringify({lines:mode==='retry'?['本次总分0/20']:lines})
  if(mode==='retry') mode='ok'
  await route.fulfill({json:{choices:[{message:{content}}]}})
})
async function config(limit=10,maxChars=8000,enabled=true) {
  await click('.header-right [aria-label="设置"]')
  await click('.setting-tabs a[href="#/settings/model"]')
  await wait('#model-form')
  await first('[name=endpoint]').fill(endpoint)
  await first('[name=model]').fill('mock-1')
  await first('[name=apiKey]').fill(key)
  await first('[name=enabled]').setChecked(enabled)
  await first('[name=limit]').fill(String(limit))
  await first('[name=maxChars]').fill(String(maxChars))
  await click('#model-form [type=submit]')
  await p.locator('[name=apiKey][placeholder*="已填写"]').waitFor()
  await p.waitForFunction(()=>document.querySelector('#usage')?.textContent!=='—')
}
async function sample(n) {
  await actions(p).documents('list')
  await p.locator('.samples a').nth(n).click()
  await wait('.finding-list')
}
async function has(s,t) {
  await p.locator(s).filter({hasText:t}).first().waitFor()
}
try {
  await p.goto(single)
  await actions(p).enter()
  await actions(p).loadTestData()
  await sample(0)
  assert.ok(await first('#insight').isHidden())
  assert.equal(calls,0)
  await config()
  await act('test-model')
  await has('#model-status','连接成功')
  assert.deepEqual(outputs[0],{test:'连接检查'})
  await nav('exam')
  await act('start-exam')
  await act('answer')
  await wait('.option.selected')
  await done()
  const score=await text('.score strong')
  mode='retry'
  await act('suggest')
  await has('.insight','统计解读样本')
  assert.equal(score,await text('.score strong'))
  assert.equal(calls,3)
  assert.equal(outputs[1].topics.length,15)
  assert.equal(outputs[1].skipped,19)
  assert.equal(outputs[1].maxScore,100)
  assert.equal(outputs[1].totalQuestions,20)
  assert.ok(!JSON.stringify(outputs[1]).includes('questionIds'))
  await p.reload()
  await has('.insight','统计解读样本')
  assert.equal(calls,3)
  await click('a[href*="#/plan/new/"]')
  await first('[name=examDate]').fill(addDays(dateKey(),22))
  await click('#plan-form [type=submit]')
  await act('suggest')
  await has('.insight','周建议 4')
  assert.equal(calls,4)
  await sample(0)
  await wait('#insight')
  assert.equal(calls,4)
  await act('suggest')
  await has('.insight','资料复习建议')
  assert.equal(await p.locator('.insight script').count(),0)
  assert.equal(calls,5)
  assert.ok(outputs[4].pages.length>0)
  await sample(1)
  mode='invalid'
  await act('suggest')
  await has('.insight','两次返回')
  assert.equal(calls,7)
  assert.ok(await first('.finding').isVisible())
  mode='failed'
  await act('suggest')
  await has('.insight','503')
  assert.equal(calls,8)
  mode='ok'
  await config(8)
  await sample(1)
  await act('suggest')
  await has('.insight','今日调用上限')
  assert.equal(calls,8)
  await config(10,500)
  await nav('plan')
  await click('a[href*="#/plan/new/"]')
  await first('[name=examDate]').fill(addDays(dateKey(),70))
  await click('#plan-form [type=submit]')
  await click('#accept')
  await act('suggest')
  await has('.insight','字上限')
  assert.equal(calls,8)
  if(engine!=='webkit'){
    await p.context().setOffline(true)
    await sample(0)
    await has('.insight','资料复习建议')
    await sample(2)
    await act('suggest')
    await has('.insight','离线')
    assert.equal(calls,8)
    await p.context().setOffline(false)
  }
  await click('.local-link')
  await download('export','.verify/with-cache-'+engine+'.json')
  const json=await readFile('.verify/with-cache-'+engine+'.json','utf8')
  assert.ok(!json.includes(key)&&!json.includes('test-model.invalid')&&!json.includes('mock-1'))
  assert.equal(JSON.parse(json).cache.length,3)
  await config(10,8000,false)
  await act('forget')
  await sample(1)
  assert.ok(await first('#insight').isHidden())
  await click('.local-link')
  await act('reset-data')
  await click('#accept')
  await wait('.hero')
  await click('.local-link')
  await first('#package-file').setInputFiles('.verify/with-cache-'+engine+'.json')
  await click('#accept')
  await wait('.hero')
  await sample(0)
  await has('.insight','资料复习建议')
  assert.equal(calls,8)
  monitor.check()
  console.log('✓ '+engine+' 模拟接口：默认关闭、连接测试、三种解读、错误格式重试一次、503/次数/字数保护、缓存和导入，未发送真实网络请求。')
} catch(e) {
  await errorReport(p,monitor)
  throw e
} finally {
  await browser.close()
}
