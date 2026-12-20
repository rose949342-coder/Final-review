import { state,studyOrigin } from '../lib/store.js'
import {pages} from '../lib/pages.js'
import {hasValue,isCorrect,answerText,ratio,pad} from '../lib/study.js'
import { h,icon,duration,qTags,bar } from '../lib/ui.js'

const pageSize=40
export function answerPage(s,large,page=Math.floor(s.index/pageSize)) {
  const exam=s.kind==='exam'
  const marks=new Set(s.marks)
  return pages('answers',s.ids,page,pageSize,(ids,offset)=>
    `<div class="card-grid ${large?'large':''}">${ids.map((id,j)=>{
      const i=offset+j,a=s.answers[i]
      const answered=hasValue(a?.value),graded=!exam&&a?.gradedAt
      const correct=graded&&isCorrect(state.index.q.get(id),a.value)
      const mode=graded?(correct?'right':'incorrect'):answered?'answered':''
      const marked=marks.has(i)
      const status=graded?(correct?'答对':'答错'):answered?'已答':'未答'
      return `<button data-act="jump" data-n="${i}" class="number-cell ${i>=999?'long-number ':''}${mode} ${marked?'flagged':''} ${i===s.index?'active':''}"
        ${i===s.index?'aria-current="step"':''} aria-label="第 ${i+1} 题${marked?'，已标记':''}，${status}">${i+1}</button>`
    }).join('')}</div>`)
}
function cardContent(s,r,large=false) {
  const exam=s.kind==='exam'
  return `${answerPage(s,large)}
  <div class="legend"><span><i></i>未答</span><span><i class="answered"></i>已选</span>
  ${exam?'':'<span><i class="right"></i>答对</span><span><i class="incorrect"></i>答错</span>'}<span><i class="flagged"></i>标记</span></div>
  ${s.ids.length>1?`<div class="card-links">
    <button class="link" data-act="find-open" ${r.total===r.answered?'disabled':''}>下一道未答题${icon('ChevronRight',14)}</button>
    <button class="link" data-act="find-mark" ${s.marks.length?'':'disabled'}>查看标记（${s.marks.length}）${icon('ChevronRight',14)}</button>
  </div>`:''}`
}
function options(s,q,a) {
  const locked=!!a?.gradedAt
  const exam=s.kind==='exam'
  if(q.type==='blank') return `<label class="field blank"><span>填写答案</span><input id="blank" value="${h(a?.value[0])}" placeholder="在这里输入答案" autocapitalize="off" maxlength="500" autocomplete="off" ${locked?'disabled':''}></label>`
  return `<div class="options">${q.options.map((text,i)=>{
    const chosen=!!a?.value.includes(i)
    const tone=locked?q.answer.includes(i)?'correct':chosen?'wrong':'':chosen?'selected':''
    return `<button data-act="answer" data-n="${i}" class="option ${tone}" aria-pressed="${chosen}" ${locked?'disabled':''}>
        <span class="letter ${q.type==='multiple'?'square':''}">${String.fromCharCode(65+i)}</span>
        <span>${h(text)}</span>${tone?icon(tone==='wrong'?'CircleX':'CircleCheck',20):''}</button>`
    }).join('')}</div>`
}

export function quizPage(s,card=false) {
  const r={total:s.ids.length,answered:0,graded:0}
  for(const answer of s.answers){
    if(hasValue(answer?.value))r.answered++
    if(answer?.gradedAt)r.graded++
  }
  const i=s.index, q=state.index.q.get(s.ids[i]), a=s.answers[i], locked=!!a?.gradedAt
  const exam=s.kind==='exam', marked=s.marks.includes(i), manual=['blank','multiple'].includes(q.type)
  const correct=isCorrect(q,a?.value)
  const last=i===s.ids.length-1
  const count=exam?r.answered:r.graded
  const hint=exam?'交卷前可修改答案':manual?'确认后查看解析':'选择后立即判分'
  const finish=exam?'提交试卷':'结束练习'
  const clickedCount=r.answered-r.graded
  const goBack=studyOrigin(s)?.path||(s.kind==='exam'?'exam':s.kind==='wrong'?'mistakes':'practice')
  return `<div class="quiz-header">
    <div class="quiz-name"><a href="#/${goBack}" class="icon-btn" aria-label="保存并退出" title="保存并退出">${icon('ArrowLeft',20)}</a>
      <div><h1>${h(s.title)}</h1><small>${h(state.index.content.subject)}　${exam?'诊断测评':s.kind==='wrong'?'错题重练':'自由练习'}</small></div>
    </div>
    <div class="quiz-tools"><button class="clock" data-act="pause" title="暂停计时" aria-label="暂停计时">${icon('Timer',17)}<span id="clock">${duration(s.duration)}</span>${icon('Pause',13)}</button>
    <button data-act="card" class="btn plain sm">${icon(card?'PenLine':'LayoutGrid',16)}${card?'逐题作答':'答题卡'}</button>
    <button data-act="finish" class="btn primary sm">${finish}</button></div>
    </div>
    <div class="cols quiz-layout ${card?'card-view':''}">
      ${card?`<section class="panel">
        <div class="panel-head"><h2>答题卡</h2><span class="small">已答 ${r.answered} / ${r.total} 题</span></div>
        ${cardContent(s,r,true)}
        <div class="panel-bottom row"><p class="small">点击题号返回对应题目</p><button class="btn primary" data-act="card">继续作答</button></div>
      </section>`:
      `<section class="panel question" aria-label="答题区">
        <div class="row question-top"><div class="position"><b>${pad(i+1)}</b> / ${pad(r.total)}</div>${bar(ratio(count,r.total))}
          <button class="mark ${marked?'on':''}" data-act="mark" aria-pressed="${marked}">${icon(marked?'BookmarkCheck':'Bookmark',17)}${marked?'已标记':'标记'}</button>
        </div>
        ${qTags(q,state.index.byTopic.get(q.topicId))}
        <h2 id="stem" class="pre" tabindex="-1">${h(q.stem)}</h2>
        <p class="small hint">${q.type==='multiple'?'请选择所有正确选项，漏选不得分。':''}${hint}。</p>
        ${options(s,q,a)}
        ${locked?`<div class="feedback ${correct?'ok':'bad'}" role="status">
          <div class="actions"><strong>${icon(correct?'CircleCheck':'CircleX',19)}${correct?'回答正确':'回答错误'}</strong>
            <span>${q.answerSource==='model'?'已采用的模型参考答案':'正确答案'}　<b>${h(answerText(q,q.answer))}</b></span>
            ${correct?'':'<a class="more" href="#/mistakes">已记入错题本</a>'}</div>
          ${q.explanation?`<p class="pre"><b>解析　</b>${h(q.explanation)}</p>`:'<p class="small">原资料未附解析，可查看相关知识点。</p>'}
          <button class="link" data-act="explain-topic" data-key="${q.topicId}">知识点解析${icon('ChevronRight',15)}</button>
          ${s.kind==='wrong'?`<details class="wrong-detail" data-id="${q.id}"><summary>查看上次错答的分步解题过程</summary><div class="solution" aria-live="polite"></div></details>`:''}</div>`:''}
        <div class="row question-actions">
          <button data-act="jump" data-n="${i-1}" class="btn plain" ${i===0?'disabled':''}>${icon('ChevronLeft',16)}上一题</button>
          <div class="actions">
          ${!exam&&manual&&!locked?`<button class="btn primary" data-act="grade" ${hasValue(a?.value)?'':'disabled'}>确认答案</button>`:''}
          <button data-act="${last?'finish':'jump'}" data-n="${i+1}" class="btn ${!exam&&manual&&!locked?'plain':'primary'}">${last?finish:'下一题'+icon('ChevronRight',16)}</button>
          </div>
        </div></section>
      <aside class="panel answer-side">
        <div class="panel-head"><h2>答题卡</h2><span class="small">已答 <span data-answered>${r.answered}</span> / ${r.total}</span></div>
        ${cardContent(s,r)}
        <p class="small">${exam?'诊断测评在交卷后统一判分。':clickedCount?'已选择但未确认的答案，会在结束练习时判分。':'答错的题会自动加入错题本。'}</p>
        <a class="btn plain block" href="#/${goBack}">保存并退出</a>
      </aside>`}
    </div>`
}
