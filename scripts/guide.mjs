import {readFile,writeFile} from 'node:fs/promises'
import {openBrowser,single,actions,observe} from '../tests/browser-kit.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

// 用离线应用实际页面截取封面，不连接外部图床、字体服务或统计服务。
const browser=await openBrowser('chrome')
let poster,duration,island
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},offline:true,timezoneId:'Asia/Shanghai'})
  const mon=observe(page)
  await page.goto(single)
  const {click,enter,wait}=actions(page)
  await wait('.cover')
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
  await click('[data-light-option="night"]')
  await wait('.cover[data-light=night]')
  await page.waitForTimeout(980)
  poster=await page.screenshot({type:'jpeg',quality:92})
  await click('[data-light-option="day"]')
  await wait('.cover[data-light=day]')
  await enter()
  island=await page.locator('.hero .coast').evaluate(host=>{
    const [land,water]=host.querySelectorAll('canvas')
    const image=document.createElement('canvas')
    image.width=land.width
    image.height=land.height
    const c=image.getContext('2d')
    c.drawImage(land,0,0)
    c.drawImage(water,0,0)
    return image.toDataURL('image/jpeg',.95)
  })
  const file=pathToFileURL(resolve('delivery/操作演示.mp4')).href
  duration=await page.evaluate(src=>new Promise((res,rej)=>{
    const v=document.createElement('video')
    v.onloadedmetadata=()=>res(v.duration)
    v.onerror=()=>rej(Error('无法加载演示视频'))
    v.src=src
  }),file)
  mon.check()
} finally {await browser.close()}
const info=String(Math.floor(duration/60))+':'+String(Math.floor(duration%60)).padStart(2,'0')
const logo=await readFile('src/assets/isle.svg')
const titleFont=await readFile('src/assets/isle-title.woff')
const notice=await readFile('src/assets/OFL.txt','utf8')
const html=(await readFile('scripts/guide.html','utf8'))
  .replaceAll('%%LOGO%%',()=> 'data:image/svg+xml;base64,'+logo.toString('base64'))
  .replaceAll('%%ART%%',()=>island)
  .replaceAll('%%FONT%%',()=> 'data:font/woff;base64,'+titleFont.toString('base64'))
  .replaceAll('%%FONT-NOTICE%%',()=>notice)
  .replaceAll('%%POSTER%%',()=> 'data:image/jpeg;base64,'+poster.toString('base64'))
  .replaceAll('%%TIME%%',info)
if(/%%[A-Z-]+%%/.test(html)) throw Error('交付说明内有尚未替换的内容')
await writeFile('delivery/交付说明.html',html)
console.log('✓ 已生成交付说明，实录时长 '+info)
