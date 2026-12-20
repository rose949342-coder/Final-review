import assert from 'node:assert/strict'
import {paragraphs as fileDoc} from './formats.mjs'
import {readFile} from 'node:fs/promises'
import {actions,observe,openBrowser,single,errorReport,serve} from './browser-kit.mjs'
import {readPackage} from '../src/lib/validate.js'

const engine=process.argv[2]||'chrome'
const mode=process.argv[3]||'file'
const browser=await openBrowser(engine)
const site=mode==='web'?await serve():null
const origin=site?.url||(mode==='dev'?'http://127.0.0.1:5198/':single)
const p=await browser.newPage({viewport:{width:1000,height:750},timezoneId:'Asia/Shanghai'})
const monitor=observe(p)
const {click,nav,text,first,act,wait,fit,documents,download}=actions(p)
const upload=async(name,data)=>first('#document-file').setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(data)})
const visible=async(s,t)=>p.locator(s).filter({hasText:t}).first().waitFor()
const submit=async()=>{
  await click('#save-doc')
  await p.locator('#import-review').waitFor({state:'detached'})
}
try {
  if(mode==='file')await p.route(/^https?:/,r=>r.abort())
  await p.goto(origin+'#/home')
  await wait('.journey')
  await documents()
  await upload('讲义.docx',await fileDoc(['学科：高等数学','知识点：函数单调性','在区间内用导数的符号判断单调性。']))
  await wait('#import-review')
  assert.equal(await first('#import-review [name=subject]').inputValue(),'高等数学')
  assert.equal(await first('#import-review [name=topics]').inputValue(),'函数单调性')
  await submit()
  await wait('.notes-panel')
  assert.equal(await p.locator('.chapter-main').count(),0)
  await act('explain-topic','[data-key]:visible')
  await visible('.explanation-refs','用导数的符号')
  await visible('.teach-off','模型设置')
  await click('main .back')
  await wait('.notes-panel')
  await act('import-exercise')
  await upload('700题.csv','学科,题干,选项A,选项B,答案,知识点\n'+Array.from({length:700},(_,i)=>'高等数学,原题编号'+i+',选项一,选项二,B,函数单调性').join('\n'))
  await visible('#check-summary','700 / 700')
  assert.equal(await p.locator('.import-question').count(),10)
  await act('check-next')
  assert.match(await text('.original-line'),/原题编号10/)
  await submit()
  await visible('.page-head','共 700 道题')
  await fit('合并大题库')
  await nav('exam')
  await visible('.exam-prompt','选出 20 道原题')
  await click('.exam-prompt .btn.primary')
  await visible('.past-note','此处导入历年试卷')
  const lines=['学科：高等数学','知识点：函数单调性','1. 试卷第一道原题','A. 甲 B. 乙','2. 试卷第二道原题','A. 丙 B. 丁','3. 【判断题】验证原文。']
  if(engine==='webkit')await upload('2022 真题.docx',await fileDoc(lines))
  else {
    const doc=await browser.newPage()
    await doc.setContent('<!doctype html><meta charset=utf-8>'+lines.map(line=>'<p>'+line+'</p>').join(''))
    await upload('2022 真题.pdf',await doc.pdf({format:'A4'}))
    await doc.close()
  }
  await visible('#check-summary','3 / 3')
  assert.ok(await first('#save-doc').isEnabled())
  await first('#keep-cards').uncheck()
  await visible('#check-summary','0 / 3')
  assert.ok(await first('#save-doc').isDisabled())
  await click('.key-sheet summary')
  await first('#answer-sheet').fill('1.A 2.B 3.正确')
  await act('apply-key')
  await visible('#check-summary','3 / 3')
  await submit()
  await visible('.paper','3 道题')
  await act('start-exam')
  await visible('#stem','试卷第一道原题')
  assert.equal(await p.locator('.number-cell').count(),3)
  await nav('home')
  await act('subject')
  assert.equal(await p.locator('.subject-card').filter({hasText:'高等数学'}).count(),1)
  assert.equal(await p.locator('[data-key=example]').count(),0)
  await act('close')
  await nav('practice')
  await visible('.page-head','703 道题')
  await click('.local-link')
  const file='.verify/files-'+engine+'-'+mode+'.json'
  await download('export',file)
  const data=readPackage(JSON.parse(await readFile(file,'utf8')))
  assert.equal(data.content.questions.length,703)
  assert.equal(data.sessions.length,1)
  assert.deepEqual(data.sessions[0].ids,data.content.papers[0].questionIds)
  assert.equal(data.materials.length,3)
  assert.equal(data.content.papers[0].year,2022)
  assert.equal(data.content.papers[0].questionIds.length,3)
  monitor.check()
  console.log('✓',engine,mode,'导入 DOCX、700 题 CSV、原卷、单独答案表，同名个人学科合并及个人原题备份。')
}catch(e){
  await errorReport(p,monitor)
  if(await p.locator('#dialog[open]').count())console.error((await text('#dialog')).slice(0,500))
  throw e
}finally{await browser.close();if(site)await site.stop()}
