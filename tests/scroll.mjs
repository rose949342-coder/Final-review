import assert from 'node:assert/strict'
import {openBrowser,serve,actions,observe,single,errorReport} from './browser-kit.mjs'

const [engine='chrome',mode='file']=process.argv.slice(2)
const site=mode==='dist'?await serve():null
const browser=await openBrowser(engine)
const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'})
const mon=observe(p)
const {wait,fit}=actions(p)
const top=async()=>{
  await p.evaluate(()=>scrollTo(0,0))
  await p.waitForFunction(()=>scrollY===0&&!document.querySelector('.surfaced')&&document.querySelector('.coast').getBoundingClientRect().top===0)
  await p.evaluate(()=>{window.arrivals=[]})
}
const wheel=async amount=>{
  const y=await p.evaluate(()=>scrollY)
  await p.mouse.wheel(0,amount)
  await p.waitForFunction(target=>scrollY>=target,y+amount-2)
}
const arrived=async (stop,kind)=>p.waitForFunction(name=>arrivals.includes(name),stop+'-'+kind)
try {
  await p.goto((site?.url||single)+'#/cover')
  await wait('.tour')
  await p.evaluate(async()=>{
    await document.fonts.ready
    window.arrivals=[]
    window.lifted=false
    new MutationObserver(()=>{
      if(document.querySelector('.tour').style.transform)window.lifted=true
    }).observe(document.querySelector('.tour'),{attributes:true,attributeFilter:['style']})
    document.addEventListener('animationstart',e=>{
      if(e.animationName==='tour-copy-in'||e.animationName==='tour-card-in'){
        arrivals.push(e.target.closest('[data-stop]').dataset.stop+'-'+e.animationName.split('-')[1])
      }
    })
  })
  await p.mouse.move(640,502)
  await wheel(150)
  await p.waitForFunction(()=>{
    const sky=document.querySelector('.coast').getBoundingClientRect()
    const edge=getComputedStyle(document.querySelector('.tour'),'::before')
    return sky.top<0&&sky.top>-scrollY*.6&&edge.content!=='none'&&new DOMMatrix(edge.transform).d>.9
  })
  await p.waitForFunction(()=>!document.querySelector('.tour').style.transform)
  assert.ok(await p.evaluate(()=>window.lifted),'大格滚轮应经过缓动后停稳')
  await wheel(280)
  await arrived('practice','copy')
  await arrived('practice','card')
  for(const stop of ['practice','exam','plan','library']){
    await p.locator('.stop-'+stop).evaluate(node=>node.scrollIntoView({block:'start'}))
    await arrived(stop,'copy')
    await arrived(stop,'card')
    await p.waitForFunction(()=>Math.abs(document.querySelector('.tour-bar').getBoundingClientRect().top)<=1)
    await fit(stop)
  }
  assert.equal(await p.evaluate(()=>arrivals.length),8,'每个区块的文案和卡片各浮入一次')
  await top()
  await p.setViewportSize({width:390,height:844})
  await p.mouse.move(180,404)
  await wheel(263)
  await arrived('practice','copy')
  assert.deepEqual(await p.evaluate(()=>arrivals),['practice-copy'],'小屏卡片在进入视口时再出现')
  await wheel(348)
  await arrived('practice','card')
  await fit('滚动介绍页手机宽度')
  await top()
  await p.emulateMedia({reducedMotion:'reduce'})
  await wait('.cover.calm')
  await p.evaluate(()=>{window.lifted=false})
  await wheel(610)
  await p.waitForFunction(()=>document.querySelector('.stop-practice .exhibit.surfaced'))
  assert.equal(await p.evaluate(()=>document.querySelector('.coast').getBoundingClientRect().top),-await p.evaluate(()=>scrollY))
  assert.deepEqual(await p.evaluate(()=>arrivals),[])
  assert.equal(await p.evaluate(()=>window.lifted),false)
  assert.equal(await p.locator('.stop-practice .exhibit').evaluate(node=>getComputedStyle(node).opacity),'1')
  mon.check()
  console.log('✓',engine,mode,'滚轮浮入、分层移动、四段展示、吸顶、返回、小屏分步入场、减少动态效果')
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {
  await browser.close()
  await site?.stop()
}
