import {state,getSession,latestExam} from '../lib/store.js'
import {levels,dateKey,addDays,result,daysBetween} from '../lib/study.js'
import {recommendTemplate,completion,totalMinutes} from '../lib/planner.js'
import {h,icon,empty,back,heading,panelTitle,badge,shortDate,selectOptions,bar,minutesText,subjectButton} from '../lib/ui.js'
import {insight} from './insight.js'
import {planInput} from '../lib/insight-data.js'

export function planPage(mode,id) {
  const {plan}=state
  const exam=latestExam()
  if (!exam) return heading('学习计划','根据诊断结果安排从今天到考前的复习任务。',subjectButton())+
    `<section class="panel plan-empty">${empty('CalendarCheck','先做一次诊断测评','交卷后，填入目标分数、考试日期、每周时长和当前水平，就可以生成周计划。',
      '<a class="btn primary" href="#/exam">选择诊断卷'+icon('ArrowRight',17)+'</a>')}</section>`
  if(mode==='new'||!plan) {
    const session=getSession(id)||exam
    if(session.kind!=='exam'||!session.finishedAt) return empty('CircleAlert','未找到已交卷的诊断','请返回诊断测评。','<a href="#/exam" class="btn soft">诊断测评</a>')
    return formPage(session)
  }
  return calendarPage(plan,mode==='week'?Number(id):NaN)
}

function formPage(session) {
  const {index,plan}=state
  const today=dateKey()
  const {score,total,answered,partial}=result(index,session)
  const old=plan?.options
  const options={
    examDate:old?.examDate>today?old.examDate:addDays(today,28),
    target:old?.target??Math.min(100,Math.max(80,score+10)),hours:old?.hours??5,
    level:old?.level??levels[score<50?0:score<80?1:2]
  }
  const templates=index.content.templates
  const templateId=old?.templateId||recommendTemplate(templates,options,score).id
  return `${back(plan?'plan':'report/'+session.id,plan?'返回学习计划':'返回诊断报告')}
    ${heading('制定学习计划','目标与可用时间会影响任务安排，计划将从今天开始。',subjectButton())}
    <form id="plan-form" data-id="${session.id}" data-score="${score}" class="cols">
      <section class="panel stack">
      ${panelTitle('复习目标')}
      <div class="fields two">
        <label class="field"><span>目标分数（满分 100）</span><input name="target" type="number" min="1" max="100" required value="${options.target}"></label>
        <label class="field"><span>考试日期</span><input name="examDate" type="date" min="${addDays(today,1)}" max="${addDays(today,366)}" required value="${options.examDate}"></label>
        <label class="field"><span>每周可用时长（小时）</span><input name="hours" type="number" min="0.5" max="42" step="0.5" required value="${options.hours}"></label>
        <label class="field"><span>当前水平</span><select name="level">${selectOptions(levels.map(t=>[t,t]),options.level)}</select></label>
      </div>
      <h2>复习节奏</h2><div class="template-list">${templates.map(t=>`<label class="template-option">
        <input name="templateId" type="radio" value="${t.id}" ${t.id===templateId?'checked':''}>
        <span><b>${h(t.name)}</b><small>${h(t.description)}</small></span><i data-choice="${t.id}"></i>
      </label>`).join('')}</div>
      </section>
      <aside class="panel plan-preview">
        ${panelTitle('计划预览')}
        <div class="row"><span>依据测评</span><a class="link" href="#/report/${session.id}">${h(session.title)}</a></div>
        <div class="row"><span>诊断成绩</span><strong>${score} 分</strong></div>
        ${partial?`<p class="small">本次有 ${partial} 道题部分得分。各知识点的失分比例会影响复习顺序。</p>`:''}
        ${answered<total?`<p class="small">有 ${total-answered} 道题未答，暂按待验证处理。</p>`:''}
        <div id="plan-estimate" aria-live="polite"></div>
        <p class="small">每 7 天为一周，最后一周按剩余天数折算，考试当天不排任务。</p>
        <button type="submit" class="btn primary block">生成学习计划${icon('ArrowRight',17)}</button>
      </aside>
    </form>`
}
export function planValues(form) {
  const values=Object.fromEntries(new FormData(form))
  values.target=Number(values.target)
  values.hours=Number(values.hours)
  return values
}
export function previewPlan(form,changed) {
  const options=planValues(form)
  if (changed==='templateId') form.dataset.manual='1'
  const days=daysBetween(dateKey(),options.examDate)
  const valid=days>0&&days<=366&&options.hours>=.5&&options.hours<=42
  const tpl=recommendTemplate(state.index.content.templates,options,Number(form.dataset.score))
  if (valid&&changed&&!form.dataset.manual) form.elements.templateId.value=tpl.id
  for(const el of form.querySelectorAll('[data-choice]')) el.innerHTML=el.dataset.choice===tpl.id?badge('推荐','blue'):''
  const minutes=Math.floor(days/7)*options.hours*60+Math.floor((days%7)*options.hours*60/7)
  form.querySelector('#plan-estimate').innerHTML=valid?`<div class="row"><span>剩余时间</span><strong>${days} 天 / ${Math.ceil(days/7)} 周</strong></div>
    <div class="row"><span>预计总时长</span><strong>${minutesText(minutes)}</strong></div>`:'<p class="small">请补全考试日期和每周时长。</p>'
}
function calendarPage(plan,selected) {
  const {weeks,options,sessionId}=plan
  const now=dateKey()
  const idx=weeks.findIndex(w=>w.end>=now)
  const current=idx===-1?weeks.length-1:idx
  const focus=Number.isInteger(selected)&&weeks[selected]?selected:current
  const w=weeks[focus]
  const prog=completion(weeks.flatMap(w=>w.tasks))
  const remaining=daysBetween(now,options.examDate)
  const template=state.index.content.templates.find(t=>t.id===options.templateId)
  const done=completion(w.tasks)
  return `${heading('学习计划',`${state.index.content.subject}　目标 ${options.target} 分　考试日期 ${options.examDate}`,
      `<div class="actions"><a href="#/report/${sessionId}" class="btn plain sm">查看诊断</a><a href="#/plan/new/${sessionId}" class="btn soft sm">${icon('SlidersHorizontal',16)}调整计划</a>${subjectButton()}</div>`)}
    <section class="panel plan-progress">
      <div class="row"><div><h2>${h(template.name)}　${badge(remaining>0?'距离考试 '+remaining+' 天':remaining===0?'今天考试':'考试日期已过','blue')}</h2>
      <p>共 ${weeks.length} 周，每周 ${options.hours} 小时<span>已完成 ${prog.done} / ${prog.count} 个任务</span></p></div>
      <strong class="percent">${prog.percent}%</strong></div>${bar(prog.percent)}</section>
    <div class="cols planner">
      <aside class="panel week-list">
        ${panelTitle('每周安排')}
        <div class="week-switch">${weeks.map((item,i)=>{
          const p=completion(item.tasks)
          return `<a class="week-tab ${i===focus?'selected':''}" ${i===focus?'aria-current="step"':''} href="#/plan/week/${i}">
            <div><strong>第 ${i+1} 周${now>=item.start&&now<=item.end?' · 本周':''}</strong>
              <small>${shortDate(item.start)} – ${shortDate(item.end)}</small></div>${p.done===p.count?icon('CircleCheck',19,'text-green'):`<small>${p.done} / ${p.count}</small>`}
          </a>`}).join('')}</div>
      </aside>
      <div class="stack">
        <section class="panel tasks">
          ${panelTitle(`第 ${focus+1} 周任务`,badge(`已完成 ${done.done} / ${done.count}`,done.percent===100?'green':'blue'))}
          <p class="small">${shortDate(w.start)} – ${shortDate(w.end)}　共 ${minutesText(totalMinutes(w.tasks))}</p>
          ${w.tasks.map((t,i)=>`<div class="task-row ${t.done?'done':''} ${t.day===now?'is-today':''}">
            <time datetime="${t.day}" ${t.day===now?'aria-current="date"':''}><b>${shortDate(t.day)}</b><span>${t.day===now?'今天':'星期'+'日一二三四五六'[new Date(t.day+'T12:00:00').getDay()]}</span></time>
            <label><input type="checkbox" data-task="${i}" data-week="${focus}" ${t.done?'checked':''}>
              <span><strong>${h(t.title)}</strong>
              <small>${minutesText(t.minutes)}${!t.done&&t.day<now?'　待补签':''}</small></span>
            </label>
            <button class="mini-btn" data-act="topic" data-key="${t.topicId}" data-from="plan/week/${focus}">去练习</button>
          </div>`).join('')}
          ${done.percent===100?`<p class="text-green small space">${icon('CheckCheck',17)} 本周任务已完成。</p>`:''}
        </section>
        ${insight('plan',planInput(state.index,plan))}
      </div>
    </div>`
}
