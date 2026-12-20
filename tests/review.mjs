import assert from 'node:assert/strict'
import {readFile,rm} from 'node:fs/promises'
import {actions,observe,openBrowser,single,errorReport,serve} from './browser-kit.mjs'
import {readPackage} from '../src/lib/validate.js'

// 仅生成编号标记，拦截全部外部请求。在隔离浏览器中验证批次和文档内顺序号的对应关系。
const [engine='chrome',mode='file',size='1230']=process.argv.slice(2)
const site=mode==='web'?await serve():null
const root=mode==='dev'?'http://127.0.0.1:5198/':site?.url||single
const browser=await openBrowser(engine)
const p=await browser.newPage({viewport:{width:Number(size),height:845},timezoneId:'Asia/Shanghai'})
const endpoint='https://reader.invalid/v1',path=endpoint+'/chat/completions'
const monitor=observe(p,{allow:[path]})
const {click,first,nav,wait,text,documents,fit,download}=actions(p)
const calls=[]
const source=Array.from({length:52},(_,i)=>i+1+'. ID_'+i+'\nA. v0 B. v1').join('\n')
const name='.verify/review-'+process.pid+'.json'
const has=(selector,label)=>p.locator(selector).filter({hasText:label}).first().waitFor()
await p.route('https://**/*',async route=>{
  const req=route.request()
  if(req.url()!==path)return route.abort()
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type'}})
  const {messages,model}=req.postDataJSON()
  const body=JSON.parse(messages[1].content)
  calls.push({model,body})
  const result=model==='read-id'?{
    subject:calls.length===1?'C':'',
    labels:body.questions.slice(calls.length===1?1:0).map(q=>[q.n,'K']).concat([[99,'OUT']]),
    questions:[{stem:'EXTRA'}]
  }:{answers:[...body.questions.map(({n})=>({n,answer:'A'})),{n:51,answer:'B'}]}
  return route.fulfill({json:{choices:[{message:{content:JSON.stringify(result)}}]}})
})
async function paste(past=false){
  await documents('text')
  await first('[name=kind][value=exercise]').check()
  if(past){
    await first('[name=paper][value=past]').check()
    await first('#use-reader').uncheck()
  }
  await first('#text-area textarea').fill(source)
  await click('#paste-actions button')
  if(!past)await click('.batch-warning .primary')
  await wait('#import-review')
}
async function save(){
  await click('#save-doc')
  await p.locator('#dialog[open] #import-review').waitFor({state:'detached'})
}
try{
  await p.goto(root+'#/home')
  await wait('.journey')
  await nav('settings/model')
  await wait('#model-form')
  await first('[name=enabled]').check()
  for(const [key,value] of Object.entries({endpoint,model:'study-id',reader:'read-id',apiKey:'mock-only',limit:'20'}))
    await first('#model-form [name='+key+']').fill(value)
  await click('#model-form [type=submit]')
  await wait('[name=apiKey][placeholder*="已填写"]')
  await paste()
  await has('#tag-summary','51 / 52')
  assert.deepEqual(calls.map(c=>c.body.questions.length),[50,2])
  assert.equal(await first('#import-review [name=subject]').inputValue(),'C')
  await click('[data-review=retag]')
  await has('#tag-summary','52 / 52')
  assert.deepEqual(calls[2].body.questions.map(q=>q.n),[1])
  assert.equal(calls[2].body.text,undefined)
  assert.ok(calls.every(c=>c.model==='read-id'))
  assert.ok(await first('#keep-cards').isChecked())
  await click('.answer-tool summary')
  await click('[data-review=suggest]')
  await wait('.candidate-answer')
  assert.equal(calls[3].model,'study-id')
  assert.equal(calls[3].body.questions.length,20)
  await has('#check-summary','选中 52 / 52')
  await has('#card-summary','52 道')
  assert.equal(await first('.import-question [name=answer]').inputValue(),'')
  await click('[data-review=adopt-visible]')
  await has('#check-summary','选中 52 / 52')
  await has('#card-summary','42 道')
  await click('[data-review=adopt-visible]')
  await has('#check-summary','选中 52 / 52')
  await has('#card-summary','32 道')
  await fit('确认选中建议')
  await save()
  await has('#matches','匹配 52 题')
  await first('#filters [name=source]').selectOption('local')
  await has('#matches','匹配 20 题')
  await first('#filters [name=source]').selectOption('model')
  await has('#matches','匹配 32 题')
  await has('.study-deck','32 道原题')
  await paste(true)
  const subject=first('#import-review [name=subject]')
  await subject.fill('C')
  await has('[data-review=reuse]','20 道')
  await first('#keep-cards').uncheck()
  assert.ok(await first('#save-doc').isDisabled())
  await click('[data-review=reuse]')
  await has('#check-summary','选中 20 / 52')
  await wait('.reused-answer')
  await subject.fill('D')
  await has('#check-summary','选中 0 / 52')
  assert.equal(await p.locator('.reused-answer').count(),0)
  assert.ok(await first('#save-doc').isDisabled())
  await subject.fill('C')
  await click('[data-review=reuse]')
  await first('#keep-cards').check()
  await first('#import-review [name=year]').fill('2024')
  await save()
  await nav('exam')
  await has('.paper-logo','2024 年')
  assert.equal(await p.locator('.paper').count(),1)
  assert.equal(calls.length,4)
  await click('.local-link')
  await download('export',name)
  const raw=await readFile(name,'utf8')
  for(const token of ['mock-only','reader.invalid','EXTRA','OUT','study-id','read-id'])assert.ok(!raw.includes(token),token)
  const {content,materials}=readPackage(JSON.parse(raw))
  assert.equal(materials.length,2)
  assert.equal(content.questions.length,20)
  assert.equal(content.cards.length,32)
  assert.ok(content.questions.every(q=>q.answerSource==='model'))
  assert.deepEqual(content.papers[0].questionIds,[...content.questions,...content.cards].map(q=>q.id))
  monitor.check()
  console.log('✓',engine,mode,size,'补标只发遗漏原题、核对后采用、无答案自测、同学科真题沿用、切科撤回与备份。拦截请求',calls.length,'次。')
}catch(e){
  await errorReport(p,monitor)
  if(await p.locator('#dialog[open]').count())console.log((await text('#dialog')).slice(0,380))
  throw e
}finally{
  await browser.close()
  if(site)await site.stop()
  await rm(name,{force:true})
}
