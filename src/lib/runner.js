import {state,saveSession,getSession,local} from './store.js'
import {createSession,finish,result,hasValue,ratio,sessionPath} from './study.js'
import {selectPractice,looseQuestions} from './courses.js'
import {go,toast,icon,h,closeModal,duration} from './ui.js'
import {manyChoices,needsModel,gradingNotice,hasReference} from './items.js'
import {awaitingGrade,gradeBatches} from './grading.js'
import {gradeMissing} from './grader.js'
import {settings,ready} from './model.js'
import {stopTeaching} from '../views/teaching.js'
import {selectCards} from '../views/self-study.js'
import {quizPage,answerPage} from '../views/quiz.js'
import {filterInfo,mistakeList} from '../views/practice.js'

let active=null, lastTick=0, clock, paused=false, card=false
let draftWrite=Promise.resolve(),finalWrite=null,job=null,prompt=''
const now=()=>Date.now()
export async function start(options) {
  const session=createSession(options)
  await saveSession(session)
  go(sessionPath(session))
}
export async function beginChoice(action,key,args,from) {
  const {index,stats}=state
  const pick=(ids,count)=>selectPractice(index,state.materials,stats,ids,count)
  const ids=[...index.q.keys()]
  if(action==='study-cards') {
    const chapter=document.querySelector('#card-chapter')?.value
    const kind=document.querySelector('#card-kind')?.value
    const list=selectCards(key,chapter,kind)
    const title=key?index.byTopic.get(key)?.name+' · 自测':'原题自测'
    return start({ids:list.map(q=>q.id),title,selfStudy:true,from})
  }
  if(action==='skip-paper') {
    closeModal()
    const pool=looseQuestions(index,state.materials,stats)
    if(!pool.length)return toast('还没有可用于组卷的零散题，请先导入题库或历年真题。',true)
    return start({kind:'exam',ids:pool,title:'综合诊断 · 零散题组卷'})
  }
  if(action==='quick') {
    if(!ids.length)return go('practice/import')
    const pool=index.topics.flatMap(t=>index.groups.get(t.id).slice(0,1))
    const basic=ids.filter(id=>index.q.get(id).difficulty===1)
    const candidates=[...new Set([...pool,...basic,...ids])]
    return start({ids:pick(candidates,5),title:'快速练习'})
  }
  if(action==='chapter') {
    const c=index.chapters.find(c=>c.id===key)
    return start({ids:pick(c.ids,c.ids.length),title:c.name})
  }
  if(action==='topic') {
    const topic=index.byTopic.get(key)
    return start({ids:pick(index.groups.get(key),10),title:topic.name,from})
  }
  if(action==='wrong-one') return start({kind:'wrong',ids:[key],title:'错题重练'})
  if(action==='wrong-all') return start({kind:'wrong',ids:mistakeList(...args).map(m=>m.id),title:'错题重练'})
  if(action==='start-exam') {
    const paper=index.content.papers.find(p=>p.id===key)
    return start({kind:'exam',ids:paper.questionIds,paperId:paper.id,title:paper.name})
  }
  if(action==='retry'||action==='redo-wrong') {
    const s=getSession(key)
    if(action==='redo-wrong') return start({kind:'wrong',ids:result(index,s).rows.filter(r=>r.graded&&!r.correct).map(r=>r.question.id),title:'错题重练'})
    if(s.kind==='exam'){
      const draft=state.sessions.find(v=>v.kind==='exam'&&v.paperId===s.paperId&&!v.finishedAt)
      if(draft) return go('quiz/'+draft.id)
    }
    return start({kind:s.kind,ids:s.ids,title:s.title,paperId:s.paperId,from:s.from,selfStudy:s.selfStudy})
  }
}
export async function startFiltered(form) {
  const {filters,ids,count,title}=filterInfo(form)
  local.set('filters',filters)
  await start({title,ids:selectPractice(state.index,state.materials,state.stats,ids,count,filters.order)})
}
function tick() {
  const time=now()
  if(active&&lastTick&&!paused) active.duration+=Math.max(0,time-lastTick)
  lastTick=time
  const label=document.querySelector('#clock')
  if(active&&label) label.textContent=duration(active.duration)
}
// 答案以整项替换，题号列表和标记数组只读。快照无需深拷贝整份答卷。
const copyDraft=s=>({...s,answers:s.answers.slice()})
async function persist(grade=false) {
  // 提交事务进行中切到其他页签或路由时，等待同一笔写入，避免旧草稿覆盖成绩。
  if(finalWrite)return finalWrite
  if(!active||active.finishedAt) return
  tick()
  active.updatedAt=now()
  await saveSession(copyDraft(active),grade)
}

export function openQuiz(session) {
  active=copyDraft(session)
  prompt=''
  draftWrite=Promise.resolve()
  paused=document.hidden
  lastTick=now()
  card=false
  clearInterval(clock)
  clock=setInterval(tick,1000)
  return quizPage(active)
}
export async function leaveQuiz() {
  if(!active) return
  clearInterval(clock)
  job?.abort()
  job=null
  prompt=''
  const saving=persist()
  active=null
  lastTick=0
  await saving
}
export function quizHidden() {
  if(!active) return
  if(document.hidden) {
    tick()
    paused=true
    persist().catch(e=>toast(e.message,true))
  } else {
    lastTick=now()
    paused=!!prompt||document.querySelector('#dialog').open
  }
}
export function resumeClock() {
  if(active&&!prompt) {
    lastTick=now()
    paused=document.hidden
  }
}
export function turnAnswers(page) {
  return answerPage(active,card,page)
}
export function revealQuestion() {
  const cell=document.querySelector('.number-cell.active')
  if(!cell)return
  const grid=cell.parentNode
  if(grid.scrollHeight<=grid.clientHeight)return
  const offset=cell.getBoundingClientRect().top-grid.getBoundingClientRect().top
  grid.scrollTop+=offset-(grid.clientHeight-cell.offsetHeight)/2
}
function repaint(top=false) {
  if(!active) return
  stopTeaching()
  document.querySelector('#main').innerHTML=quizPage(active,card)
  revealQuestion()
  if(top) {
    window.scrollTo(0,0)
    document.querySelector(card?'.number-cell.active':'#stem')?.focus({preventScroll:true})
  }
}

export function inputBlank(raw) {
  if(!active||job||prompt) return
  const i=active.index
  if(active.answers[i]?.gradedAt) return
  const wasFilled=!!active.answers[i]
  const filled=!!raw.trim()
  active.answers[i]=filled?{value:[raw],gradedAt:null}:null
  const cell=document.querySelector('.number-cell.active')
  cell?.classList.toggle('answered',filled)
  cell?.setAttribute('aria-label',`第 ${i+1} 题${active.marks.includes(i)?'，已标记':''}，${filled?'已答':'未答'}`)
  const grade=document.querySelector('[data-act="grade"]')
  if(grade) grade.disabled=!filled
  const count=document.querySelector('[data-answered]')
  const answered=Number(count?.textContent||0)+Number(filled)-Number(wasFilled)
  const next=document.querySelector('[data-act="find-open"]')
  if(next)next.disabled=answered===active.ids.length
  if(count) count.textContent=answered
  const bar=document.querySelector('.question-top [role="progressbar"]')
  if(bar&&active.kind==='exam'){
    const percent=ratio(answered,active.ids.length)
    bar.setAttribute('aria-valuenow',percent)
    bar.firstElementChild.style.width=percent+'%'
  }
  draftWrite=persist().catch(e=>toast(e.message,true))
}

// 提交、等待和重试都留在当前答题页。离开路由会中止请求，旧响应不会写进另一个学科。
function showPrompt(mode,body) {
  tick()
  prompt=mode
  paused=true
  const el=document.querySelector('#quiz-notice')
  el.hidden=false
  el.innerHTML=body
  document.querySelector('.quiz-tools').inert=true
  document.querySelector('.quiz-layout').inert=true
  document.querySelector('.quiz-layout').hidden=mode==='pause'
  el.focus({preventScroll:true})
  el.scrollIntoView({block:'nearest'})
}
function dismiss() {
  prompt=''
  resumeClock()
  const el=document.querySelector('#quiz-notice')
  el.hidden=true
  el.replaceChildren()
  document.querySelector('.quiz-tools').inert=false
  const layout=document.querySelector('.quiz-layout')
  layout.inert=false
  layout.hidden=false
  document.querySelector(card?'.number-cell.active':'#stem')?.focus({preventScroll:true})
}
const resumeButton=label=>`<button type="button" data-act="dismiss-quiz" class="btn plain sm">${label}</button>`
function confirmFinish(s) {
  const r=result(state.index,s)
  const exam=s.kind==='exam'
  const missing=r.total-r.answered
  const pending=awaitingGrade(state.index,s)
  const message=missing?`还有 ${missing} 道题未答。${exam?'未答题按 0 分计算。':'未答题不加入错题本。'}`:`已回答全部 ${r.total} 道题。`
  const config=settings()
  const title=exam?'确认交卷？':s.selfStudy?'结束本次自测？':'结束本次练习？'
  const questions=pending.map(i=>state.index.q.get(s.ids[i]))
  const notice=gradingNotice(questions)
  let setup=false,detail=''
  if(pending.length) {
    if(!ready(config)) {
      setup=true
      detail=`有 ${pending.length} 道已答题需要模型判分。请先启用个人模型，作答已保留。`
    }else {
      try {
        const batches=gradeBatches(state.index,s,pending,config.maxChars).length
        detail=`将向 ${h(config.model)} 发送 ${pending.length} 道题的题干、选项、学科、知识点${questions.some(hasReference)?'、主观题参考答案':''}和你的作答。预计请求 ${batches} 次，服务商可能收费。`
      }catch(error) {
        setup=true
        detail=h(error.message)
      }
    }
  }else if(s.answers.some(a=>a?.verdict))detail='沿用本次已完成的评分，无需再次发送。'
  const target=setup?`<a class="btn primary sm" href="#/settings/model/quiz/${s.id}">去设置模型</a>`:
    `<button class="btn primary sm" data-act="confirm-finish" id="accept">${pending.length?'确认并提交判分':exam?'确认交卷':'确认结束'}</button>`
  showPrompt('finish',`<h2>${title}</h2><p>${message}${exam?'交卷后将生成掌握度报告，答案无法再修改。':'已填写但未确认的答案会一并判分。'}</p>
    ${detail?`<p class="grading-copy">${notice}${detail}</p>`:''}
    <div class="actions">${resumeButton('返回作答')}${target}</div>`)
}
export function cancelMarking() {
  job?.abort()
}
async function mark(s,only) {
  const controller=new AbortController()
  job=controller
  const same=()=>active===s&&job===controller
  const single=only!=null
  const pending=awaitingGrade(state.index,s,only)
  try {
    if(pending.length) {
      showPrompt('grading',`<h2>正在判分</h2><p id="grading-status" role="status"></p><p class="grading-copy">${gradingNotice(pending.map(i=>state.index.q.get(s.ids[i])))}</p>
        <button class="btn plain sm" data-act="stop-marking">停止并保留作答</button>`)
      await gradeMissing(s,only,controller.signal,async updates=>{
        if(!same())return
        for(const {i,verdict} of updates)s.answers[i]={...s.answers[i],verdict}
        await persist()
      },(n,total,size)=>{
        document.querySelector('#grading-status').textContent=`正在评阅 ${size} 道题，进度 ${n} / ${total} 批。${total>1?'每批结果都会保存在本机。':''}`
      })
    }
    if(!same())return
    controller.signal.throwIfAborted()
    if(awaitingGrade(state.index,s,only).length)throw Error('还有未完成的模型评分，请重试。')
    tick()
    if(single) {
      const prior=s.answers[only]
      s.answers[only]={...prior,gradedAt:now()}
      try {await persist(true)}catch(e){s.answers[only]=prior;throw e}
      if(!same())return
      prompt=''
      resumeClock()
      repaint()
      document.querySelector('.feedback')?.scrollIntoView({block:'nearest'})
    }else {
      const completed=finish(s)
      const stop=document.querySelector('[data-act="stop-marking"]')
      if(stop)stop.disabled=true
      finalWrite=saveSession(completed,true)
      try {await finalWrite}finally{finalWrite=null}
      if(!same())return
      active=completed
      clearInterval(clock)
      go('report/'+s.id)
    }
  } catch(error) {
    if(!same())return
    const left=awaitingGrade(state.index,s,only).length
    const reason=controller.signal.aborted?'已停止请求。':error.message
    showPrompt('retry',`<h2>${single?'本题暂未计分':'还没有交卷'}</h2><p role="alert">${h(reason)}</p>
      <p>${left?'还需评阅 '+left+' 道题。':''}原作答仍在，未完成的评分不会算作答错。</p>
      <div class="actions">${resumeButton('返回作答')}<a class="link" href="#/settings/model/quiz/${s.id}">模型设置</a>
      <button type="button" class="btn primary sm" data-act="${single?'retry-grade':'confirm-finish'}">重试判分</button></div>`)
  } finally {
    if(job===controller)job=null
  }
}

export async function quizAction(action,n) {
  if(!active||active.finishedAt||job) return
  const s=active,i=s.index,q=state.index.q.get(s.ids[i]),a=s.answers[i]
  if(prompt) {
    if(action==='dismiss-quiz')return dismiss()
    if(action==='confirm-finish'&&['finish','retry'].includes(prompt))return mark(s)
    if(action==='retry-grade'&&prompt==='retry')return mark(s,i)
    return
  }
  if(action==='pause') {
    showPrompt('pause',`<h2>计时已暂停</h2><div class="pause-time">${icon('Timer',29)} ${duration(s.duration)}</div>
      <p>当前进度会保留在本机。</p>${resumeButton('继续答题')}`)
    await persist()
    return
  }
  if(action==='finish') {
    await draftWrite
    if(active===s)confirmFinish(s)
    return
  }
  if(action==='find-open'||action==='find-mark') {
    const marks=new Set(s.marks)
    for(let step=1;step<=s.ids.length;step++) {
      const pos=(i+step)%s.ids.length
      if(action==='find-open'?!hasValue(s.answers[pos]?.value):marks.has(pos)) {
        action='jump'
        n=pos
        break
      }
    }
  }
  const before=copyDraft(s)
  let grade=false
  if(action==='card') card=!card
  else if(action==='jump') {
    if(n<0||n>=s.ids.length) return
    s.index=n
    card=false
  } else if(action==='mark') {
    s.marks=s.marks.includes(i)?s.marks.filter(m=>m!==i):[...s.marks,i]
  } else if(action==='clear-choice'&&a&&!a.gradedAt&&q.options.length) {
    s.answers[i]=null
  } else if(action==='answer'&&!a?.gradedAt) {
    if(!Number.isInteger(n)||n<0||n>=q.options.length)return
    let value=[n]
    if(manyChoices(q)) value=a?.value.includes(n)?a.value.filter(v=>v!==n):[...(a?.value||[]),n].sort()
    grade=s.kind!=='exam'&&!manyChoices(q)&&!needsModel(q)
    s.answers[i]=value.length?{value,gradedAt:grade?now():null}:null
  } else if(action==='grade'&&!a?.gradedAt&&s.kind!=='exam'&&hasValue(a?.value)) {
    if(needsModel(q))return mark(s,i)
    grade=true
    s.answers[i]={...a,gradedAt:now()}
  } else return
  try {
    if(action!=='card') await persist(grade)
  } catch(e) {
    if(active===s) active=before
    throw e
  }
  if(active===s) {
    repaint(action==='jump'||action==='card')
    if(grade) document.querySelector('.feedback')?.scrollIntoView({block:'nearest'})
    if(action==='answer'&&!grade) document.querySelector(`[data-act="answer"][data-n="${n}"]`)?.focus({preventScroll:true})
  }
}
export function quizKey(event) {
  if(active&&prompt&&!job&&event.key==='Escape'){dismiss();return}
  if(!active||job||prompt||card||event.altKey||event.metaKey||event.ctrlKey||document.querySelector('dialog[open]')) return
  if(event.target.id==='blank'){
    if(event.key==='Enter'&&!event.isComposing) document.querySelector('[data-act="grade"]')?.click()
    return
  }
  if(event.isComposing||event.target.matches?.('input,textarea,select,[contenteditable]'))return
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    const pos=active.index+(event.key==='ArrowLeft'?-1:1)
    if(pos>=0&&pos<active.ids.length) {
      event.preventDefault()
      document.querySelector(`[data-act="jump"][data-n="${pos}"]`)?.click()
    }
  } else if(/^[a-j1-9]$/i.test(event.key)){
    const n=Number(event.key)-1
    document.querySelector(`[data-act="answer"][data-n="${Number.isNaN(n)?event.key.toUpperCase().charCodeAt(0)-65:n}"]`)?.click()
  }
}
