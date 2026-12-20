import {fileURLToPath,pathToFileURL} from 'node:url'
import {readFile,access,stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {actions,openBrowser,observe,errorReport} from './browser-kit.mjs'

const file=pathToFileURL(resolve(process.argv[3]||'delivery/交付说明.html'))
const engine=process.argv[2]||'chrome'
const browser=await openBrowser(engine)
const ctx=await browser.newContext({viewport:{width:1440,height:990},offline:engine!=='webkit',acceptDownloads:true})
const p=await ctx.newPage()
const m=observe(p)
const {fit,wait,text,first,click}=actions(p)
try {
  await p.goto(file.href)
  await wait('.hero')
  await p.waitForFunction(()=>[...document.images].every(im=>im.naturalWidth))
  const links=await p.evaluate(()=>[...document.querySelectorAll('a[href],video[src]')].map(a=>a.href||a.src))
  const locals=[...new Set(links.filter(u=>u.startsWith('file:')).map(u=>fileURLToPath(u)))]
  for(const f of locals) {
    await access(f)
    assert.ok((await stat(f)).size>(f.endsWith('.csv')?30:500),f)
  }
  assert.equal(links.filter(u=>u.startsWith('https:')).length,10)
  assert.equal(await p.locator('.routes li').count(),3)
  await fit('说明页桌面版')
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(180)
  await p.screenshot({path:'.verify/guide-'+engine+'.png',fullPage:true})
  if(engine==='chrome') {
    const file=await p.pdf({path:'.verify/print.pdf',format:'A4',preferCSSPageSize:true,printBackground:true})
    const pages=file.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length
    assert.equal(pages,1,'须恰好打印一页')
    await click('.cover')
    await p.waitForFunction(()=>document.querySelector('video').currentTime>.3)
    await p.evaluate(()=>{document.querySelector('video').currentTime=53})
    await p.waitForFunction(()=>{const v=document.querySelector('video');return v.currentTime>53&&v.readyState>=2})
    const meta=await p.evaluate(()=>{const v=document.querySelector('video');return [v.videoWidth,v.videoHeight,v.duration]})
    assert.equal(meta[0],1440)
    assert.ok(meta[2]>60)
    await p.screenshot({path:'.verify/guide-player.png'})
    await p.keyboard.press('Escape')
    await p.waitForFunction(()=>document.querySelector('video').paused)
  }
  const popped=ctx.waitForEvent('page')
  await click('#launch')
  const app=await popped
  await actions(app).wait('.tour')
  assert.equal(await app.locator('[data-stop]').count(),4)
  await actions(app).enter()
  assert.match(await actions(app).text('.hero h1'),/从一份资料开始/)
  await actions(app).act('subject')
  assert.equal(await app.locator('[data-act=switch-subject]').count(),0)
  await actions(app).click('.add-subject')
  await actions(app).wait('#dropzone')
  await app.close()
  await p.bringToFront()
  for(const width of [840,414,390,375,320]) {
    await p.setViewportSize({width,height:860})
    await fit('交付说明 '+width)
    if(width===390) await p.screenshot({path:'.verify/guide-mobile-'+engine+'.png',fullPage:true})
  }
  for(const item of await p.locator('details summary').all()) await item.click()
  await fit('展开全部说明')
  await first('[name=part]').selectOption({index:3})
  await first('[name=rating]').selectOption({index:2})
  await first('[name=note]').fill('现场测试，保存在本机。')
  const feedback=p.waitForEvent('download')
  await click('#survey [type=submit]')
  const saved=await feedback
  const path='.verify/feedback-'+engine+'.txt'
  await saved.saveAs(path)
  const note=await readFile(path,'utf8')
  assert.match(note,/现场测试/);assert.match(note,/资料导入/);assert.match(note,/需要提示/)
  assert.match(await text('#status'),/已生成/)
  m.check()
  console.log(engine,'✓',locals.length,'个文件入口可用，10 个外部参考链接仅在主动点击时访问，离线空白启动、资料导入和反馈导出，320–1440 px 无横向溢出。',engine==='chrome'?'视频能播放及跳转，打印为 1 张 A4。':'')
} catch(e) {
  await errorReport(p,m)
  throw e
} finally {await browser.close()}
