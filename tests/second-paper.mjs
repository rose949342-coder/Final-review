import {openBrowser,single,actions,observe,errorReport} from './browser-kit.mjs'
import data from './shape.mjs'
import assert from 'node:assert/strict'
import {dateKey,addDays} from '../src/lib/study.js'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const engine=process.argv[2]||'chrome'
const from=process.argv[3]?pathToFileURL(resolve(process.argv[3])).href:single
const browser=await openBrowser(engine)
const p=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Asia/Shanghai'})
const mon=observe(p)
const {act,fit,click,first,nav,done,wait,text}=actions(p)
try {
  await p.route(/^https?:/,r=>r.abort())
  if(engine!=='webkit') await p.context().setOffline(true)
  const paper=data.papers[1]
  await p.goto(from)
  await actions(p).enter()
  await actions(p).loadTestData()
  await nav('exam')
  await act('start-exam','[data-key="'+paper.id+'"]')
  const num=async n=>assert.equal(await first('.question-top .track').getAttribute('aria-valuenow'),String(n))
  for(const [i,id] of paper.questionIds.entries()) {
    const q=data.questions.find(q=>q.id===id)
    await p.waitForFunction(s=>document.querySelector('#stem')?.textContent===s,q.stem)
    await num(i*5)
    if(q.type==='blank') {
      if(i===15) {
        await first('#blank').fill('0')
        await num(80)
        await first('#blank').clear()
        await num(75)
      }
      await first('#blank').fill(q.answer[0])
      await num((i+1)*5)
      if(i===16) {
        await nav('exam')
        await click('.paper [href^="#/quiz/"]')
        await wait('#blank')
        assert.equal(await first('#blank').inputValue(),q.answer[0])
        await num(85)
      }
    } else {
      if(i===0) {
        const wrong=(q.answer[0]+1)%q.options.length
        await act('answer','[data-n="'+wrong+'"]')
        await wait('.option.selected')
        await act('finish')
        await wait('#accept')
        assert.match(await text('#quiz-notice'),/19 道题未答/)
        await click('#quiz-notice [data-act=dismiss-quiz]')
        await num(5)
      }
      for (const j of q.answer) {
        await act('answer','[data-n="'+j+'"]')
        await wait('.option.selected[data-n="'+j+'"]')
      }
    }
    await fit('第 '+(i+1)+' 题')
    if(i<19) await click('.question-actions [data-act=jump].primary')
  }
  await num(100)
  await done()
  assert.equal(await text('.score strong'),'100')
  assert.equal(await p.locator('.review-question').count(),20)
  await click('a[href^="#/plan/new/"]')
  await wait('#plan-form')
  await first('[name=examDate]').fill(addDays(dateKey(),1))
  await first('[name=hours]').fill('0.5')
  await p.locator('[name=hours]').press('Tab')
  await click('#plan-form [type=submit]')
  await wait('.task-row')
  assert.equal(await p.locator('.task-row').count(),1)
  assert.match(await text('.tasks>p.small'),/4 分钟/)
  await nav('mistakes')
  await wait('.empty')
  await nav('exam')
  await act('start-exam','[data-key="'+data.papers[0].id+'"]')
  await wait('#stem')
  await done()
  assert.equal(await text('.score strong'),'0')
  await act('review-filter','[data-key=skip]')
  assert.equal(await p.locator('.review-question').count(),20)
  await nav('mistakes')
  await wait('.empty')
  mon.check()
  console.log('✓ '+engine+' 390px 诊断 B 卷全对，修改选项、取消交卷、填写/清空/恢复填空、明天考试折算 4 分钟。A 卷空卷 0 分且错题本保持空白。')
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {await browser.close()}
