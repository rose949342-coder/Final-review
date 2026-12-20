import assert from 'node:assert/strict'
import {openBrowser,serve,actions,observe,single,errorReport} from './browser-kit.mjs'

const engine=process.argv[2]||'chrome'
const site=process.argv[3]==='dist'?await serve():null
const origin=site?.url||process.env.TEST_ORIGIN||single
const browser=await openBrowser(engine)
const p=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,timezoneId:'Asia/Shanghai',reducedMotion:'no-preference'})
const mon=observe(p)
const {click,wait,first,text,fit}=actions(p)
const locator=(name,i)=>`[data-tour="${name}"][data-i="${i}"]`
const revision=()=>p.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('review-isle-v1')
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
  })
  try {
    const names=['sessions','plans','materials','mistakes','cache','meta']
    const tx=db.transaction(names)
    return await Promise.all(names.map(name=>new Promise((ok,fail)=>{
      const store=tx.objectStore(name)
      const req=name==='meta'?store.get('rev'):store.count()
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })))
  } finally {db.close()}
})
async function arrive(key) {
  await p.waitForFunction(k=>{
    const nav=document.querySelector('.tour-bar')
    const active=nav.querySelector('[aria-current]')
    const section=document.querySelector('[data-stop="'+k+'"]')
    return active?.dataset.jump===k&&Math.abs(nav.getBoundingClientRect().top)<2&&Math.abs(section.getBoundingClientRect().top-nav.offsetHeight)<2
  },key)
}
const jump=async key=>{await click('.tour-tabs [data-jump="'+key+'"]');await arrive(key)}
const frames=()=>p.evaluate(()=>window.tourFrames)
async function quiet() {
  await p.waitForTimeout(170)
  const n=await frames()
  await p.waitForTimeout(240)
  assert.equal(await frames(),n,'离屏或暂停时首屏不应持续绘制')
}
try {
  await p.addInitScript(()=>{
    window.tourFrames=0
    const clear=CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect=function(...args){
      if(this.canvas.matches('[data-tide]'))window.tourFrames++
      return clear.apply(this,args)
    }
  })
  await p.goto(origin+'#/cover')
  await wait('.tour-tabs')
  await p.evaluate(()=>document.fonts.ready)
  const untouched=await revision()
  assert.deepEqual(untouched.slice(0,5),[0,0,0,0,0])
  const originalUrl=p.url()
  await p.waitForFunction(()=>window.tourFrames>3)
  await first('.tour-try').press('Enter')
  await arrive('practice')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'about-practice')
  await quiet()
  for(const [i,clue] of ['展开知识点','知识点解析','多选','跳过'].entries()) {
    await first(locator('route',i)).press('Enter')
    assert.ok((await text('.trial-answer')).includes(clue))
    assert.equal(await p.locator('.trial-choices [aria-pressed=true]').count(),1)
  }
  assert.equal(await p.locator('[data-tour=answer]').count(),0)
  await jump('exam')
  for(const [i,clue] of ['按原卷顺序','按知识点轮换','未答题单列'].entries()) {
    await click(locator('mode',i))
    assert.ok((await text('.trial-detail')).includes(clue))
    assert.equal(await first(locator('mode',i)).getAttribute('aria-pressed'),'true')
  }
  await jump('plan')
  for(const hours of [4,6,2,4]) {
    await click(locator('hours',hours))
    const total=await p.locator('.trial-tasks small').evaluateAll(list=>list.reduce((sum,el)=>sum+parseInt(el.textContent),0))
    assert.equal(total,hours*60)
    assert.equal(await p.locator('.trial-tasks input:checked').count(),0)
    for(const task of await p.locator('.trial-tasks input').all())await task.check()
    assert.match(await text('.trial-count'),/都完成/)
    await first('.trial-tasks input').uncheck()
    assert.match(await text('.trial-count'),/已完成/)
  }
  await jump('library')
  for(const [i,clue] of ['教案','练习','考试重点'].entries()) {
    await click(locator('source',i))
    assert.ok((await text('.excerpt-page>p')).includes(clue))
  }
  assert.equal(p.url(),originalUrl)
  assert.deepEqual(await revision(),untouched)
  await p.keyboard.press('End')
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight))
  await wait('.bay-invite')
  await p.mouse.click(124,520)
  await click('.bay-foot button')
  await p.waitForFunction(()=>scrollY===0)
  const returned=await frames()
  await p.waitForFunction(n=>window.tourFrames>n+2,returned)
  assert.equal(await p.locator('#motion').count(),0)
  await click('.tour-shortcuts [data-jump=library]')
  await arrive('library')
  await quiet()
  await first('.tour-logo').press('Enter')
  await p.waitForFunction(()=>scrollY===0)
  await p.emulateMedia({reducedMotion:'reduce'})
  await wait('.cover.calm')
  await quiet()
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[667,375],[768,1024],[844,390],[980,1060],[1024,768],[1191,740],[1440,900],[1920,1080]]) {
    await p.setViewportSize({width,height})
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.waitForTimeout(90)
    await fit(width+' 产品介绍')
    if(width===320||width===375) {
      await first('.tour-try').tap()
      const trial=await first('.trial-choices').boundingBox()
      assert.ok(trial.y>56&&trial.y+trial.height<=height,'窄屏应直接露出筛选项')
      await first(locator('route',1)).tap()
      assert.match(await text('.trial-answer'),/知识点解析/)
      await click('.tour-logo')
    }
    await click('.tour-down')
    await arrive('practice')
    assert.ok(await p.evaluate(()=>{
      const list=['.tour-nav','.ex-head','.paper-choices button','.trial-hours','.excerpt-tags','.bay-foot','.trial-stem','.trial-tasks label']
      const fits=el=>el.scrollWidth<=el.clientWidth+2
      return list.every(s=>[...document.querySelectorAll(s)].every(fits))
    }),width+' 组件不应溢出')
    await jump('plan')
    await jump('exam')
    await jump('library')
    if(width===390) {
      await first(locator('source',0)).tap()
      assert.match(await text('.excerpt-page>p'),/教案/)
      await first('.tour-tabs [data-jump=practice]').tap()
      await arrive('practice')
    }
    await click('.tour-logo')
  }
  await quiet()
  assert.deepEqual(await revision(),untouched)
  await click('.tour-down')
  await click('.tour-nav .tour-enter')
  await wait('.hero')
  assert.equal(await p.locator('.tour').count(),0)
  await click('.brand')
  await wait('.tour')
  assert.equal(await p.locator('.trial-tasks input:checked,.trial-choices [aria-disabled]').count(),0)
  for(const route of ['practice','exam','plan','library']){
    await click('.stop-'+route+' .tour-link')
    await wait('body[data-page="'+(route==='library'?'practice':route)+'"] main')
    if(route==='library'||route==='exam'){
      await wait(route==='library'?'.import-dialog[open]':'.exam-prompt[open]')
      await click('#dialog [data-act="close"]')
    }
    await click('.brand')
    await wait('.tour')
  }
  await click('.bay-invite a')
  await wait('.hero')
  assert.deepEqual(await revision(),untouched)
  mon.check()
  console.log('✓',engine,origin.startsWith('file')?'单文件':'静态页','首屏往返、离屏暂停、4 段交互、12 种视口、键盘与触摸、正式入口、介绍页不写入记录')
} catch(error) {
  await errorReport(p,mon)
  throw error
} finally {
  await browser.close()
  if(site)await site.stop()
}
