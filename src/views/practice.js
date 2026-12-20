import {pages} from '../lib/pages.js'
import {availablePapers,looseQuestions,priorities} from '../lib/courses.js'
import {settings,ready} from '../lib/model.js'
import { state, local } from '../lib/store.js'
import {scoreDetail,referenceLabel} from './score-detail.js'
import {needsModel,modelNotice,gradingNotice} from '../lib/items.js'
import {choiceKey} from '../lib/grading.js'
import { types, practiceTypes, difficulties, filterQuestions, result, answerText, referenceText, correctFor, partialCredit, dateKey, ratio } from '../lib/study.js'
import { h,icon,heading,panelTitle,moreLink,studyTools,subjectButton,modal,empty,badge,timeText,selectOptions,qTags,bar } from '../lib/ui.js'
import { chapterList,recent } from './home.js'
import { selfStudyPanel } from './self-study.js'

export function filterField(key,title,pairs,selected,emptyText='全部') {
  return `<label class="field"><span>${title}</span>
      <select name="${key}">${selectOptions([['',emptyText],...pairs],selected)}</select></label>`
}

function topicChoices(chapter) {
  const matches=state.index.topics.filter(t=>!chapter||chapter===t.chapterId)
  const seen=new Set(),shared=new Set()
  for(const t of matches) {
    if(seen.has(t.name))shared.add(t.name)
    seen.add(t.name)
  }
  return matches.map(t=>[t.id,shared.has(t.name)?t.name+' · '+t.chapterName:t.name])
}
export function practicePage() {
  const {index,sessions}=state
  const questions=[...index.q.values()]
  const years=[...new Set(questions.map(q=>q.year).filter(Boolean))].sort().reverse()
  const kinds=Object.entries(practiceTypes).filter(([key])=>Object.hasOwn(types,key)||questions.some(q=>q.type===key))
  const saved=local.get('filters',{})
  const ranked=priorities(state.materials)
  const list=sessions.filter(s=>s.kind!=='exam'&&!s.finishedAt)
  const modelCount=questions.filter(needsModel).length
  const count=`共 ${index.q.size} 道题`+(modelCount?'，其中 '+modelCount+' 道可由模型判分':'')
  const top=heading('自由练习',index.topics.length?`${index.chapters.length} 个章节，${index.topics.length} 个知识点，${count}。`:'导入教案、习题或考试重点，开始学习自己的课程。',studyTools())
  if(!index.topics.length)return top+`<section class="panel course-blank">${empty('History','先导入第一份资料','导入教案或考试重点，可以先看知识点解析。有答案的客观题在本机计分。'+modelNotice,
    '<button class="btn primary" data-act="import-material">'+icon('Upload',16)+'导入第一份资料</button>'+(state.subjects.length?'<button class="link" data-act="subject">选择已有学科</button>':''))}</section>`
  if(!index.q.size)return top+`<div class="cols">
    <section class="panel notes-panel">${panelTitle('先读知识点')}
      <form id="filters" class="filters">
        ${filterField('topic','知识点',topicChoices(),saved.topic,'选择一个知识点')}
        <div class="topic-tools" hidden><span></span><button type="button" data-act="explain-topic" class="btn soft sm">${icon('BookOpen',16)}知识点解析</button></div>
      </form>
      <div class="note-links">${topicChoices().map(([id,name])=>`<button type="button" data-act="explain-topic" data-key="${id}">${icon('BookOpen',16)}<span>${h(name)}</span>${icon('ChevronRight',15)}</button>`).join('')}</div>
    </section>
    <aside class="stack"><section class="panel rules">${panelTitle('还没有配套原题')}
    <p>导入练习后，有答案的客观题在本机计分。${modelNotice}</p>
    <button class="btn primary sm" data-act="import-exercise">${icon('Upload',16)}导入练习</button></section></aside>
  </div>`
  return top+
  `<div class="cols">
    <div class="stack"><section class="panel">
      ${panelTitle('自选练习','<button type="reset" form="filters" class="more">'+icon('RotateCcw',14)+'重置筛选</button>')}
      <form id="filters" class="filters">
        <div class="fields two">
          ${filterField('chapter','章节',index.chapters.map(c=>[c.id,c.name]),saved.chapter,'全部章节')}
          ${filterField('topic','知识点',topicChoices(saved.chapter),saved.topic,'全部知识点')}
        </div>
        <div class="topic-tools" hidden><span></span><button type="button" data-act="explain-topic" class="btn soft sm">${icon('BookOpen',16)}知识点解析</button></div>
        <fieldset class="question-types">
          <legend>题型</legend>
          <div>${[['','全部题型'],...kinds].map(([key,label])=>`<label><input name="type" type="radio" value="${key}" ${(saved.type||'')===key?'checked':''}><span>${label}</span></label>`).join('')}</div>
        </fieldset>
        <div class="fields two">
          ${filterField('year','年份',years.map(y=>[y,y+' 年']),saved.year,'全部年份')}
          ${filterField('difficulty','难度',difficulties.slice(1).map((v,i)=>[i+1,v]),saved.difficulty,'全部难度')}
        </div>
        <div class="fields two">
          <label class="field"><span>练习题量</span><select name="count">${selectOptions([[5,'5 题'],[10,'10 题'],[20,'20 题'],[30,'30 题'],[0,'全部匹配题目']],saved.count??10)}</select></label>
          <label class="field"><span>出题顺序</span><select name="order">${selectOptions([['fresh','未做优先'],['random','随机抽题'],['original','按题库顺序']],saved.order)}</select></label>
        </div>
        ${modelCount?`<div class="scoring-filter">
          ${filterField('source','判分方式',[['local','本机比对（有答案的客观题）'],['model','模型判分（主观题或缺答案）']],saved.source,'全部方式')}
          <p class="small">${gradingNotice(questions)}${ready(settings())?'提交判分时才发送作答。':'可以先作答，判分前请<a class="link" href="#/settings/model/filters">设置个人模型</a>。'}</p>
        </div>`:''}
        ${ranked.size?'<small class="filter-priority">未做题中，优先练考试重点和教案涉及的知识点。</small>':''}
        <label class="check"><input type="checkbox" name="unseen" ${saved.unseen?'checked':''}>只练未做过的题</label>
        <div class="panel-bottom row"><span id="matches" aria-live="polite"></span><button type="submit" class="btn primary">开始练习${icon('ArrowRight',17)}</button></div>
      </form>
    </section>
    <section class="panel chapters">${panelTitle('按章节练习')}${chapterList()}</section></div>
    <div class="stack">
      <section class="panel">${panelTitle('练习进度')}<div class="stat-big"><b>${state.stats.seen.size}</b> / ${index.q.size} 题</div>
        ${bar(ratio(state.stats.seen.size,index.q.size))}<p class="small space">已练习题目按题号去重。答错和部分得分的题会自动记入错题本。</p>${moreLink('回顾错题','mistakes')}</section>
      ${selfStudyPanel()}
      <section class="panel">${panelTitle(list.length?'继续练习':'最近练习',moreLink('全部记录','history'))}${recent(list.length?list:sessions.filter(s=>s.kind!=='exam'),5)}</section>
    </div>
  </div>`
}

export function filterInfo(form,changed) {
  if(changed==='chapter') form.elements.topic.innerHTML=selectOptions([['','全部知识点'],...topicChoices(form.elements.chapter.value)],'')
  const filters=Object.fromEntries(new FormData(form))
  const tools=form.querySelector('.topic-tools')
  tools.querySelector('[data-act=study-cards]')?.remove()
  tools.hidden=!filters.topic
  tools.querySelector('button').dataset.key=filters.topic
  if(filters.topic) {
    const level=priorities(state.materials).get(filters.topic)
    tools.querySelector('span').textContent=level===2?'考试重点涉及此处':level?'有相关教案':'选好知识点，可以先看解析'
    const cards=state.index.cards.filter(c=>c.topicId===filters.topic)
    if(cards?.length)tools.insertAdjacentHTML('beforeend',`<button type="button" class="btn plain sm" data-key="${h(filters.topic)}" data-act="study-cards">自测 ${cards.length} 题</button>`)
  }
  const ids=filterQuestions(state.index,filters,state.stats)
  const count=Math.min(Number(filters.count)||ids.length,ids.length)
  if(!form.querySelector('#matches'))return {filters,ids,count,title:''}
  form.querySelector('#matches').innerHTML=ids.length ? `匹配 <b>${ids.length}</b> 题，练习 <b>${count}</b> 题` : filters.topic&&!state.index.groups.get(filters.topic)?.length?'还没有配套原题，请先导入练习。':'没有符合条件的题目，请放宽筛选。'
  form.querySelector('[type=submit]').disabled=!ids.length
  const title=state.index.byTopic.get(filters.topic)?.name||
    state.index.chapters.find(c=>c.id===filters.chapter)?.name||practiceTypes[filters.type]||'综合练习'
  return {filters,ids,count,title}
}

function scoreRule(ids) {
  const questions=ids.map(id=>state.index.q.get(id)).filter(needsModel)
  const count=questions.length
  return count?`<p class="grading-copy">其中 ${count} 道需模型判分。${gradingNotice(questions)}${ready(settings())?'':'可先作答，提交前请设置个人模型。'}</p>`:''
}
export function requestPastPaper() {
  const {index,materials,stats}=state
  const ids=looseQuestions(index,materials,stats)
  modal('请导入历年真题',`<p class="explain">优先使用本学科的历年试卷。${ids.length?'选择「跳过」，将从自由练习已导入的零散题中选出 '+ids.length+' 道原题。附答案的客观题在本机计分。':'当前学科没有可以组卷的原题，请先导入练习或历年试卷。'}</p>${scoreRule(ids)}`,
    `<button class="btn plain" data-act="skip-paper">跳过</button><button class="btn primary" data-act="import-material">${icon('Upload',16)}资料导入</button>`,'exam-prompt')
}

export function needsPaper() {
  return !state.index.content.papers.length&&!state.sessions.some(s=>s.kind==='exam'&&!s.finishedAt)
}

export function examPage() {
  const {index,sessions,materials,stats}=state
  const exams=sessions.filter(s=>s.kind==='exam')
  const papers=availablePapers(index)
  const draft=exams.find(s=>!s.finishedAt&&!s.paperId)
  const loose=looseQuestions(index,materials,stats)
  const count=loose.length
  const noPaper=!papers.length&&!draft
  const subtitle='优先使用历年真题。交卷后查看掌握度，按考试日期制定计划。'
  return heading('诊断测评',subtitle,studyTools())+
  (noPaper?`<section class="panel empty-exam">${empty('Radar','准备第一份诊断卷',
    count?'可用自由练习中的原题组成一份 '+count+' 题的诊断卷。附答案的客观题在本机计分。'+gradingNotice(loose.map(id=>index.q.get(id))):'导入历年试卷，或使用已导入的自由练习原题组卷。',
    '<button class="btn primary" data-act="request-paper">生成诊断卷'+icon('ArrowRight',17)+'</button>')}</section>`:'')+
  `<div class="cols even exams">${papers.map((paper,i)=>{
    const matches=exams.filter(s=>s.paperId===paper.id)
    const pending=matches.find(s=>!s.finishedAt)
    const last=matches.find(s=>s.finishedAt)
    const topics=new Set(paper.questionIds.map(id=>index.q.get(id).topicId)).size
    const n=paper.questionIds.length
    return `<section class="panel paper" data-number="${i<26?String.fromCharCode(65+i):i+1}"><div class="row">
      <span class="paper-logo">${paper.past?(paper.year?paper.year+' 年 · ':'')+'历年真题':'第 '+String(i+1).padStart(2,'0')+' 套'}</span>
      ${pending?badge('已答 '+result(index,pending).answered+' / '+n,'blue'):last?badge('最近 '+result(index,last).score+' 分','green'):badge('未测评')}
      </div><h2>${h(paper.name)}</h2>
      <p>${n} 道题　覆盖 ${topics} 个知识点</p>${scoreRule(paper.questionIds)}<div class="row panel-bottom">
      <span class="small flex">${icon('Timer',16)}建议 ${Math.ceil(n*1.25)} 分钟</span>
      ${pending?`<a class="btn primary" href="#/quiz/${pending.id}">继续测评${icon('ArrowRight',17)}</a>`:
      `<button class="btn primary" data-act="start-exam" data-key="${paper.id}">${last?'再次测评':'开始测评'}${icon('ArrowRight',17)}</button>`}
    </div></section>`
  }).join('')}
    ${draft?`<section class="panel paper"><span class="paper-logo">零散题组卷</span><h2>${h(draft.title)}</h2><p>已答 ${result(index,draft).answered} / ${draft.ids.length} 题</p>${scoreRule(draft.ids)}<div class="panel-bottom"><a class="btn primary" href="#/quiz/${draft.id}">继续测评${icon('ArrowRight',17)}</a></div></section>`:''}
  </div>
    ${!noPaper?`<div class="notice">${icon('Info',18)}<p>每题等权，按各题得分率的平均值折算为百分制。未答计 0 分。答错和部分得分的题会进入错题本。</p></div>`:''}
    <section class="panel">${panelTitle('测评记录',exams.length?moreLink('全部记录','history'):'')}
      ${exams.length?recent(exams,8):empty('History','还没有测评记录','完成测评后，可在这里回看每次的诊断报告。')}</section>`
}

const historyList=(kind='all')=>kind==='all'?state.sessions:state.sessions.filter(s=>s.kind===kind)
export function historyRows(kind='all',page=0) {
  return pages('history',historyList(kind),page,25,rows=>recent(rows,rows.length))
}
export function historyPage(kind='all') {
  const items=historyList(kind)
  return heading('学习记录','已保存的进度可以继续作答，结束后可回看题目与解析。',subjectButton())+
    `<section class="panel"><div class="tabs">${[['all','全部'],['practice','自由练习'],['exam','诊断测评'],['wrong','错题重练']].map(([key,label])=>
      `<a class="${kind===key?'active':''}" href="#/history/${key}">${label}</a>`).join('')}</div>${items.length?historyRows(kind):empty('History','这里还没有学习记录','在自由练习中选取原题，开始第一组练习。','<a class="btn primary" href="#/practice">自由练习</a>')}</section>`
}

export function mistakeList(section='open',topic='') {
  const {stats,index}=state
  const today=dateKey()
  const group=section==='mastered'?stats.archived:section==='due'?stats.wrong.filter(m=>m.next<=today):stats.wrong
  return topic?group.filter(m=>index.q.get(m.id).topicId===topic):group
}
export function mistakesPage(section='open',topic='') {
  const {stats,index}=state
  const list=mistakeList(section,topic)
  const archived=section==='mastered'
  const used=new Set(stats.allMistakes.map(m=>index.q.get(m.id).topicId))
  const options=index.topics.filter(t=>used.has(t.id)).map(t=>[t.id,t.name])
  return heading('错题本','按知识点归类。连续答对两次后，错题移入「已掌握」。',`<div class="study-tools">${list.length?
    `<button data-act="wrong-all" class="btn primary">${icon('RefreshCw',17)}${topic?'重练本考点':'全部重练'}（${list.length}）</button>`:''}${subjectButton()}</div>`)+
    `<section class="panel mistake-book">
    <div class="book-tools row"><div class="tabs">${[['open','待复习',stats.wrong.length],['due','今日到期',mistakeList('due').length],['mastered','已掌握',stats.archived.length]].map(([key,label,n])=>
      `<a class="${section===key?'active':''}" href="#/mistakes/${key}${topic?'/'+h(topic):''}">${label} ${n}</a>`).join('')}</div>
      <select id="mistake-filter" aria-label="筛选知识点">${selectOptions([['','全部知识点'],...options],topic)}</select></div>
    ${!list.length?empty(archived?'Award':'BookCheck',topic?'该知识点暂无匹配的题目':archived?'还没有已掌握的错题':section==='due'?'今天的错题已经复习完了':'目前没有待复习的错题',
      archived?'同一道错题连续答对两次，就会出现在这里。':'练习和测评中答错或部分得分的题会自动收录，首次订正后次日再复习。',
      '<a href="#/practice" class="btn soft">去练习</a>'):
      mistakeRows(list,archived)}
    </section>`
}
export function mistakeRows(list,archived,page=0) {
  const {index}=state,today=dateKey()
  const config=settings()
  const groups=new Map()
  const key=m=>index.q.get(m.id).topicId
  for(const m of list) {
    if(!groups.has(key(m)))groups.set(key(m),[])
    groups.get(key(m)).push(m)
  }
  const ordered=[...groups.values()].flat()
  return pages('mistakes',ordered,page,20,rows=>{
    let html='',last
    for(const m of rows) {
      const q=index.q.get(m.id), t=index.byTopic.get(q.topicId)
      if(last!==t.id) {
        if(last)html+='</section>'
        last=t.id
        html+=`<section class="mistake-group" data-topic="${t.id}"><div class="group-title">
          <div><h2>${h(t.name)}</h2><small>${h(t.chapterName)} · 共 ${groups.get(t.id).length} 道错题</small></div>
          <button type="button" data-act="explain-topic" data-key="${t.id}" class="btn soft sm">${icon('BookOpen',16)}知识点解析</button>
        </div>`
      }
      html+=`<article class="mistake"><div class="row">${qTags(q,t)}${badge(archived?'已掌握':m.streak?'已答对 1 次':'待订正',archived?'green':m.streak?'blue':'red')}</div>
        <h3 class="pre">${h(q.stem)}</h3>
        <div class="row"><small>未满分 ${m.missed} 次　上次${partialCredit(m.wrong)?'部分得分':'答错'}于 ${timeText(m.wrong.at)}${!archived&&m.next>today?'　下次复习 '+m.next:''}</small>
        <button class="mini-btn" data-act="wrong-one" data-key="${m.id}">重练</button></div>
        <details class="wrong-detail" data-id="${m.id}"><summary>查看上次答案与解题过程${ready(config)?'<small>展开时调用模型</small>':''}</summary>${reviewDetail(q,m.wrong)}
          <div class="solution" aria-live="polite"></div></details>
      </article>`
    }
    return html+(last?'</section>':'')
  })
}
export function reviewDetail(q,a) {
  const value=a?.value
  const good=correctFor(q,a)
  const key=a?.verdict?choiceKey(q,a.verdict.answer):q.answer
  const label=referenceLabel(q,a)
  return `<div class="review-detail">${q.options.length?`<ol type="A">${q.options.map((o,i)=>`<li class="${key.includes(i)?'text-green':value?.includes(i)?'text-red':''}">${h(o)}</li>`).join('')}</ol>`:''}
    <div class="actions${q.type==='written'?' written-comparison':''}"><span class="pre">我的答案　<b class="${!value?'':good?'text-green':partialCredit(a)?'partial-text':'text-red'}">${h(answerText(q,value))}</b></span><span class="pre">${label}　<b class="text-green">${h(referenceText(q,a))}</b></span></div>
    ${scoreDetail(a)}${q.type==='written'&&a?.gradedAt&&!a.verdict?'<p class="small">按旧版规则判分，保留当时的成绩。</p>':''}
    ${q.explanation?`<p class="pre">${h(q.explanation)}</p>`:''}</div>`
}
