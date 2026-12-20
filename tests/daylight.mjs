import assert from 'node:assert/strict'
import {openBrowser,serve,actions,observe,single,errorReport} from './browser-kit.mjs'

const [engine='chrome',mode='file']=process.argv.slice(2)
const site=mode==='dist'?await serve():null
const browser=await openBrowser(engine)
const p=await browser.newPage({timezoneId:'Asia/Shanghai',reducedMotion:'reduce'})
const mon=observe(p)
const {wait,click,enter}=actions(p)
const localTime=s=>new Date('2026-12-20T'+s+'+08:00')
async function see(mode) {
  await wait('.cover[data-light="'+mode+'"] [data-light-option="'+mode+'"][aria-pressed=true]')
  assert.equal(await p.locator('.skies [aria-pressed=true]').count(),1)
}
async function resume(time,event){
  await p.clock.setSystemTime(localTime(time))
  await p.evaluate(name=>{
    const target=name==='visibilitychange'?document:window
    target.dispatchEvent(new Event(name))
  },event)
}
try {
  await p.clock.install({time:localTime('05:59:30')})
  await p.addInitScript(()=>{
    localStorage.setItem('isle.v1.calm','true')
    localStorage.setItem('isle.v1.light','"dusk"')
  })
  await p.goto((site?.url||single)+'#/cover')
  await see('night')
  assert.equal(await p.locator('#motion').count(),0)
  await p.clock.fastForward(31000)
  await see('day')
  await click('[data-light-option=night]')
  await see('night')
  await p.reload()
  await see('day')
  await resume('16:59:30','focus')
  await click('[data-light-option=night]')
  await see('night')
  await p.clock.fastForward(31000)
  await see('dusk')
  await resume('18:59:30','visibilitychange')
  await p.clock.fastForward(31000)
  await see('night')
  await resume('23:59:30','pageshow')
  await wait('.cover-date time[datetime="2026-12-20"]')
  await p.clock.fastForward(31000)
  await wait('.cover-date time[datetime="2026-12-21"]')
  await see('night')
  await resume('08:20:00','visibilitychange')
  await see('day')
  await resume('17:05:00','pageshow')
  await see('dusk')
  await resume('05:59:30','focus')
  await see('night')
  await enter()
  await wait('.hero[data-light=night]')
  await p.clock.fastForward(31000)
  await wait('.hero[data-light=day]')
  await click('.brand')
  await see('day')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await wait('.cover:not(.calm)')
  await resume('20:30:00','focus')
  await see('night')
  mon.check()
  console.log('✓',engine,mode,'自动换景、跨午夜、预览到期、刷新与恢复前台、学习首页同步及旧偏好兼容')
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {
  await browser.close()
  await site?.stop()
}
