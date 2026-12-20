import assert from 'node:assert/strict'
import {openBrowser,serve,actions,observe,single,errorReport} from './browser-kit.mjs'

const engine=process.argv[2]||'chrome'
const site=process.argv[3]==='dist'?await serve():null
const browser=await openBrowser(engine)
const origin=site?.url||single
const viewport={width:1280,height:800}
const p=await browser.newPage({viewport,timezoneId:'Asia/Shanghai',hasTouch:true,reducedMotion:'no-preference'})
const mon=observe(p)
const {first,click,wait,fit,act,nav,enter,shot}=actions(p)
const readInk=()=>p.evaluate(()=>{
  const c=document.querySelector('[data-tide]')
  const pixels=c.getContext('2d').getImageData(0,Math.round(c.height*.76),c.width,28).data
  let hash=0
  for(let i=3;i<pixels.length;i+=4) hash=(Math.imul(hash,31)+pixels[i])|0
  return hash
})
async function stable() {
  const state=await readInk()
  await p.waitForTimeout(240)
  assert.equal(await readInk(),state,'暂停或减少动态效果时画面应保持静止')
}
async function moving() {
  const state=await readInk()
  await p.waitForTimeout(270)
  assert.notEqual(await readInk(),state,'海面粒子应随时间变化')
}
async function light(mode) {
  await click('[data-light-option="'+mode+'"]')
  await wait('.cover[data-light="'+mode+'"] [data-light-option="'+mode+'"][aria-pressed="true"]')
  assert.equal(await p.locator('[data-light-option][aria-pressed="true"]').count(),1)
}
try {
  await p.goto(origin)
  await wait('.cover')
  if(site) {
    await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:15000})
    if(engine==='webkit')await site.stop()
    else await p.context().setOffline(true)
    await p.goto(origin+'start.html#/cover')
  }
  await wait('[data-light=day]')
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(920)
  await shot('cover')
  await moving()
  // A touch high in the clear sky leaves a temporary ring on the particle layer.
  await p.touchscreen.tap(225,154)
  await p.waitForFunction(()=>{
    const data=document.querySelector('[data-tide]').getContext('2d').getImageData(102,43,250,225).data
    let n=0
    for(let i=3;i<data.length;i+=4)if(data[i]>16)n++
    return n>65
  })
  await p.mouse.move(390,650)
  await p.mouse.down()
  await p.mouse.move(650,622,{steps:7})
  await p.mouse.up()
  await click('#motion')
  await wait('#motion[aria-label="播放动效"]')
  await stable()
  await light('dusk')
  await light('night')
  await stable()
  await p.reload()
  await wait('.cover[data-light=night].calm')
  await wait('#motion[aria-label="播放动效"]')
  await click('#motion')
  await moving()
  await light('day')
  await p.waitForTimeout(530)
  const old=await first('canvas[data-tide]').elementHandle()
  await first('.enter-link').press('Enter')
  await wait('.hero')
  assert.equal(await first('.hero').getAttribute('data-light'),'day')
  assert.equal(await old.evaluate(c=>c.width),1,'离开时释放封面缓冲')
  await stable()
  await nav('practice')
  assert.equal(await p.locator('canvas').count(),0)
  await nav('home')
  await actions(p).loadTestData()
  await act('quick')
  await wait('#stem')
  await act('mark')
  await wait('.mark.on')
  await click('.brand')
  await wait('.continue-quiz')
  await click('.continue-quiz')
  await wait('.mark.on')
  await click('.brand')
  await first('#skip-cover').check()
  await enter()
  await p.goto(origin)
  await wait('.hero-actions a.primary')
  await click('.brand')
  await wait('.cover')
  assert.equal(await first('#skip-cover').isChecked(),true)
  await first('#skip-cover').uncheck()
  await p.emulateMedia({reducedMotion:'reduce'})
  await wait('.cover.calm')
  assert.equal(await first('#motion').isVisible(),false)
  await stable()
  await light('night')
  await stable()
  await enter()
  assert.equal(await first('.hero').getAttribute('data-light'),'night')
  await click('.brand')
  await wait('.cover.calm')
  for(const [width,height] of [[320,568],[375,667],[390,844],[768,1024],[667,375],[844,390],[1024,1366],[1440,900]]) {
    await p.setViewportSize({width,height})
    await p.waitForFunction(w=>innerWidth===w&&document.querySelector('[data-shore]').width===document.querySelector('.coast').clientWidth,width)
    await fit('海岛 '+width)
    assert.ok(await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const header=box('.cover-top'),body=box('.cover-copy'),footer=box('.cover-foot')
      return header.bottom<body.top&&body.bottom<footer.top&&footer.bottom<=innerHeight+1&&Math.abs(box('.cover').height-innerHeight)<=1&&document.documentElement.scrollHeight>3*innerHeight
    }),width+'×'+height+' 封面文案或工具栏发生遮挡')
  }
  await p.goto(origin+'#/exam')
  await wait('.paper')
  await p.goto(origin)
  await wait('.cover[data-light=night]')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await wait('#motion')
  await moving()
  mon.check()
  assert.deepEqual(mon.failed,[])
  console.log('✓',engine,site?'离线缓存':'单文件','粒子、触控、明暗切换、暂停、减少动效、键盘进入、跳过、返回、续答与 8 种尺寸')
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {
  await browser.close()
  if(site&&engine!=='webkit')await site.stop()
}
