import { state,studyOrigin } from '../lib/store.js'
import {pages} from '../lib/pages.js'
import {hasValue,correctFor,referenceText,ratio,pad,partialCredit} from '../lib/study.js'
import {textEntry,manyChoices,needsModel,hasReference,writtenNotice,missingNotice} from '../lib/items.js'
import {referenceLabel,scoreDetail} from './score-detail.js'
import {settings,ready} from '../lib/model.js'
import {choiceKey} from '../lib/grading.js'
import { h,icon,duration,qTags,bar } from '../lib/ui.js'

const pageSize=40
export function answerPage(s,large,page=Math.floor(s.index/pageSize)) {
  const exam=s.kind==='exam'
  const marks=new Set(s.marks)
  return pages('answers',s.ids,page,pageSize,(ids,offset)=>
    `<div class="card-grid ${large?'large':''}">${ids.map((id,j)=>{
      const i=offset+j,a=s.answers[i]
      const answered=hasValue(a?.value),graded=!exam&&a?.gradedAt
      const correct=graded&&correctFor(state.index.q.get(id),a)
      const partial=graded&&partialCredit(a)
      const mode=graded?(correct?'right':partial?'partial':'incorrect'):answered?'answered':''
      const marked=marks.has(i)
      const status=graded?(correct?'答对':partial?'部分得分':'答错'):answered?'已答':'未答'
      return `<button data-act="jump" data-n="${i}" class="number-cell ${i>=999?'long-number ':''}${mode} ${marked?'flagged':''} ${i===s.index?'active':''}"
        ${i===s.index?'aria-current="step"':''} aria-label="第 ${i+1} 题${marked?'，已标记':''}，${status}">${i+1}</button>`
    }).join('')}</div>`)
}
function cardContent(s,r,large=false) {
  const exam=s.kind==='exam'
  return `${answerPage(s,large)}
  <div class="legend"><span><i></i>未答</span><span><i class="answered"></i>已答</span>
  ${exam?'':'<span><i class="right"></i>答对</span><span><i class="incorrect"></i>答错</span>'}${!exam&&s.answers.some(a=>a?.gradedAt&&partialCredit(a))?'<span><i class="partial"></i>部分得分</span>':''}<span><i class="flagged"></i>标记</span></div>
  ${s.ids.length>1?`<div class="card-links">
    <button class="link" data-act="find-open" ${r.total===r.answered?'disabled':''}>下一道未答题${icon('ChevronRight',14)}</button>
    <button class="link" data-act="find-mark" ${s.marks.length?'':'disabled'}>查看标记（${s.marks.length}）${icon('ChevronRight',14)}</button>
  </div>`:''}`
}
function options(s,q,a) {
  const locked=!!a?.gradedAt
  const key=locked&&a.verdict?choiceKey(q,a.verdict.answer):q.answer
  if(q.type==='written')return `${q.options.length?'<ol class="context-options" type="A">'+q.options.map(o=>'<li>'+h(o)+'</li>').join('')+'</ol>':''}
    <label class="field write-answer"><span>我的作答</span>
      <textarea id="written" maxlength="15000" rows="7" placeholder="写下解题过程、依据和结论。可换行，作答自动保存在本机。" ${locked?'readonly':''}>${h(a?.value[0])}</textarea>
    </label>`
  if(q.type==='blank') return `<label class="field blank"><span>填写答案</span><input id="blank" value="${h(a?.value[0])}" placeholder="在这里输入答案" autocapitalize="off" maxlength="500" autocomplete="off" ${locked?'disabled':''}></label>`
  return `<div class="options">${q.options.map((text,i)=>{
    const chosen=!!a?.value.includes(i)
    const tone=locked?key.includes(i)?'correct':chosen?'wrong':'':chosen?'selected':''
    return `<button data-act="answer" data-n="${i}" class="option ${tone}" aria-pressed="${chosen}" ${locked?'disabled':''}>
        <span class="letter ${manyChoices(q)?'square':''}">${String.fromCharCode(65+i)}</span>
        <span>${h(text)}</span>${tone?icon(tone==='wrong'?'CircleX':'CircleCheck',20):''}</button>`
    }).join('')}</div>`
}

function modelInfo(q,s,a) {
  const locked=!!a?.gradedAt
  if(locked&&!a.verdict)return q.type==='written'?'<p class="grading-copy">此题按旧版规则计分，保留当时的成绩。</p>':''
  if(!needsModel(q)&&!a?.verdict)return ''
  const supplied=locked?a.verdict.fromReference:hasReference(q)
  const config=settings()
  const info=locked?'':ready(config)?
    `${s.kind==='exam'?'确认交卷时':'确认判分时'}，将把本题、学科、知识点${supplied?'、原文参考答案':''}和作答发送给 ${h(config.model)}。`:
    `可先作答并保存，判分前请<a href="#/settings/model/quiz/${s.id}" class="link">设置个人模型</a>。`
  return `<div class="model-grading">${icon('Info',16)}<p><b>${supplied?writtenNotice:missingNotice}</b>${info}</p></div>`
}
function feedback(s,q,a) {
  const correct=correctFor(q,a)
  const partial=partialCredit(a)
  const label=referenceLabel(q,a)
  return `<div class="feedback ${correct?'ok':partial?'partial':'bad'}" role="status">
    <div class="actions"><strong>${icon(correct?'CircleCheck':partial?'CircleAlert':'CircleX',19)}${correct?'回答正确':partial?'部分得分':'回答错误'}</strong>
      ${correct?'':'<a class="more" href="#/mistakes">已记入错题本</a>'}</div>
    <p class="pre">${label}　<b>${h(referenceText(q,a))}</b></p>
    ${scoreDetail(a,false)}
    ${q.explanation?`<p class="pre"><b>原文解析　</b>${h(q.explanation)}</p>`:a.verdict?'':'<p class="small">原资料未附解析，可查看相关知识点。</p>'}
    <button class="link" data-act="explain-topic" data-key="${q.topicId}">知识点解析${icon('ChevronRight',15)}</button>
    ${s.kind==='wrong'?`<details class="wrong-detail" data-id="${q.id}"><summary>查看上次作答的分步解题过程</summary><div class="solution" aria-live="polite"></div></details>`:''}</div>`
}
export function quizPage(s,card=false) {
  const r={total:s.ids.length,answered:0,graded:0}
  for(const answer of s.answers){
    if(hasValue(answer?.value))r.answered++
    if(answer?.gradedAt)r.graded++
  }
  const i=s.index, q=state.index.q.get(s.ids[i]), a=s.answers[i], locked=!!a?.gradedAt
  const exam=s.kind==='exam', marked=s.marks.includes(i), manual=textEntry(q)||manyChoices(q)||needsModel(q)
  const pendingModel=s.ids.filter(id=>needsModel(state.index.q.get(id))).length
  const last=i===s.ids.length-1
  const count=exam?r.answered:r.graded
  const hint=exam?'交卷前可修改答案':manual?'确认后查看解析':'选择后立即判分'
  const finish=exam?'提交试卷':s.selfStudy?'结束自测':'结束练习'
  const clickedCount=r.answered-r.graded
  const goBack=studyOrigin(s)?.path||(s.kind==='exam'?'exam':s.kind==='wrong'?'mistakes':'practice')
  return `<div class="quiz-header">
    <div class="quiz-name"><a href="#/${goBack}" class="icon-btn" aria-label="保存并退出" title="保存并退出">${icon('ArrowLeft',20)}</a>
      <div><h1>${h(s.title)}</h1><small>${h(state.index.content.subject)}　${exam?'诊断测评':s.kind==='wrong'?'错题重练':s.selfStudy?'自测':'自由练习'}</small></div>
    </div>
    <div class="quiz-tools"><button class="clock" data-act="pause" title="暂停计时" aria-label="暂停计时">${icon('Timer',17)}<span id="clock">${duration(s.duration)}</span>${icon('Pause',13)}</button>
    <button data-act="card" class="btn plain sm">${icon(card?'PenLine':'LayoutGrid',16)}${card?'逐题作答':'答题卡'}</button>
    <button data-act="finish" class="btn primary sm">${finish}</button></div>
    </div>
    <section id="quiz-notice" class="panel quiz-notice" tabindex="-1" hidden></section>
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
        <div class="question-meta">${qTags(q,state.index.byTopic.get(q.topicId))}
        ${!exam&&!locked?`<button class="link" data-act="explain-topic" data-key="${q.topicId}">${icon('BookOpen',16)}知识点解析</button>`:''}</div>
        <h2 id="stem" class="pre" tabindex="-1">${h(q.stem)}</h2>
        ${locked?'':`<p class="small hint">${q.type==='multiple'?'请选择所有正确选项，漏选不得分。':q.type==='choice'?'原文未区分单选和多选，可选择一项或多项。':''}${hint}。</p>`}
        ${q.note?`<p class="warning-text">${h(q.note)}</p>`:''}
        ${modelInfo(q,s,a)}
        ${options(s,q,a)}
        ${!locked&&a&&!textEntry(q)?'<button type="button" class="link clear-choice" data-act="clear-choice">清空选择</button>':''}
        ${locked?feedback(s,q,a):''}
        ${s.selfStudy&&!locked&&(q.answer.length||q.explanation)?`<details class="original-reference"><summary>查看原文参考</summary>
          ${q.answer.length?`<p class="pre">参考答案　${h(referenceText(q,a))}</p>`:''}
          ${q.explanation?`<p class="pre">原文解析　${h(q.explanation)}</p>`:''}</details>`:''}
        ${s.selfStudy?`<div class="card-reading" data-session="${s.id}" data-key="${q.id}"><button type="button" data-act="card-explain" id="card-explain" class="link">${icon('BookOpen',16)}查看参考思路</button>
          <small>只发送原题和相关资料，不发送你的作答。</small></div>`:''}
        <div class="row question-actions">
          <button data-act="jump" data-n="${i-1}" class="btn plain" ${i===0?'disabled':''}>${icon('ChevronLeft',16)}上一题</button>
          <div class="actions">
          ${!exam&&manual&&!locked?`<button class="btn primary" data-act="grade" ${hasValue(a?.value)?'':'disabled'} >${needsModel(q)?'提交模型判分':'确认答案'}</button>`:''}
          <button data-act="${last?'finish':'jump'}" data-n="${i+1}" class="btn ${!exam&&manual&&!locked?'plain':'primary'}">${last?finish:'下一题'+icon('ChevronRight',16)}</button>
          </div>
        </div></section>
      <aside class="panel answer-side">
        <div class="panel-head"><h2>答题卡</h2><span class="small">已答 <span data-answered>${r.answered}</span> / ${r.total}</span></div>
        ${cardContent(s,r)}
        <p class="small">${exam?'诊断测评在交卷后统一判分。':clickedCount?'未确认的作答会在结束时一并判分。':'答错和部分得分的题会自动加入错题本。'}</p>
        ${pendingModel?`<p class="paper-grading">本组有 ${pendingModel} 道题由个人模型判分。主观题可按得分点获得部分分。</p>`:''}
        <a class="btn plain block" href="#/${goBack}">保存并退出</a>
      </aside>`}
    </div>`
}
