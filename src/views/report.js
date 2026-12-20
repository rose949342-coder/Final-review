import {state,studyOrigin} from '../lib/store.js'
import {h,icon,duration,panelTitle,qTags,bar,back,badge,empty} from '../lib/ui.js'
import {pages} from '../lib/pages.js'
import {profile,result,pad} from '../lib/study.js'
import {missingNotice,writtenNotice,modelNotice} from '../lib/items.js'
import {reviewDetail} from './practice.js'
import {insight} from './insight.js'
import {reportInput} from '../lib/insight-data.js'

export function radar(chapters) {
  const n=chapters.length
  if(n<3||n>10) return ''
  const points=(i,r)=>{
    const angle=(2*Math.PI*i/n)-Math.PI/2
    return [165+Math.cos(angle)*r,135+Math.sin(angle)*r]
  }
  const poly=f=>chapters.map((c,i)=>points(i,f(c)).join(',')).join(' ')
  const rings=[25,50,75,100].map((r,i)=>`<polygon points="${poly(()=>r)}" fill="none" stroke="${i===3?'#9cb9b0':'#dae5df'}"/>`).join('')
  const axes=chapters.map((c,i)=>{
    const [x,y]=points(i,100),[tx,ty]=points(i,124)
    const top=Math.max(0,Math.min(238,ty-16))
    return `<line x1="165" y1="135" x2="${x}" y2="${y}" stroke="#d4dfd8"/>
      <g data-axis="${i}">
        <rect x="${tx-31}" y="${top}" width="62" height="32" fill="transparent" pointer-events="all"/>
        <text x="${tx}" y="${ty+4}" text-anchor="middle" font-size="12" fill="#465f5d" pointer-events="none"><tspan>第 </tspan>${i+1}<tspan> 章</tspan></text>
      </g>`
  }).join('')
  const dots=chapters.map((c,i)=>{
    if(c.percent==null||c.skipped===c.count) return ''
    const [x,y]=points(i,c.percent)
    return `<circle data-point="${i}" cx="${x}" cy="${y}" r="4.5" fill="${c.percent<60?'#bf5032':'#165951'}" stroke="#fff" stroke-width="1.8"><title>${h(c.name)} ${c.percent}%</title></circle>`
  }).join('')
  const complete=chapters.every(c=>c.count>c.skipped)
  return `<svg class="radar" viewBox="0 0 330 270" role="img" aria-label="各章节本次测评正确率雷达图">
    ${rings}${axes}${complete?`<polygon points="${poly(c=>c.percent)}" fill="#38857e" fill-opacity=".16" stroke="#165951" stroke-width="2.5" stroke-linejoin="round"/>`:''}${dots}</svg>`
}
function mastery(p) {
  const chart=radar(p.chapters)
  const topicButton=t=>{
    const [act,title]=state.index.groups.get(t.id)?.length?['topic','去练习']:['explain-topic','知识点解析']
    return `<button class="link" data-act="${act}" data-key="${t.id}">${title}${icon('ChevronRight',14)}</button>`
  }
  return `<section class="panel mastery">
    ${panelTitle('章节掌握度','<small>选一章查看知识点</small>')}
    <div class="chart-area ${chart?'':'list-only'}">${chart}
      <div class="chart-rows">${p.chapters.map((c,i)=>`<div class="chart-row">
        <button class="chart-trigger" aria-expanded="false" aria-controls="chapter-details" data-index="${i}">
          <span><small>${pad(i+1)}</small> ${h(c.name)}</span>
          <strong>${!c.count?'未覆盖':c.skipped===c.count?'未答':c.percent+'%'}${icon('ChevronDown',13)}</strong>
        </button>${bar(c.percent||0,c.percent<60?'low':'')}</div>`).join('')}</div>
    </div>
    <p class="small">按每章各题的平均得分率计算，部分得分计入，未答按零分计算。整章未答或未覆盖时，暂不判断掌握情况。</p>
    <details class="topic-details" id="chapter-details"><summary>查看全部知识点（${p.topics.length}）</summary>
    <button type="button" class="link all-topics" hidden>显示全部知识点</button>
    ${p.topics.map(t=>`<div class="mastery-row" data-chapter="${t.ci}"><span>${h(t.name)}</span><small>${!t.count?'未覆盖':t.skipped===t.count?'未答 · '+t.count+' 题':`${t.partial?`${t.count} 题，部分得分 ${t.partial} 题`:`${t.correct} / ${t.count} 题`}　${t.percent}%${t.skipped?'（未答 '+t.skipped+'）':''}`}</small>
       ${topicButton(t)}</div>`).join('')}</details>
  </section>`
}
export function attachChapterDetails(root) {
  const details=root.querySelector('.topic-details')
  const summary=details.querySelector('summary')
  const all=details.querySelector('.all-topics')
  const label=summary.textContent
  const triggers=Array.from(root.querySelectorAll('.chart-trigger'))
  const points=root.querySelectorAll('.radar circle')
  let selected=null
  function show(button) {
    selected=button
    for(const trigger of triggers)trigger.setAttribute('aria-expanded',String(trigger===button))
    for(const point of points)point.classList.toggle('picked',point.dataset.point===button?.dataset.index)
    for(const row of details.querySelectorAll('.mastery-row'))row.hidden=!!button&&row.dataset.chapter!==button.dataset.index
    all.hidden=!button
    summary.textContent=button?state.index.chapters[Number(button.dataset.index)].name+' · 知识点明细':label
  }
  for(const btn of triggers)btn.onclick=()=>{
    show(btn===selected?null:btn)
    details.open=!!selected
    if(selected)details.querySelector('.mastery-row:not([hidden])')?.scrollIntoView({block:'nearest'})
  }
  for(const point of points)point.onclick=()=>triggers[Number(point.dataset.point)]?.click()
  for(const axis of root.querySelectorAll('[data-axis]'))axis.onclick=()=>triggers[Number(axis.dataset.axis)]?.click()
  all.onclick=()=>{show(null);summary.focus({preventScroll:true})}
  details.ontoggle=()=>{if(!details.open&&selected)show(null)}
}
export function reviewRows(p,filter='all',marks=[],page=0) {
  const flagged=new Set(marks)
  const rows=filter==='all'?p.rows:p.rows.filter(row=>filter==='mark'?flagged.has(row.i):filter==='wrong'?row.graded&&!row.correct:!row.answered)
  if(!rows.length) return empty('CheckCheck','此分类下没有题目','可以切换到「全部」回看其他题目。')
  return pages('reviews',rows,page,20,visible=>visible.map(row=>`<details class="review-question">
    <summary><span class="index-num">${pad(row.i+1)}${flagged.has(row.i)?'<span class="review-flag" aria-label="已标记">'+icon('Bookmark',14)+'</span>':''}</span><span class="pre">${h(row.question.stem)}</span>
      ${!row.answered?badge('未答'):row.partial?badge('部分得分'):row.correct?badge('正确','green'):badge('答错','red')}${icon('ChevronDown',16)}</summary>
    ${qTags(row.question,row.topic)}${reviewDetail(row.question,row.a)}
    <button class="link" data-act="explain-topic" data-key="${row.topic.id}">知识点解析${icon('ChevronRight',16)}</button>
    <button class="link" data-act="topic" data-key="${row.topic.id}">练习此知识点${icon('ChevronRight',16)}</button>
  </details>`).join(''))
}
export function reportPage(s) {
  const exam=s.kind==='exam'
  const p=exam?profile(state.index,s):result(state.index,s)
  const origin=studyOrigin(s)
  const unseen=p.total-p.answered
  const byModel=p.rows.filter(r=>r.a?.verdict)
  const supplied=byModel.filter(r=>r.a.verdict.fromReference).length
  const notice=supplied?(supplied===byModel.length?writtenNotice:modelNotice):missingNotice
  const scoredByPoints=byModel.some(r=>r.a.verdict.points)
  const oldWritten=p.rows.some(r=>r.graded&&r.question.type==='written'&&!r.a.verdict)
  const incorrectLabel=p.partial?'未满分':'答错'
  const recommended=exam?p.weak.slice(0,3):[]
  const existing=state.plan?.sessionId===s.id
  const output=exam?`<div class="cols report-grid">
    ${mastery(p)}
    <div class="stack">
      <section class="panel advice">${panelTitle('下一步建议')}
      <p>${p.weak.length?`本次未得满分的题涉及 ${p.weak.length} 个知识点，建议先练下面的内容。`:!p.answered?'本次没有作答，暂时无法判断薄弱点。':unseen?'已答部分没有错题。':'本次测评覆盖的知识点全部答对了，可以通过综合练习巩固。'}${unseen&&p.answered?'还有 '+unseen+' 道题未答，建议补做后再判断掌握情况。':''}</p>
      ${recommended.map(t=>`<div class="row focus"><div><strong>${h(t.name)}</strong><small>${t.partial?`得分率 ${t.percent}% · ${t.partial} 题部分得分`:`答对 ${t.correct} / ${t.count} 题`}</small></div>
        <button data-act="topic" data-key="${t.id}" class="mini-btn">练习</button></div>`).join('')}
        <a href="#/plan/${existing?'current':'new/'+s.id}" class="btn primary block">${icon('CalendarDays',17)}${existing?'查看学习计划':'制定学习计划'}</a>
      </section>
      ${insight('report',reportInput(state.index,p))}
    </div>
  </div>`:''
  return `${back(exam?'exam':'practice',exam?'诊断测评':'自由练习')}
    <section class="panel report-summary">
      <div class="result-heading"><div><h1>${exam?'诊断报告':s.selfStudy?'自测结果':'练习结果'}</h1><p>${h(s.title)}</p></div>
      <div class="actions">
        ${origin?`<a class="btn soft sm" href="#/${origin.path}">${icon('ArrowLeft',16)}${origin.label}</a>`:''}
        <button class="btn plain sm" data-act="retry" data-key="${s.id}">${icon('RotateCcw',15)}再做一次</button>
        ${p.wrong?`<button class="btn ${exam?'soft':'primary'} sm" data-act="redo-wrong" data-key="${s.id}">重练错题（${p.wrong}）</button>`:''}
        ${exam?`<a class="btn primary sm" href="#/plan/${existing?'current':'new/'+s.id}">${existing?'查看学习计划':'制定学习计划'}${icon('ArrowRight',16)}</a>`:''}
      </div></div>
      <div class="score-row">
        <div class="score"><strong>${exam?p.score:p.graded?p.earnedRate+'%':'—'}</strong><small>${exam?'总分 / 100':scoredByPoints?'已答得分率':'已答正确率'}</small></div>
        <div><strong class="text-green">${p.correct}</strong><small>${p.partial?'满分题':'答对'}</small></div>
        <div><strong class="text-red">${p.wrong}</strong><small>${incorrectLabel}</small></div>
        <div><strong>${unseen}</strong><small>未答</small></div>
        <div><strong>${duration(s.duration)}</strong><small>用时</small></div>
      </div>
      ${byModel.length?`<div class="score-source">${icon('Info',17)}<div>
        <p>本次有 ${byModel.length} 道题由大模型判分。${notice}</p>
        ${scoredByPoints?`<p>${p.partial?'其中 '+p.partial+' 道部分得分，已计入成绩并收录到错题本。':''}每题等权，按${exam?'全卷':'已答题'}平均得分率计算。展开题目可查看各得分点和依据。</p>`:''}
      </div></div>`:''}
      ${oldWritten?'<p class="small">旧版已在本机判分的主观题保留当时的成绩，重练时将由个人模型评分。</p>':''}
    </section>${output}
    <section class="panel review-list">${panelTitle('逐题解析',`<div class="tabs" id="review-tabs">
      ${[['all','全部',p.total],['wrong',incorrectLabel,p.wrong],['skip','未答',unseen],...(s.marks.length?[['mark','标记',s.marks.length]]:[])].map(([key,title,count])=>`<button data-act="review-filter" data-key="${key}" aria-pressed="${key==='all'}" class="${key==='all'?'active':''}">${title} ${count}</button>`).join('')}</div>`)}
      <div id="review-rows">${reviewRows(p,'all',s.marks)}</div>
    </section>`
}
