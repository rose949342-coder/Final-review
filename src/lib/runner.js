import {state,saveSession,getSession,local} from './store.js'
import {createSession,finish,result,hasValue,ratio,retryIds} from './study.js'
import {selectPractice,looseQuestions} from './courses.js'
import {go,toast,confirmAction,modal,icon,h,closeModal,duration} from './ui.js'
import {quizPage,answerPage} from '../views/quiz.js'
import {filterInfo,mistakeList} from '../views/practice.js'

let active=null, lastTick=0, clock, paused=false, card=false
let draftWrite=Promise.resolve()
const now=()=>Date.now()
export async function start(options) {
  const session=createSession(options)
  await saveSession(session)
  go('quiz/'+session.id)
}
export async function beginChoice(action,key,args,from) {
  const {index,stats}=state
  const pick=(ids,count)=>selectPractice(index,state.materials,stats,ids,count)
  const ids=[...index.q.keys()]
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
  if(action==='wrong-all') return start({kind:'wrong',ids:retryIds(mistakeList(...args).map(m=>m.id)),title:'错题重练'})
  if(action==='start-exam') {
    const paper=index.content.papers.find(p=>p.id===key)
    return start({kind:'exam',ids:paper.questionIds,paperId:paper.id,title:paper.name})
  }
  if(action==='retry'||action==='redo-wrong') {
    const s=getSession(key)
    if(action==='redo-wrong') return start({kind:'wrong',ids:retryIds(result(index,s).rows.filter(r=>r.graded&&!r.correct).map(r=>r.question.id)),title:'错题重练'})
    if(s.kind==='exam'){
      const draft=state.sessions.find(v=>v.kind==='exam'&&v.paperId===s.paperId&&!v.finishedAt)
      if(draft) return go('quiz/'+draft.id)
    }
    return start({kind:s.kind,ids:s.ids,title:s.title,paperId:s.paperId,from:s.from})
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
  if(!active||active.finishedAt) return
  tick()
  active.updatedAt=now()
  await saveSession(copyDraft(active),grade)
}

export function openQuiz(session) {
  active=copyDraft(session)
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
    paused=document.querySelector('#dialog').open
  }
}
export function resumeClock() {
  if(active) {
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
  document.querySelector('#main').innerHTML=quizPage(active,card)
  revealQuestion()
  if(top) {
    window.scrollTo(0,0)
    document.querySelector(card?'.number-cell.active':'#stem')?.focus({preventScroll:true})
  }
}

export function inputBlank(raw) {
  if(!active) return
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

export async function quizAction(action,n) {
  if(!active||active.finishedAt) return
  const s=active, i=s.index, q=state.index.q.get(s.ids[i]), a=s.answers[i]
  if(action==='pause') {
    tick()
    paused=true
    modal('练习已暂停',`<div class="pause-time">${icon('Timer',29)} ${duration(s.duration)}</div><p class="small">计时已暂停，当前进度会保留在本机。</p>`,
      '<button class="btn primary" data-act="close">继续答题</button>')
    await persist()
    return
  }
  if(action==='finish') {
    await draftWrite
    if(active!==s) return
    const r=result(state.index,s)
    const exam=s.kind==='exam'
    const missing=r.total-r.answered
    const message=missing?`还有 ${missing} 道题未答。${exam?'未答题按 0 分计算。':'未答题不加入错题本。'}`:`已回答全部 ${r.total} 道题。`
    confirmAction(exam?'确认交卷？':'结束本次练习？',
      message+(exam?'交卷后将生成掌握度报告，答案无法再修改。':'已选但未确认的答案会一并判分。'),async()=>{
        if(active!==s) return
        tick()
        const completed=finish(s)
        await saveSession(completed,true)
        active=completed
        clearInterval(clock)
        go('report/'+s.id)
      },exam?'确认交卷':'确认结束')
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
  } else if(action==='answer'&&!a?.gradedAt) {
    let value=[n]
    if(q.type==='multiple') value=a?.value.includes(n)?a.value.filter(v=>v!==n):[...(a?.value||[]),n].sort()
    grade=s.kind!=='exam'&&q.type!=='multiple'
    s.answers[i]=value.length?{value,gradedAt:grade?now():null}:null
  } else if(action==='grade'&&!a?.gradedAt&&s.kind!=='exam'&&hasValue(a?.value)) {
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
  if(!active||card||event.altKey||event.metaKey||event.ctrlKey||document.querySelector('dialog[open]')) return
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
