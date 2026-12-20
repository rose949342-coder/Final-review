import assert from 'node:assert/strict'
import {actions,observe,openBrowser,errorReport,single} from './browser-kit.mjs'
import {readFile} from 'node:fs/promises'
import {validateContent} from '../src/lib/validate.js'
import {templates} from '../src/lib/templates.js'

// 合成一份完全不同的学科，用于验证所有页面都由数据驱动，不作为教研内容发布。
const chapters=['文本阅读','段落结构','写作表达'].map((name,i)=>({
  id:'ch-'+i,name,weight:i===2?2:1,topics:[{id:'kt-'+i,name:['主题提取','承上启下','句式选择'][i],keywords:[['中心主旨','主题'],['过渡句'],['句式']][i]}]
}))
const questions=Array.from({length:24},(_,i)=>({
  id:'item-'+i,topicId:'kt-'+(i%3),type:'single',stem:'替换测试题 '+(i+1)+'，请选择「练习」。',
  options:['练习','其他'],answer:[0],difficulty:1+(i%3),year:null,explanation:'测试解析 '+(i+1)
}))
const input={kind:'review.content',version:1,id:'replace-test',example:false,
  subject:'阅读与写作（替换测试）',previewSubject:'预留学科',questions,chapters,
  papers:[{id:'exam-read',name:'跨包诊断卷',questionIds:questions.slice(2,22).map(q=>q.id)}],
  templates:templates.map((t,i)=>({...t,id:'choice-'+i,name:'自定节奏 '+(i+1),actions:['通读原文','分段阅读','核对修辞']})),
  samples:[{id:'one',name:'段落结构讲义',unit:'节',pages:['主题提取\n中心主旨','第二节 过渡句\n承上启下的作用。']}],
}
const root=validateContent(input)
const browser=await openBrowser(process.argv[2]||'chrome')
const p=await browser.newPage({viewport:{width:360,height:784}})
const monitor=observe(p)
const {act,first,wait,click,nav,text,done,fit,download}=actions(p)
const upload=async data=>{
  await click('.local-link')
  await wait('.setting-group')
  await first('#package-file').setInputFiles({name:'input.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await click('#accept')
  await wait('.hero')
}
try {
  await p.goto(single)
  await actions(p).enter()
  await upload(input)
  await p.reload()
  await wait('.hero')
  await fit('内容包首页')
  assert.equal(await text('.hero-subject'),input.subject)
  assert.ok(!(await text('#main')).includes('示例题库'))
  assert.equal(await p.locator('.journey li').count(),3)
  await act('subject')
  await wait('.subject-card.selected')
  assert.doesNotMatch(await text('#dialog'),/预留学科/)
  await act('close')
  await nav('practice')
  assert.equal(await p.locator('.chapter-main').count(),3)
  await first('[name=chapter]').selectOption('ch-1')
  assert.equal(await text('#matches'),'匹配 8 题，练习 8 题')
  await first('[name=type][value=multiple]').check()
  assert.ok(await first('#filters [type=submit]').isDisabled())
  await click('[form=filters]')
  assert.equal(await text('#matches'),'匹配 24 题，练习 10 题')
  await actions(p).documents('list')
  await click('.samples a')
  await wait('.finding')
  await p.locator('.finding').filter({hasText:'承上启下'}).locator('.source-links button').click()
  await wait('#source-select')
  assert.equal(await first('#source-select').inputValue(),'1')
  await act('close')
  await act('topic')
  await wait('#stem')
  assert.ok((await text('#stem')).startsWith('替换测试题'))
  await act('answer')
  await wait('.feedback.ok')
  await done()
  await click('[href^="#/material/"]')
  await wait('.finding')
  await nav('exam')
  await act('start-exam')
  await act('answer')
  await wait('.option.selected')
  await done()
  await fit('三章诊断报告')
  assert.equal(await text('.score strong'),'5')
  assert.equal(await p.locator('.chart-row').count(),3)
  await click('[href*="#/plan/new/"]')
  await click('#plan-form [type=submit]')
  await wait('.task-row')
  await click('[href="#/plan/week/2"]')
  await wait('.week-tab.selected[href="#/plan/week/2"]')
  await act('topic')
  await wait('#stem')
  await act('answer')
  await wait('.feedback.ok')
  await done()
  await click('[href="#/plan/week/2"]')
  await wait('.week-tab.selected[href="#/plan/week/2"]')
  await click('.local-link')
  await download('export-content','.verify/replaced-content.json')
  const result=JSON.parse(await readFile('.verify/replaced-content.json','utf8'))
  assert.deepEqual(result,root)
  assert.ok(!JSON.stringify(result).includes('高等数学'))
  monitor.check()
  console.log('✓ 360px 替换学科并重载：3 章、24 题、1 套卷、独立模板与资料，知识点、诊断、计划原周返回和再导出全部通过。')
} catch(e){await errorReport(p,monitor);throw e}
finally {await browser.close()}
