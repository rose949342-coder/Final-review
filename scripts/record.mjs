import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {openBrowser,actions,single,observe,errorReport} from '../tests/browser-kit.mjs'

const quick=process.argv.includes('--check')
const root='.verify/recording'
await mkdir(root,{recursive:true})
const browser=await openBrowser('chrome')
const viewport={width:1440,height:824}
const context=await browser.newContext({timezoneId:'Asia/Shanghai',viewport,
  recordVideo:quick?undefined:{dir:root,size:viewport}})
const p=await context.newPage()
const video=p.video()
const {first,wait,text}=actions(p)
// 独立离线浏览器，只录制空白应用，不写入课程、作答、模型凭据或响应。
const mon=observe(p)
await context.setOffline(true)
const sleep=ms=>p.waitForTimeout(quick?5:ms)
const notes=[]
const start=Date.now()
let chapter='海岛封面'
function note(label) {
  notes.push({chapter,label,at:Date.now()-start})
}
async function focus(selector,ms=380) {
  const el=first(selector)
  await el.waitFor({state:'visible'})
  await el.evaluate((el,q)=>{
    const b=el.getBoundingClientRect()
    if(b.top<0||b.bottom>window.innerHeight-3) el.scrollIntoView({block:'center',behavior:q?'instant':'smooth'})
  },quick)
  await sleep(ms>200?330:0)
  if(!quick&&ms>100) await el.evaluate((el,ms)=>{
    const box=el.getBoundingClientRect()
    const mark=document.createElement('span')
    const x=box.left+(box.width>380?46:box.width*.6)
    const y=box.top+box.height*.51
    mark.setAttribute('aria-hidden','true')
    mark.style.cssText='pointer-events:none;position:fixed;z-index:20000;width:30px;height:30px;border:3px solid #ff9a21;border-radius:50%;background:#ffae252e;box-shadow:0 0 0 2px #fff9;top:'+(y-15)+'px;left:'+(x-15)+'px'
    ;(document.querySelector('dialog[open]')||document.body).append(mark)
    mark.animate([{transform:'scale(1.25)',opacity:0},{transform:'scale(1)',opacity:1,offset:.33},{transform:'scale(.83)',opacity:1,offset:.8},{transform:'scale(.6)',opacity:0}],{duration:ms+110,fill:'forwards'})
    setTimeout(()=>mark.remove(),ms+150)
  },ms)
  await sleep(ms)
  return el
}
const click=async(selector,ms)=>{await (await focus(selector,ms)).click()}
const act=(action,extra='',ms)=>click('[data-act="'+action+'"]'+extra,ms)
const nav=async name=>{
  await click('nav [href="#/'+name+'"]')
  await wait('body[data-page="'+name+'"] main')
}

try {
  await p.clock.setFixedTime(new Date('2026-12-20T10:00:00+08:00'))
  await p.goto(single)
  await wait('.cover')
  note('光线随本地时间变化。点右上角可以预览晴昼、夕照和星夜。')
  await sleep(1050)
  await p.mouse.move(518,651)
  await p.mouse.click(518,651)
  await p.mouse.move(825,694,{steps:quick?1:26})
  await sleep(540)
  await click('[data-light-option=dusk]',290)
  await wait('[data-light=dusk]')
  await sleep(815)
  await click('[data-light-option=night]',290)
  await wait('[data-light=night]')
  await sleep(670)
  await p.mouse.move(1056,274,{steps:quick?1:17})
  await sleep(530)
  await click('[data-light-option=day]',270)
  await wait('[data-light=day]')
  chapter='功能介绍'
  async function jump(key) {
    await click(key==='practice'?'.tour-try':'.tour-tabs [data-jump="'+key+'"]',270)
    await p.waitForFunction(k=>{
      const section=document.querySelector('[data-stop="'+k+'"]')
      return Math.abs(section.getBoundingClientRect().top-document.querySelector('.tour-bar').offsetHeight)<2
    },key)
    await sleep(480)
  }
  note('向下滑动，看看如何选题。介绍页的操作不会写入学习记录。')
  await sleep(720)
  await jump('practice')
  await click('[data-tour=route][data-i="1"]')
  await sleep(1680)
  await click('[data-tour=route][data-i="3"]')
  await sleep(1100)
  note('诊断测评优先使用历年试卷，也可以从导入的零散题中选题。')
  await jump('exam')
  await click('[data-tour=mode][data-i="1"]')
  await sleep(1400)
  await click('[data-tour=mode][data-i="2"]')
  await sleep(1260)
  note('调一调每周可用时长，预览学习节奏，试着勾选一项任务。')
  await jump('plan')
  await click('[data-tour=hours][data-i="2"]')
  await sleep(840)
  await click('.trial-tasks label')
  await sleep(1500)
  note('同一门课程可以先后导入教案、练习和考试重点。')
  await jump('library')
  await click('[data-tour=source][data-i="1"]')
  await sleep(1300)
  await click('[data-tour=source][data-i="2"]')
  await sleep(1260)
  chapter='学习首页'
  note('进入学习。题库从空白开始，三个阶段会跟随你的实际进度更新。')
  await click('.tour-bar .tour-enter')
  await wait('.journey')
  await sleep(3200)
  assert.match(await text('.hero h1'),/从一份资料开始/)
  chapter='模型设置'
  note('连接个人模型时，填写服务地址和模型名，打开模型辅助并保存。')
  await click('nav [href="#/settings/model"]')
  await wait('#model-form')
  await sleep(2350)
  await focus('[name=reader]',670)
  note('可另填资料识别模型。使用前请先核对服务商和请求上限。')
  await focus('[name=limit]',680)
  await sleep(2500)
  chapter='资料导入'
  note('从自由练习右上角打开资料导入，选择对应的资料类型。')
  await nav('practice')
  await act('import-material')
  await wait('#dropzone')
  await sleep(1700)
  await click('[name=kind][value=exercise] + span')
  await sleep(740)
  note('有答案的客观题在本机比对。主观题由大模型参照原文，按语义和得分点评分。')
  await click('.format-help summary')
  await sleep(2700)
  await click('.format-help summary')
  note('也可以粘贴文字，导入前核对学科、知识点和每道题的答案。')
  await act('file-mode','[data-key="text"]')
  await wait('#text-area textarea')
  await sleep(2100)
  await act('close')
  chapter='诊断测评'
  note('跳过导入会用练习原题组卷。缺答案时，答案和评分由大模型决定。')
  await nav('exam')
  await wait('.exam-prompt')
  await sleep(2000)
  await click('.exam-prompt [data-act=import-material]')
  await wait('.past-note')
  await sleep(1500)
  note('一份文件对应一套历年真题。交卷后查看诊断报告，制定学习计划。')
  await sleep(2400)
  await act('close')
  chapter='本地备份'
  note('需要换设备时，按学科导出学习备份。模型设置和密钥不会随备份导出。')
  await click('.local-link')
  await wait('.setting-group')
  assert.match(await text('.summary'),/0 个学科/)
  await sleep(2400)
  await nav('home')
  note('准备好自己的资料，就可以从第一门课开始了。')
  await sleep(2500)
  mon.check()
  if(!quick) await writeFile(root+'/cues.json',JSON.stringify(notes,null,2))
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {
  try {
    await context.close()
    if(video) await video.saveAs(root+'/demo.webm')
  } finally {await browser.close()}
}
if(!quick) {
  console.log('✓ 浏览器实录，断网运行，'+notes.length+' 段字幕，'+Math.round((Date.now()-start)/1000)+' 秒')
} else console.log('✓ 空白首页、模型设置、资料导入和备份入口检查通过')
