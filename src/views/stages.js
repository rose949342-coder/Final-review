import {state,latestExam} from '../lib/store.js'
import {ratio,result} from '../lib/study.js'
import {completion} from '../lib/planner.js'
import {h,icon,panelTitle,bar} from '../lib/ui.js'

function steps() {
  const {sessions,plan,index}=state
  const draft=sessions.find(s=>!s.finishedAt&&s.kind==='practice')
  const examDraft=sessions.find(s=>!s.finishedAt&&s.kind==='exam')
  const exam=latestExam()
  const attempted=new Set(sessions.filter(s=>s.kind==='practice').flatMap(s=>s.ids.filter((_,i)=>s.answers[i]?.gradedAt)))
  const q=index.q.size
  const practice=attempted.size
  const progress=plan&&completion(plan.weeks.flatMap(w=>w.tasks))
  const last=examDraft||exam
  const r=last&&result(index,last)
  const stage=examDraft?1:plan&&plan.sessionId===exam?.id?2:exam?1:0
  return {stage,items:[
    {title:'自由练习',href:draft?'quiz/'+draft.id:'practice',glyph:'PenLine',cta:draft?'继续练习':'去练习',
      status:draft?'练习中':q&&practice===q?'已练完':practice?'已练习':q?'未开始':index.content.cards?.length?'可自测':'待导入',
      metric:q?`已练 ${practice} / ${q} 题`:index.content.cards?.length?`已整理 ${index.content.cards.length} 道自测题，补充答案后可计分`:index.topics.length?`已整理 ${index.topics.length} 个知识点，等待导入习题`:'导入课程资料，选择知识点开始练习',
      percent:ratio(practice,q)},
    {title:'诊断测评',href:examDraft?'quiz/'+examDraft.id:exam?'report/'+exam.id:'exam',glyph:'ClipboardCheck',
      cta:examDraft?'继续测评':exam?'看报告':'去测评',status:examDraft?'答题中':exam?'已交卷':'未测评',
      metric:examDraft?`已答 ${r.answered} / ${r.total} 题`:exam?`最近 ${r.score} 分，答对 ${r.correct} / ${r.total} 题`:
        index.content.papers.length?`有 ${index.content.papers.length} 套试卷可选`:'用历年真题定位薄弱知识点',
      percent:examDraft?ratio(r.answered,r.total):exam?100:0},
    {title:'学习计划',href:'plan',glyph:'CalendarDays',cta:plan?'看计划':exam?'去制定':'查看',
      status:plan?progress.done===progress.count?'已完成':'执行中':exam?'待制定':'待测评',
      metric:plan?`已完成 ${progress.done} / ${progress.count} 项任务`:exam?'根据诊断结果安排每周复习':'测评后，按考试日期安排复习',
      percent:progress?.percent||0}
  ]}
}

export function stages() {
  const {stage,items}=steps()
  return `<section class="panel journey">${panelTitle('学习阶段',`<span class="stage-index">${stage===2&&items[2].status==='已完成'?'本轮已完成':'当前 · '+items[stage].title}</span>`)}
    <ol>${items.map((s,i)=>`<li ${i===stage?'aria-current="step"':''} class="${s.percent===100?'settled':''}">
      <a href="#/${s.href}">
        <span class="milestone">${icon(s.glyph,22)}${s.percent===100?'<i>'+icon('Check',11)+'</i>':''}</span>
        <div class="stage-detail"><div><span>0${i+1}</span><h3>${s.title}</h3><small>${h(s.status)}</small></div>
          <p>${h(s.metric)}</p>${bar(s.percent)}</div>
        <span class="stage-go">${s.cta}${icon('ChevronRight',15)}</span>
      </a></li>`).join('')}</ol>
  </section>`
}
