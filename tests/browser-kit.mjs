import {mkdir,access} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {preview} from 'vite'
import assert from 'node:assert/strict'

await mkdir('.verify',{recursive:true})
if (!process.env.PLAYWRIGHT_BROWSERS_PATH) {
  try {await access('.verify/browsers'); process.env.PLAYWRIGHT_BROWSERS_PATH=resolve('.verify/browsers')} catch {}
}
const {chromium,webkit}=await import('playwright-core')
export async function openBrowser(engine='chrome',args={}) {
  if(engine==='webkit') return webkit.launch(args)
  return chromium.launch({...args,channel:engine})
}
export const single=pathToFileURL(resolve('delivery/复习屿.html')).href
export async function serve() {
  const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'})
  return {url:`http://127.0.0.1:${server.httpServer.address().port}/`,stop:()=>server.close()}
}
export function observe(p,{allow=[],expectedErrors=[]}={}) {
  const errors=[],external=[],failed=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.stack||e.message))
  p.on('console',e=>{if(e.type()==='error'&&!expectedErrors.some(s=>e.text().includes(s))) errors.push(e.text().slice(0,300))})
  p.on('request',r=>{
    const url=r.url()
    if(/^https?:/.test(url)&&!url.startsWith('http://127.0.0.1:')&&!allow.some(s=>url.startsWith(s))) external.push(url.slice(0,150))
  })
  p.on('requestfailed',r=>failed.push(r.url().slice(0,140)))
  return {errors,external,failed,check(){
    assert.deepEqual(external,[],'检测到意外外部请求')
    assert.deepEqual(errors,[],'浏览器控制台错误')
  }}
}
export function actions(p) {
  const first=s=>p.locator(s).first()
  const wait=s=>first(s).waitFor({state:'visible'})
  const text=s=>first(s).innerText()
  const click=s=>first(s).click()
  const act=(name,extra='')=>click(`[data-act="${name}"]${extra}`)
  const nav=async page=>{
    if(await p.locator('dialog[open]').count())await click('dialog [data-act="close"]')
    await click(`nav [href="#/${page}"]`)
    await wait(`body[data-page="${page.split('/')[0]}"] main`)
  }
  const loadTestData=async(data)=>{
    const content=data||(await import('./shape.mjs')).default
    await click('.local-link')
    await first('#package-file').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(content))})
    await click('#accept')
    await wait('.hero-actions [data-act="quick"]')
  }
  const documents=async(pane='file')=>{
    await nav('practice')
    await act('import-material')
    await wait('.import-dialog[open]')
    if(pane!=='file')await act('file-mode','[data-key="'+pane+'"]')
  }
  const confirmDocument=async(subject,topics)=>{
    await wait('#import-review')
    await first('#import-review [name=subject]').fill(subject)
    if(topics)await first('#import-review [name=topics]').fill(topics)
    await click('#save-doc')
    await p.locator('#dialog[open]').waitFor({state:'detached'})
    await documents('list')
    await click('.material-row a')
    await wait('.finding-list')
  }
  const done=async()=>{
    await act('finish')
    await click('#accept')
    await wait('.report-summary')
  }
  const shot=async(label,fullPage=true)=>{
    if(process.env.SCREENSHOTS) await p.screenshot({path:`.verify/${process.env.SCREENSHOTS}-${label}.png`,fullPage})
  }
  const fit=async(label)=>{
    const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
    assert.ok(overflow<=1,`${label} 页面横向溢出 ${overflow} px`)
  }
  const download=async(name,target)=>{
    const file=p.waitForEvent('download')
    await act(name)
    const saved=await file
    await saved.saveAs(target)
    return saved.suggestedFilename()
  }
  const enter=async()=>{
    await wait('.cover .enter-link')
    await click('.enter-link')
    await wait('.hero')
  }
  return {first,wait,text,click,act,nav,done,shot,fit,download,enter,loadTestData,documents,confirmDocument}
}
export async function errorReport(page,monitor) {
  if(page.isClosed()) return
  console.error(page.url(),monitor,await page.locator('body').innerText().then(t=>t.slice(0,700)).catch(()=>''))
  await page.screenshot({path:'.verify/interrupted.png',fullPage:true}).catch(()=>{})
}
