import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {single,observe,actions,openBrowser,errorReport} from './browser-kit.mjs'
import {readPackage} from '../src/lib/validate.js'
import {fromCSV,toCSV} from '../scripts/csv.mjs'
import {indexContent,createSession,finish,profile,dateKey,addDays} from '../src/lib/study.js'
import {generatePlan} from '../src/lib/planner.js'
import {contextFor,reportInput,planInput} from '../src/lib/insight-data.js'
import content from './shape.mjs'

const csv=await readFile('delivery/教研模板/题库空表.csv','utf8')
assert.equal(csv.trim().split(/\r?\n/).length,1)
assert.deepEqual(fromCSV(toCSV(content.questions)),content.questions)
const index=indexContent(content)
const paper=content.papers[0]
const raw=createSession({kind:'exam',paperId:paper.id,title:paper.name,ids:paper.questionIds})
for(const [i,id] of raw.ids.entries()) {
  const item=index.q.get(id)
  raw.answers[i]={value:i<6?[(item.answer[0]+1)%item.options.length]:item.answer}
}
const session=finish(raw)
const report=profile(index,session)
const plan=generatePlan(index,session,{target:86,level:'有一定基础',templateId:'balanced',examDate:addDays(dateKey(),28),hours:4})
const cache=await Promise.all([['report',reportInput(index,report)],['plan',planInput(index,plan)]].map(async ([kind,body])=>({
  id:'test-'+kind,context:await contextFor(kind,body),kind,at:Date.now(),lines:kind==='plan'?body.weeks.map((w,i)=>'T'+i):['R']
})))
const snapshot={kind:'review.snapshot',version:1,content,sessions:[session],plan,materials:[],cache}
const engine=process.argv[2]||'chrome'
const browser=await openBrowser(engine)
const p=await browser.newPage({viewport:{width:engine==='webkit'?390:1366,height:880},timezoneId:'Asia/Shanghai'})
const mon=observe(p)
const {wait,fit,text,nav,click,first,download,act,loadTestData}=actions(p)
try {
  await p.route(/^https?:/,route=>route.abort())
  await p.goto(single)
  await actions(p).enter()
  await wait('.hero-actions [href="#/practice/import"]')
  await act('subject')
  assert.equal(await p.locator('[data-act=switch-subject]').count(),0)
  await act('close')
  await click('.local-link')
  await wait('.setting-group')
  assert.ok(await first('[data-act=export]').isDisabled())
  assert.match(await text('.summary'),/0 个学科/)
  const retired={...content,id:'sample-calculus-1',example:true}
  await first('#package-file').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(retired))})
  await p.locator('#messages').filter({hasText:'已移除'}).waitFor()
  assert.match(await text('.summary'),/0 个学科/)
  await nav('home')
  await loadTestData(snapshot)
  await nav('exam')
  await click('[href="#/report/'+session.id+'"]')
  await wait('#insight:not([hidden])')
  assert.equal(await text('.score strong'),'70')
  assert.match(await text('#insight h3'),/报告解读/)
  await fit('恢复诊断报告')
  await click('a[href="#/plan/current"]')
  await wait('.task-row')
  await wait('#insight:not([hidden])')
  assert.equal(await p.locator('#insight li').count(),4)
  await click('[href="#/plan/week/0"]')
  await wait('[data-task="2"][data-week="0"]')
  await p.evaluate(()=>{for(const el of document.querySelectorAll('.task-row:not(.done) input'))el.click()})
  await wait('.tasks .text-green')
  await p.reload()
  await wait('.tasks .text-green')
  assert.equal(await p.locator('.task-row.done').count(),plan.weeks[0].tasks.length)
  await nav('mistakes')
  assert.equal(await p.locator('.mistake').count(),6)
  await fit('错题')
  await click('.local-link')
  await wait('.setting-group')
  const path='.verify/roundtrip-'+engine+'.json'
  await download('export',path)
  const checked=readPackage(JSON.parse(await readFile(path)))
  assert.equal(checked.cache.length,2)
  assert.equal(checked.plan.weeks[0].tasks.every(t=>t.done),true)
  assert.deepEqual(checked.content,content)
  mon.check()
  console.log(engine,'✓ 首次启动无学科、空表无数据，拒绝旧版题库，离线恢复个人备份，连续打卡后报告和错题完整。')
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {
  await browser.close()
}
