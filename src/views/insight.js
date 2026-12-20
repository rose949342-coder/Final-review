import {cacheInfo,settings,suggest,ready} from '../lib/model.js'
import {h,icon} from '../lib/ui.js'
let current=null
export function clearInsight() {
  current?.controller.abort()
  current=null
}
export function insight(kind,body) {
  current={kind,body,controller:new AbortController()}
  return '<section id="insight" class="panel insight" hidden></section>'
}
const titles={report:'报告解读',plan:'每周建议',material:'重点归纳'}
const descriptions={report:'各考点和章节的诊断统计',plan:'目标和每周任务',material:'本份资料的文字和匹配考点'}
function paint(saved,exact,err='',loading=false) {
  const el=document.querySelector('#insight')
  if(!current||!el) return
  const {kind}=current
  const config=settings()
  const canSend=ready(config)
  el.hidden=!saved&&!config.enabled
  el.innerHTML=`<div class="row"><h3>${icon('NotebookPen',18)}模型辅助 · ${titles[kind]}</h3>${saved?'<small>已存本地</small>':''}</div>
    ${saved?`<ul>${saved.lines.map((line,i)=>`<li>${kind==='plan'?'第 '+(i+1)+' 周　':''}${h(line)}</li>`).join('')}</ul>`:''}
    ${err?`<p class="error-text" role="alert">${h(err)}</p>`:''}
    ${canSend&&!exact?`<div class="model-tip"><small>主动生成时，将把${descriptions[kind]}发送至 ${h(new URL(config.endpoint).host)}。每次请求计入今日额度。</small><button class="btn soft sm" data-act="suggest" ${loading?'disabled':''}>${loading?'正在生成…':saved?'用当前模型生成':'生成解读'}</button></div>`:''}
    ${config.enabled&&!canSend&&!saved?'<a class="link" href="#/settings/model">请在设置中重新填写 Key</a>':''}`
}
export async function mountInsight() {
  if(!current||!document.querySelector('#insight')) return
  const ref=current
  try {
    const {saved,exact}=await cacheInfo(ref.kind,ref.body)
    if(ref===current) {
      ref.saved=saved
      paint(saved,exact)
    }
  } catch(e) {if(ref===current&&settings().enabled) paint(null,null,e.message)}
}
export async function getSuggestion() {
  const ref=current
  if(!ref) return
  paint(ref.saved,null,'',true)
  try {
    const data=await suggest(ref.kind,ref.body,settings(),ref.controller.signal)
    if(ref===current) paint(data,data)
  } catch(e) {
    if(ref===current) paint(ref.saved,null,e.message)
  }
}
