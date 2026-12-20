import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {slides,paragraphs,pdf} from './formats.mjs'
import {serve,openBrowser,single,observe,actions,errorReport} from './browser-kit.mjs'
import {validateContent,readPackage} from '../src/lib/validate.js'
import {addDays,dateKey,indexContent,profile} from '../src/lib/study.js'
import content from './shape.mjs'
const index=indexContent(validateContent(content))

async function practice(p) {
  const {click,act,nav,wait,text,fit,shot,done,first}=actions(p)
  const firstQ=content.questions[0]
  await actions(p).enter()
  // 用显式导入的测试题库回归旧版数据迁移和真实资料合并。
  await click('.local-link')
  await first('#package-file').setInputFiles({name:'regression.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...content,example:false}))})
  await click('#accept')
  await wait('.hero-actions [data-act=quick]')
  await fit('首页')
  await shot('home',false)
  assert.equal(await p.locator('.journey li').count(),3)
  await act('subject')
  await wait('dialog .subject-card.selected')
  await act('close')
  await nav('practice')
  assert.equal(await p.locator('.chapter-main').count(),5)
  await act('toggle-chapter')
  await wait('.chapter-child')
  await nav('home')
  await act('quick')
  await wait('#stem')
  assert.equal(await text('#stem'),firstQ.stem)
  await act('mark')
  await wait('.mark.on')
  await act('pause')
  await wait('main .pause-time')
  assert.equal(await p.locator('dialog[open]').count(),0)
  await act('dismiss-quiz')
  await act('answer',`[data-n="${(firstQ.answer[0]+1)%4}"]`)
  await wait('.feedback.bad')
  assert.match(await text('.feedback'),/已记入错题本/)
  await fit('练习反馈')
  await shot('answer')
  await p.reload()
  await wait('.feedback.bad')
  await wait('.mark.on')
  await act('card')
  await wait('.large .flagged')
  await act('jump','[data-n="1"]')
  await wait('#stem')
  await nav('home')
  await click('.hero-actions a.primary')
  await wait('#stem')
  const q2=index.q.get('q2-1')
  assert.equal(await text('#stem'),q2.stem)
  await act('answer',`[data-n="${q2.answer[0]}"]`)
  await wait('.feedback.ok')
  await done()
  assert.match(await text('.score-row'),/50%/)
  await nav('mistakes')
  for(let i=0;i<2;i++) {
    assert.equal(await p.locator('.mistake').count(),1)
    await act(i===0?'wrong-one':'wrong-all')
    await wait('#stem')
    await act('answer',`[data-n="${firstQ.answer[0]}"]`)
    await wait('.feedback.ok')
    await done()
    await nav('mistakes')
  }
  assert.equal(await p.locator('.mistake').count(),0)
  await click('[href="#/mistakes/mastered"]')
  await wait('.mistake')
  await fit('错题本')
  await nav('practice')
  await first('[name=chapter]').selectOption('c1')
  await first('[name=topic]').selectOption('t1')
  await first('[name=type][value=blank]').check()
  await first('[name=difficulty]').selectOption('1')
  assert.ok(await first('#filters [type=submit]').isDisabled())
  await first('[name=difficulty]').selectOption('2')
  await click('#filters [type=submit]')
  await wait('#blank')
  await first('#blank').fill('１３')
  await act('grade')
  await wait('.feedback.ok')
  await done()
  await fit('练习结果')
  console.log('✓ 快速作答、暂停、刷新续答、错题退役、筛选空态、全角填空')
}

async function assessment(p) {
  const {click,act,nav,wait,text,fit,shot,done,first}=actions(p)
  await nav('exam')
  await wait('.paper')
  await fit('诊断测评')
  await act('start-exam')
  const mistakes=[2,4,7,8,12,19]
  for(const [i,id] of content.papers[0].questionIds.entries()) {
    const q=index.q.get(id)
    await p.waitForFunction(t=>document.querySelector('#stem')?.textContent===t,q.stem)
    const miss=mistakes.includes(i)
    if (q.type==='blank') await first('#blank').fill(miss?'错':q.answer[0])
    else {
      const options=miss? [q.options.findIndex((_,k)=>!q.answer.includes(k))]:q.answer
      for(const n of options) {
        await act('answer',`[data-n="${n}"]`)
        await wait(`.selected[data-n="${n}"]`)
      }
    }
    assert.equal(await p.locator('.feedback,.option.correct,.option.wrong').count(),0)
    if(i===5) {
      await p.reload()
      await wait('.option.selected')
      assert.equal(await text('#stem'),q.stem)
    }
    if(i<19) await click('.question-actions [data-act=jump].primary')
  }
  await act('card')
  await wait('.large')
  assert.equal(await p.locator('.large .answered').count(),20)
  await fit('答题卡')
  await shot('card')
  await done()
  assert.equal(await text('.score strong'),'70')
  await click('.chart-trigger[data-index="2"]')
  await wait('.mastery-row[data-chapter="2"]')
  assert.equal(await p.locator('.mastery-row:visible').count(),3)
  await click('.all-topics')
  assert.equal(await p.locator('.mastery-row:visible').count(),15)
  await click('.topic-details summary')
  assert.equal(await p.locator('.review-question').count(),20)
  await act('review-filter','[data-key="wrong"]')
  assert.equal(await p.locator('.review-question').count(),6)
  await click('.review-question summary')
  await wait('.review-detail')
  await fit('诊断报告')
  await shot('report')
  await click('a[href*="#/plan/new/"]')
  await wait('#plan-form')
  await first('[name=target]').fill('92')
  await first('[name=hours]').fill('3.5')
  await first('[name=examDate]').fill(addDays(dateKey(),23))
  await first('[name=level]').selectOption('基础扎实')
  await first('[name=templateId][value=balanced]').check()
  await fit('计划设置')
  await shot('goal')
  await click('#plan-form [type=submit]')
  await wait('.task-row')
  assert.equal(await p.locator('.week-tab').count(),4)
  await click('.task-row label')
  await p.locator('.task-row.done').first().waitFor()
  await p.reload()
  await wait('.task-row.done')
  await fit('学习计划')
  await shot('plan')
  await click('[href="#/plan/week/3"]')
  await wait('.week-tab.selected[href="#/plan/week/3"]')
  assert.match(await text('.tasks>p.small'),/1 小时/)
  await click('[href*="#/plan/new/"]')
  await click('#plan-form [type=submit]')
  await wait('dialog #accept')
  await act('close')
  await nav('plan')
  await wait('.task-row.done')
  console.log('✓ 完整 20 题实答（14 对 6 错，70 分）、答题卡、报告、4 周排期、末周 60 分钟、刷新打卡与取消覆盖')
}

async function uploadChecks(p) {
  const {act,nav,wait,text,fit,shot,first,click}=actions(p)
  const asText=(name,t)=>({name,mimeType:'text/plain',buffer:Buffer.from(t)})
  const samples=[
    [asText('01.pdf',pdf(['P1','TAG_01','P3'])),'3 页','TAG_01','第 2 页'],
    [asText('02.pptx',await slides(['P1','P2','TAG_02','P4'])),'4 页','TAG_02','第 3 页'],
    [asText('03.docx',await paragraphs(['P1','TAG_03','P3','P4'])),'4 段','TAG_03','第 2 段'],
    [asText('04.txt','P1\n\nTAG_04'),'2 段','TAG_04','第 2 段'],
    [asText('05.csv','标题,重点\nP1,TAG_05'),'2 行','TAG_05','第 2 行']
  ]
  for (const [file,size,excerpt,label] of samples) {
    await actions(p).documents()
    await wait('#dropzone')
    if(size==='4 页') {
      const bytes=[...file.buffer]
      const dt=await p.evaluateHandle(data=>{
        const dt=new DataTransfer()
        dt.items.add(new File([new Uint8Array(data)],'02.pptx'))
        return dt
      },bytes)
      await p.dispatchEvent('#dropzone','drop',{dataTransfer:dt})
      await dt.dispose()
    }else await first('#document-file').setInputFiles(file)
    await actions(p).confirmDocument(content.subject)
    assert.ok(await p.locator('.finding-list').count(),await p.locator('body').innerText())
    assert.ok((await text('.doc-heading')).includes(size))
    await fit('资料重点')
    const match=p.locator('.source-links button').filter({hasText:label}).first()
    await match.click()
    assert.ok((await text('.source-text')).includes(excerpt))
    await fit('原文定位')
    await act('close')
    if(size==='4 页') {
      await shot('findings')
      const name=await text('.finding h3')
      await act('topic')
      await wait('#stem')
      assert.equal(await text('.quiz-name h1'),name)
      await act('answer')
      await wait('.feedback')
      await actions(p).done()
      await click('.report-summary [href^="#/material/"]')
      await wait('.finding-list')
    }
  }
  await actions(p).documents()
  await first('#document-file').setInputFiles(asText('坏文件.pptx','错误'))
  await wait('#parse-result .error-text')
  await first('#document-file').setInputFiles(asText('图片.png','empty'))
  await p.locator('#parse-result').filter({hasText:'暂不支持'}).waitFor()
  await act('file-mode','[data-key=text]')
  await first('[name=name]').fill('<img src=X onerror=alert("injected")>')
  await first('#text-area textarea').fill('未涉及当前学科的工作备忘录<script>document.body.remove()</script>')
  await click('#paste-actions button')
  await actions(p).confirmDocument(content.subject,'测试用主题')
  await wait('.finding-list .empty')
  assert.equal(await p.locator('.doc-heading img').count(),0)
  await act('source')
  await wait('.source-text')
  assert.equal(await p.locator('.source-text script').count(),0)
  await act('close')
  await actions(p).documents()
  await act('file-mode','[data-key=list]')
  await act('delete-doc')
  await click('#accept')
  await p.locator('#messages').filter({hasText:'已删除'}).waitFor()
  assert.equal(await p.locator('.delete-doc').count(),5)
  await fit('资料导入')
  await act('close')
  console.log('✓ PDF / PPTX 拖放 / DOCX / TXT / CSV 原文定位、考点跳转、错误格式、粘贴与转义、删除')
}

async function transfer(p,engine) {
  const {act,nav,wait,text,fit,download,click,first}=actions(p)
  await click('.local-link')
  await wait('.setting-group')
  await fit('数据管理')
  const path=`.verify/${engine}-snapshot.json`
  await download('export',path)
  const raw=await readFile(path,'utf8')
  const data=readPackage(JSON.parse(raw))
  assert.equal(data.materials.length,5)
  assert.equal(data.plan.weeks[0].tasks[0].done,true)
  assert.equal(profile(index,data.sessions.find(s=>s.kind==='exam')).score,70)
  assert.ok(!raw.includes('apiKey'))
  const bad=JSON.parse(raw)
  bad.content.questions[0].topicId='absent'
  await first('#package-file').setInputFiles({name:'坏包.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))})
  await p.locator('#messages').filter({hasText:'不存在的知识点'}).waitFor()
  assert.match(await text('.summary'),/5 份/)
  await act('reset-data')
  await click('#accept')
  await wait('.hero')
  await nav('mistakes')
  await wait('.empty')
  await click('.local-link')
  await wait('.setting-group')
  await first('#package-file').setInputFiles(path)
  await wait('#accept')
  await click('#accept')
  await wait('.hero')
  await nav('plan')
  await wait('.task-row.done')
  await actions(p).documents()
  assert.equal(await p.locator('.delete-doc').count(),5)
  await nav('mistakes')
  assert.ok((await p.locator('.mistake').count())>=6)
  console.log('✓ 导出 → 拒绝损坏包且保留原数据 → 重置 → 恢复计划与打卡、资料及错题')
}

const engine=process.argv[2]||'chrome'
const mode=process.argv[3]||'dist'
const width=Number(process.argv[4])||1366
const site=mode==='file'?null:await serve()
const browser=await openBrowser(engine)
const p=await browser.newPage({viewport:{width,height:width<700?844:950},timezoneId:'Asia/Shanghai'})
const monitor=observe(p)
try {
  if(site) {
    await p.goto(site.url)
    await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:15000})
    // Playwright 的 WebKit 离线开关会连本机资源和缓存入口都阻止，改为停止服务器。
    if(engine==='webkit') await site.stop()
    else await p.context().setOffline(true)
    await p.reload()
  } else {
    await p.route(/^https?:/,route=>route.abort())
    if(engine!=='webkit') await p.context().setOffline(true)
    await p.goto(single)
  }
  console.log(engine,mode,width,'px')
  await practice(p)
  await assessment(p)
  await uploadChecks(p)
  await transfer(p,engine)
  monitor.check()
  assert.equal(monitor.failed.length,0)
  console.log('✓ 没有外部请求、失败请求或控制台错误')
} catch(e) {
  await errorReport(p,monitor)
  throw e
} finally {
  await browser.close()
  if(engine!=='webkit') await site?.stop()
}
