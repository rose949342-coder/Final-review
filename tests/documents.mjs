import assert from 'node:assert/strict'
import {slides} from './formats.mjs'
import JSZip from 'jszip'
import {single,openBrowser,observe,actions,errorReport} from './browser-kit.mjs'

const browser=await openBrowser('chrome')
const p=await browser.newPage({viewport:{width:1366,height:885}})
const mon=observe(p)
const {nav,click,wait,text,first,act}=actions(p)
try {
  // 只生成合成的本地测试文件，避免将真实资料写入回归测试。
  const sheet=await browser.newPage()
  await sheet.setContent('<!doctype html><style>section{break-after:page}</style>'+Array.from({length:120},(_,i)=>
    '<section><h2>第 '+(i+1)+' 页</h2><p>导数定义与差商。'+(i===119?'定积分的上下限与单调性。':'基本导数与链式法则。')+'</p></section>').join(''))
  const many=await sheet.pdf({format:'A4'})
  await sheet.setContent('<!doctype html><svg width="180" height="180"><circle r="64" cx="70" cy="80"/></svg>')
  const picture=await sheet.pdf({format:'A4'})
  await sheet.close()
  await p.context().setOffline(true)
  await p.goto(single)
  await actions(p).enter()
  await actions(p).documents()
  async function put(name,buffer) {
    await first('#document-file').setInputFiles({name,mimeType:'application/octet-stream',buffer})
  }
  await put('无文字.pdf',picture)
  await wait('#parse-result .error-text')
  assert.match(await text('#parse-result'),/扫描件/)
  await put('无法读取.pdf',Buffer.from('PDF'))
  await p.locator('#parse-result').filter({hasText:'损坏'}).waitFor()
  await put('太长的表格.csv',Buffer.from('字,段\n'.repeat(601)))
  await p.locator('#parse-result').filter({hasText:'600'}).waitFor()
  for(const mark of [0,16,35]) {
    await put('先取消.pdf',many)
    const button=await first('[data-act=cancel-parse]').elementHandle()
    if(mark) await p.waitForFunction(value=>document.querySelector('#parse-result progress')?.value>=value,mark)
    assert.ok(await button.evaluate(node=>node.isConnected),'页码更新时取消按钮被重新创建')
    await button.click()
    await button.dispose()
    await p.waitForFunction(()=>!document.querySelector('#dropzone').disabled)
    assert.equal(await p.locator('.delete-doc').count(),0)
  }
  const start=Date.now()
  await put('120页期末复习.pdf',many)
  await first('#import-review').waitFor({timeout:30000})
  await actions(p).confirmDocument('高等数学','导数定义、定积分')
  const ms=Date.now()-start
  assert.match(await text('.doc-heading'),/120 页/)
  await act('source')
  await first('#source-select').selectOption('119')
  assert.match(await text('.source-text'),/定积分/)
  await act('close')
  await actions(p).documents()
  const zip=await JSZip.loadAsync(await slides(['第一','第二','单调性与极值','第四']))
  const path='ppt/presentation.xml'
  const xml=await zip.file(path).async('string')
  const slots=xml.match(/<p:sldId\s[^>]*\/>/g)
  assert.equal(slots.length,4)
  let i=0
  zip.file(path,xml.replace(/<p:sldId\s[^>]*\/>/g,()=>slots[[2,1,0,3][i++]]))
  await put('原第三页调整到第一页.pptx',await zip.generateAsync({type:'nodebuffer'}))
  await actions(p).confirmDocument('高等数学','单调性与极值')
  await click('.source-links [data-n="0"]')
  assert.match(await text('.source-text'),/单调性与极值/)
  await act('close')
  await actions(p).documents()
  await put('带空行的文本.csv',Buffer.from('标题,内容\n\n第一章,函数值\n'))
  await actions(p).confirmDocument('高等数学','函数值')
  assert.match(await text('.source-links'),/第 3 行/)
  mon.check()
  console.log('✓ Chrome 断网，图形 PDF 和损坏文件转文字兜底，超长表格拒收，取消无残留。120 页 PDF 可查末页（本轮 '+ms+' ms），调整 PPTX 顺序、CSV 空行保留定位。')
} catch(e) {
  await errorReport(p,mon)
  throw e
} finally {await browser.close()}
