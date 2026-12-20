import {state} from '../lib/store.js'
import {h,icon,moreLink,subjectButton,bar,panelTitle,modal,timeText} from '../lib/ui.js'
import {ratio,result,dateKey,weekStart,addDays,pad,studyWeek} from '../lib/study.js'
import {stages} from './stages.js'
import {coastMarkup} from './cover.js'

export function chooseSubject(origin='practice') {
  const subjects=state.subjects
  const row=item=>`<button data-act="switch-subject" data-key="${h(item.key)}" class="subject-card ${state.active===item.key?'selected':''}">
    ${icon('BookOpen',23)}<div><strong>${h(item.name)}</strong><small>${item.topics} 个知识点 · ${item.count} 道题</small></div>${icon(state.active===item.key?'CircleCheck':'ChevronRight',20)}</button>`
  modal('选择学科',`<div class="subject-list">${subjects.map(row).join('')}
    <a class="subject-card add-subject" href="#/${origin==='exam'?'exam':'practice'}/import">${icon('Upload',21)}<div><strong>导入新学科</strong><small>从资料识别学科，导入前可以修改。</small></div>${icon('ChevronRight',18)}</a></div>`)
}

export function chapterList() {
  const {stats,index}=state
  const progress=ids=> {
    const n=ids.filter(id=>stats.seen.has(id)).length
    return `<div class="chapter-progress"><span><b>${n}</b> / ${ids.length}</span>${bar(ratio(n,ids.length))}</div>`
  }
  return index.chapters.map(c=>`<div class="chapter-item">
    <div class="chapter-main">
      <button class="chapter-toggle" data-act="toggle-chapter" data-key="${c.id}" aria-expanded="false" aria-controls="topics-${c.id}">
        <span class="chapter-no">${pad(c.ci+1)}</span>
        <span class="chapter-text"><strong><span>${h(c.name)}</span>${icon('ChevronDown',15)}</strong><small>${c.topics.length} 个知识点</small></span>
      </button>
      ${progress(c.ids)}
      <button data-act="chapter" ${c.ids.length?'':'disabled'} class="mini-btn" data-key="${c.id}" aria-label="练习${h(c.name)}">练习</button>
    </div>
    <div hidden class="topic-list" id="topics-${c.id}">
      ${c.topics.map(t=>`<div class="chapter-child"><span>${h(t.name)}</span>${progress(index.groups.get(t.id))}
        <button class="link" data-act="${index.groups.get(t.id).length?'topic':'explain-topic'}" data-key="${t.id}">${index.groups.get(t.id).length?'练习':'知识点解析'}${icon('ChevronRight',14)}</button></div>`).join('')}
    </div></div>`).join('')
}
export function weekSummary(weeksAgo=0) {
  const today=dateKey()
  const start=addDays(weekStart(today),-7*weeksAgo)
  const {stats}=state
  const {dates,answered,correct,active}=studyWeek(stats,start)
  const end=dates[6]
  const rate=answered?ratio(correct,answered)+'%':'—'
  const readable=s=>s.slice(5).replace('-','.')
  return `<div class="panel-head"><h2>${weeksAgo?'每周学习':'本周学习'}</h2><div class="week-controls">
    <button data-act="week" data-n="${weeksAgo+1}" aria-label="上一周">${icon('ChevronLeft',16)}</button>
    <span>${readable(start)} – ${readable(end)}</span>
    <button data-act="week" data-n="${weeksAgo-1}" aria-label="下一周" ${weeksAgo?'':'disabled'}>${icon('ChevronRight',16)}</button></div></div>
    <div class="week-days">${[...'一二三四五六日'].map((d,i)=>{
      const key=dates[i], count=stats.daily.get(key)||0
      return `<div class="weekday ${key===today?'today':''} ${count?'studied':''}" title="${key} 练习 ${count} 题"><small>${d}</small><span>${Number(key.slice(-2))}</span></div>`
    }).join('')}</div>
    <div class="week-numbers"><div><b>${answered}</b><small>练习题数</small></div>
      <div><b>${rate}</b><small>正确率</small></div><div><b>${active}<em> 天</em></b><small>学习天数</small></div></div>`
}
export function recent(sessions,limit=3) {
  return sessions.length?`<div class="recent">${sessions.slice(0,limit).map(s=>{
    const r=result(state.index,s)
    return `<a href="#/${s.finishedAt?'report':'quiz'}/${s.id}" class="recent-row">
      <span class="mini-icon ${s.kind}">${icon(s.kind==='exam'?'ClipboardCheck':s.kind==='wrong'?'BookMarked':'PenLine',17)}</span>
      <div><strong>${h(s.title)}</strong><small>${timeText(s.updatedAt)}　${s.finishedAt ? (s.kind==='exam'?r.score+' 分':'答对 '+r.correct+' / '+r.total+' 题') : '已答 '+r.answered+' / '+r.total+' 题'}</small></div>
      <span class="more">${s.finishedAt?'查看':'继续'}${icon('ChevronRight',14)}</span></a>`
  }).join('')}</div>`:`<div class="mini-empty">${icon('History',23)}<span>练习和测评的记录会保存在这里。</span></div>`
}

function studyLinks() {
  const due=state.stats.wrong.filter(m=>m.next<=dateKey()).length
  const links=[]
  if(due) links.push(['mistakes/due','BookMarked', '今日错题', `还有 ${due} 题待复习`])
  if(!links.length)return ''
  return `<div class="study-links">${links.map(([href,glyph,title,text])=>`<a href="#/${href}">${icon(glyph,17)}<strong>${title}</strong><span>${text}</span>${icon('ChevronRight',15)}</a>`).join('')}</div>`
}

export function homePage() {
  const {index,sessions}=state
  const resume=sessions.find(s=>!s.finishedAt)
  const n=Math.min(5,index.q.size)
  const study=index.content.cards?.length
  return `<section class="hero">
    ${coastMarkup()}
    <div class="hero-inner">
      <div class="hero-meta">${subjectButton(true)}</div>
      <h1>${resume?(resume.kind==='exam'?'继续上次的测评':'继续上次的练习'):n?'今天，先练 '+n+' 道题':study?'用原题自测一下':index.topics.length?'先读懂一个知识点':'从一份资料开始'}</h1>
      <div class="hero-actions">${resume?`<a class="btn primary" href="#/quiz/${resume.id}">继续答题${icon('ArrowRight',17)}</a><button class="hero-alt" data-act="quick">新练 ${n} 题${icon('ChevronRight',15)}</button>`:
        n?`<button class="btn primary" data-act="quick">快速练习${icon('ArrowRight',17)}</button><a class="hero-alt" href="#/practice">自选知识点${icon('ChevronRight',15)}</a>`:
        study?`<button class="btn primary" data-act="study-cards">开始自测${icon('ArrowRight',17)}</button><a class="hero-alt" href="#/practice">查看知识点</a>`:
        `<a class="btn primary" href="#/practice/import">导入资料${icon('ArrowRight',17)}</a>${index.topics.length?'<a class="hero-alt" href="#/practice">查看知识点</a>':'<a class="hero-alt" href="#/settings/model/practice">配置模型'+icon('ChevronRight',15)+'</a>'}`}</div>
    </div>
  </section>
  ${studyLinks()}
  <div class="home-grid">
    ${stages()}
    <div class="stack"><section class="panel week" id="week">${weekSummary()}</section>
    <section class="panel recent-panel">${panelTitle('最近学习',sessions.length?moreLink('全部记录','history'):'')}
      ${sessions.length?recent(sessions,2):`<div class="first-session"><p>${n?'还没有学习记录。可以先做一次测评，看看哪些知识点需要复习。':'有历年试卷？导入后就能做第一次测评。'}</p>${moreLink('选择诊断卷','exam')}</div>`}</section></div>
  </div>`
}
