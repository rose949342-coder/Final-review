import {state} from '../lib/store.js'
import {teachingContext,teach} from '../lib/tutor.js'
import {materialKinds} from '../lib/courses.js'
import {ready} from '../lib/model.js'
import {h,icon,modal} from '../lib/ui.js'

const pending=new Map()
export function stopTeaching(root=document) {
  for(const [el,controller] of pending) {
    if(!root.contains(el)&&el.isConnected)continue
    controller.abort()
    pending.delete(el)
  }
}
function sources(ctx) {
  const {refs}=ctx
  if(!refs.length)return '<p class="small explanation-origin">没有匹配的教案或考试重点，将按学科知识讲解。</p>'
  const kinds=[...new Set(refs.map(r=>materialKinds[r.kind]))]
  return `<details class="explanation-refs"><summary>${icon('FileText',16)}依据${kinds.join('和')} · ${refs.length} 处原文</summary>
    ${refs.map(r=>`<div><strong>${materialKinds[r.kind]} · ${h(r.name)} · ${r.position}</strong><p class="pre">${h(r.text)}</p></div>`).join('')}</details>`
}

async function present(el,ctx,force=false) {
  if(!el||pending.has(el))return
  const controller=new AbortController()
  pending.set(el,controller)
  const {config,kind}=ctx
  const title=kind==='topic'?'知识点解析':kind==='card'?'自测参考思路':'分步解题'
  el.innerHTML=`<p class="explanation-loading" role="status">${icon('RefreshCw',17)}正在整理${title}…</p>`
  try {
    const item=await teach(ctx,controller.signal,force)
    if(controller.signal.aborted||!el.isConnected)return
    if(!item) {
      el.innerHTML=`<div class="teach-off"><p>${config.enabled?'请补充模型名称和 Key。':'开启个人模型后，可在这里查看'+title+'。'}</p><a class="btn primary sm" href="#/settings/model">模型设置${icon('ChevronRight',14)}</a></div>${sources(ctx)}`
      const details=el.querySelector('details')
      if(details)details.open=true
      return
    }
    el.innerHTML=`<div class="lesson-head"><b>${icon('NotebookPen',18)}${title}</b><small>${h(config.model)}${item.cached?' · 已缓存':''}</small></div>
      <div class="lesson-steps">${item.lines.map((s,i)=>`<div><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span><p class="pre">${h(s)}</p></div>`).join('')}</div>
      ${sources(ctx)}
      <div class="lesson-foot"><small>模型讲解仅供参考，请核对原文。</small>${ready(config)?`<button type="button" data-act="reteach" class="link">${icon('RotateCcw',14)}重新生成</button>`:''}</div>`
  } catch(err) {
    if(controller.signal.aborted||!el.isConnected)return
    el.innerHTML=`<p class="error-text" role="alert">${h(err.message)}</p>
      <div class="actions"><button type="button" class="btn soft sm" data-act="reteach">重试</button><a class="link" href="#/settings/model">模型设置</a></div>${sources(ctx)}`
  }finally{
    if(pending.get(el)===controller)pending.delete(el)
  }
}
export function explainTopic(key,force=false) {
  const topic=state.index.byTopic.get(key)
  if(!topic)return
  const ctx=teachingContext(topic)
  const dialog=modal('知识点解析',`<div class="topic-heading"><small>${h(ctx.body.subject)}　/　${h(topic.chapterName)}</small><h2>${h(topic.name)}</h2></div>
    <div id="topic-reading" data-key="${key}" aria-live="polite"></div>`,'','lesson-dialog')
  return present(dialog.querySelector('#topic-reading'),ctx,force)
}
export function explainWrong(details,force=false) {
  const el=details.querySelector('.solution')
  if(!details.open) {
    stopTeaching(details)
    el.replaceChildren()
    return
  }
  const wrong=state.stats.mistakes.get(details.dataset.id)
  if(!wrong)return
  const q=state.index.q.get(wrong.id)
  return present(el,teachingContext(state.index.byTopic.get(q.topicId),wrong),force)
}
export function explainCard(el,force=false) {
  const card=state.index.content.cards?.find(row=>row.id===el.dataset.key)
  if(!card)return
  return present(el,teachingContext(state.index.byTopic.get(card.topicId),null,undefined,card),force)
}
export function regenerate(button) {
  const card=button.closest('.card-reading')
  if(card)return explainCard(card,true)
  const detail=button.closest('.wrong-detail')
  return detail?explainWrong(detail,true):explainTopic(button.closest('#topic-reading').dataset.key,true)
}
