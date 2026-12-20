import {state,getSession} from '../lib/store.js'
import {teachingContext,teach} from '../lib/tutor.js'
import {typeName,referenceText} from '../lib/study.js'
import {materialKinds} from '../lib/courses.js'
import {ready} from '../lib/model.js'
import {h,icon,back,empty} from '../lib/ui.js'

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
  const setup=kind==='topic'?'settings/model/topic/'+el.dataset.key+'/'+el.dataset.origin:
    kind==='card'?'settings/model/quiz/'+el.closest('[data-session]').dataset.session:'settings/model'
  el.innerHTML=`<p class="explanation-loading" role="status">${icon('RefreshCw',17)}正在整理${title}…</p>`
  try {
    const item=await teach(ctx,controller.signal,force)
    if(controller.signal.aborted||!el.isConnected)return
    if(!item) {
      el.innerHTML=`<div class="teach-off"><p>${config.enabled?'请补充模型名称和 Key。':'开启个人模型后，可在这里查看'+title+'。'}</p><a class="btn primary sm" href="#/${setup}">模型设置${icon('ChevronRight',14)}</a></div>${sources(ctx)}`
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
      <div class="actions"><button type="button" class="btn soft sm" data-act="reteach">重试</button><a class="link" href="#/${setup}">模型设置</a></div>${sources(ctx)}`
  }finally{
    if(pending.get(el)===controller)pending.delete(el)
  }
}
function topicOrigin(path) {
  const [route,id]=path.split('/')
  if(['quiz','self','report'].includes(route)&&getSession(id))return [route+'/'+id,route==='report'?'返回报告':'返回作答']
  if(route==='mistakes')return [path,'返回错题本']
  if(route==='material')return [path,'返回资料']
  return ['practice','返回自由练习']
}
export function topicPage(key,...parts) {
  const {index}=state
  const topic=index.byTopic.get(key)
  if(!topic)return empty('BookOpen','找不到这个知识点','请切换到导入资料时的学科。',back('practice','返回自由练习'))
  const [origin,label]=topicOrigin(parts.join('/'))
  const chapter=index.chapters[topic.ci]
  const topics=chapter.topics
  const count=index.groups.get(key).length
  const cards=index.cards.filter(q=>q.topicId===key).length
  return `${back(origin,label)}
    <div class="cols reading-layout">
      <article class="panel open-lesson">
        <header><span>${h(index.content.subject)}　/　${h(topic.chapterName)}</span>
          <h1>${h(topic.name)}</h1></header>
        <div id="topic-reading" data-key="${key}" data-origin="${origin}" aria-live="polite"></div>
      </article>
      <aside class="reading-index">
        <div class="reading-actions"><h2>相关原题</h2>
          ${count?`<button class="btn primary block" data-act="topic" data-key="${key}">练习此知识点（${Math.min(count,10)} 题）${icon('ArrowRight',16)}</button>`:
            '<p class="small">还没有对应原题。导入练习后，可以从这里开始作答。</p><a class="btn plain block" href="#/practice/import">导入练习</a>'}
          ${cards?`<button class="btn plain block" data-act="study-cards" data-key="${key}">原题自测（${cards} 题）</button>`:''}
        </div>
        <div class="reading-catalog"><h2>本章知识点</h2>
          ${topics.map((t,i)=>`<a href="#/topic/${t.id}/${origin}" ${t.id===key?'aria-current="page"':''}><span>${String(i+1).padStart(2,'0')}</span>${h(t.name)}</a>`).join('')}
        </div>
      </aside>
    </div>`
}
export function explainTopic(key,force=false) {
  const topic=state.index.byTopic.get(key)
  const el=document.querySelector('#topic-reading')
  if(!topic||!el||key!==el.dataset.key)return
  return present(el,teachingContext(topic),force)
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
  const q=state.index.q.get(el.dataset.key)
  if(!q)return
  const card={...q,type:typeName(q),reference:q.answer.length?referenceText(q):''}
  return present(el,teachingContext(state.index.byTopic.get(card.topicId),null,undefined,card),force)
}
export function regenerate(button) {
  const card=button.closest('.card-reading')
  if(card)return explainCard(card,true)
  const detail=button.closest('.wrong-detail')
  return detail?explainWrong(detail,true):explainTopic(button.closest('#topic-reading').dataset.key,true)
}
