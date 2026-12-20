import {cardQuestion,usableCard,textEntry,needsModel,hasReference} from './items.js'
export const types = { single:'单选题', multiple:'多选题', boolean:'判断题', blank:'填空题' }
export const practiceTypes={...types,choice:'选择题（未分单多选）',written:'主观题'}
export const typeName=q=>q.type==='written'&&q.originalType&&q.originalType!=='自测题'?q.originalType:practiceTypes[q.type]
export const difficulties = ['不限难度','基础','进阶','挑战']
export const levels = ['基础薄弱','有一定基础','基础扎实']
export function newId() {
  if(crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
}
export const ratio = (a,b) => b ? Math.round(100*a/b) : 0
export const pad = n => String(n).padStart(2,'0')
export function dateKey(value = new Date()) {
  const day = new Date(value)
  return `${day.getFullYear()}-${pad(day.getMonth()+1)}-${pad(day.getDate())}`
}
export function addDays(date, n) {
  const day = new Date(date+'T12:00:00')
  day.setDate(day.getDate()+n)
  return dateKey(day)
}
export const daysBetween = (from,to) => Math.round((Date.parse(to) - Date.parse(from))/86400000)
export const weekStart = date => addDays(date, -((new Date(date+'T12:00:00').getDay()+6)%7))
export function indexContent(content) {
  const topics = content.chapters.flatMap((chapter, ci)=>chapter.topics.map((t,ti)=>({
    ...t, ci, ti, chapterId:chapter.id, chapterName:chapter.name, weight:chapter.weight,
  })))
  const cards=(content.cards||[]).filter(usableCard).map(cardQuestion)
  const all=new Map([...content.questions,...cards].map(x=>[x.id,x]))
  const q=content.questionOrder?new Map(content.questionOrder.filter(id=>all.has(id)).map(id=>[id,all.get(id)])):all
  const byTopic = new Map(topics.map(t=>[t.id,t]))
  const groups = new Map(topics.map(t=>[t.id,[]]))
  for (const item of q.values()) groups.get(item.topicId).push(item.id)
  const chapters = content.chapters.map((c,ci)=>({...c,ci, ids:c.topics.flatMap(t=>groups.get(t.id))}))
  return { q, cards, topics, byTopic, groups, chapters, content }
}
export const normalize = s => String(s).normalize('NFKC').trim().replace(/\u2212/g,'-')
export function hasValue(value) {
  return Array.isArray(value) && value.length > 0 && normalize(value[0]) !== ''
}
export function isCorrect(q, value) {
  if (!hasValue(value)||q.type==='written') return false
  if (textEntry(q)) return q.answer.some(a=>normalize(a) === normalize(value[0]))
  return value.length === q.answer.length && q.answer.every(a=>value.includes(a))
}
export function answerText(q,value) {
  if (!hasValue(value)) return '未作答'
  if (textEntry(q)) return value.join(' 或 ')
  return [...value].sort().map(i=>q.type==='boolean'?q.options[i]:String.fromCharCode(65+i)).join('、')
}
// 模型只评本次作答。以后补齐原文答案也不能覆写已经获得的评分。
export function correctFor(q,a) {
  if(a?.verdict)return a.verdict.correct
  // 上一版已确认的主观题按当时的规则回看。未判分和新提交的主观题不能走本地比对。
  if(q.type==='written')return !!a?.gradedAt&&hasValue(a.value)&&q.answer.some(v=>normalize(v)===normalize(a.value[0]))
  return isCorrect(q,a?.value)
}
export const referenceText=(q,a)=>a?.verdict?.answer||(q.answer.length?answerText(q,q.answer):'未附答案')
export const partialCredit=a=>!!a?.verdict?.points&&a.verdict.earned>0&&a.verdict.earned<a.verdict.max
export const pointFraction=v=>Math.round(v.earned*100)/Math.round(v.max*100)
// 交卷前补齐原文答案时，保留作答，撤下未入账的临时评分。已判分的记录维持原样。
export function reconcileDraft(index,session) {
  if(session.finishedAt)return session
  let answers
  for(const [i,a] of session.answers.entries()){
    if(!a?.verdict||a.gradedAt)continue
    const q=index.q.get(session.ids[i])
    if(needsModel(q)&&(!hasReference(q)||a.verdict.fromReference))continue
    answers||=session.answers.slice()
    answers[i]={value:a.value,gradedAt:null}
  }
  return answers?{...session,answers}:session
}
export function result(index,session) {
  let correct=0,answered=0,graded=0,partial=0,credit=0
  const rows=session.ids.map((id,i)=>{
    const question=index.q.get(id)
    const a=session.answers[i]
    const filled=hasValue(a?.value),marked=Boolean(a?.gradedAt)
    const right=marked&&correctFor(question,a)
    const part=marked&&partialCredit(a)
    const earned=right?1:part?pointFraction(a.verdict):0
    credit+=earned
    if(part)partial++
    if(filled)answered++
    if(marked)graded++
    if(right)correct++
    return {question,topic:index.byTopic.get(question.topicId),answered:filled,graded:marked,correct:right,partial:part,earned,i,a}
  })
  const total=rows.length
  // 未满分的作答进入复习范围，保留它实际取得的分数。未答仅在整卷分母中占位。
  return {rows,total,correct,partial,wrong:graded-correct,answered,graded,
    score:ratio(credit,total),earnedRate:ratio(credit,graded),accuracy:ratio(correct,graded)}
}
export function profile(index,session) {
  const stats=result(index,session)
  const measure=item=>({...item,correct:0,count:0,wrong:0,partial:0,credit:0,skipped:0,percent:null})
  const topics=index.topics.map(measure)
  const chapters=index.chapters.map(measure)
  const byId=new Map(topics.map(t=>[t.id,t]))
  for(const row of stats.rows) {
    const topic=byId.get(row.topic.id),chapter=chapters[topic.ci]
    topic.count++
    chapter.count++
    const outcome=!row.answered?'skipped':row.correct?'correct':'wrong'
    topic[outcome]++
    chapter[outcome]++
    topic.credit+=row.earned
    chapter.credit+=row.earned
    if(row.partial){topic.partial++;chapter.partial++}
  }
  for(const item of topics)if(item.count)item.percent=ratio(item.credit,item.count)
  for(const item of chapters)if(item.count)item.percent=ratio(item.credit,item.count)
  const weak=topics.filter(t=>t.wrong>0).sort((a,b)=>a.percent-b.percent||b.count-a.count)
  return {...stats,topics,chapters,weak}
}
export const sessionPath=s=>(s.finishedAt?'report/':s.selfStudy?'self/':'quiz/')+s.id
export function createSession({kind='practice', title, ids, paperId=null, from=null, selfStudy=false},now=Date.now()) {
  if (!ids.length) throw new Error('所选范围暂无可用题目，请更换筛选条件。')
  return {
    id:newId(),kind,title,paperId,from,ids,index:0,...(selfStudy?{selfStudy:true}:{}),
    answers:ids.map(()=>null), marks:[], createdAt:now, updatedAt:now, finishedAt:null, duration:0,
  }
}
export function finish(session,now=Date.now()) {
  return {...session,finishedAt:now,updatedAt:now,answers:session.answers.map(a=>
    !hasValue(a?.value) ? null : {...a,gradedAt:a.gradedAt||now})}
}

const byTime=(a,b)=>a.at-b.at
function eventFor(index,session,i) {
  const id=session.ids[i],a=session.answers[i]
  return {id,at:a.gradedAt,value:a.value,correct:correctFor(index.q.get(id),a),sessionId:session.id,...(a.verdict?{verdict:a.verdict}:{})}
}

// 历史恢复与日常判题共用归档规则。按本地自然日统计，未判分的草稿不进入计数。
function applyEvents(stats,events) {
  const {seen,last,daily,dailyCorrect,mistakes}=stats
  let lastTime,lastDay
  for(const evt of events) {
    const {id,at}=evt
    seen.add(id)
    last.set(id,evt)
    if(lastTime!==at) {lastTime=at;lastDay=dateKey(at)}
    daily.set(lastDay,(daily.get(lastDay)||0)+1)
    const old=mistakes.get(id)
    if(evt.correct) {
      stats.correct++
      dailyCorrect.set(lastDay,(dailyCorrect.get(lastDay)||0)+1)
      if(old&&old.streak<2)mistakes.set(id,{...old,streak:old.streak+1,lastAt:at,next:addDays(lastDay,1)})
    } else {
      mistakes.set(id,{id,missed:(old?.missed||0)+1,streak:0,wrong:evt,lastAt:at,next:lastDay})
    }
  }
  const allMistakes=[...mistakes.values()].sort((a,b)=>b.lastAt-a.lastAt)
  return {...stats,accuracy:ratio(stats.correct,stats.events.length),allMistakes,
    wrong:allMistakes.filter(m=>m.streak<2),archived:allMistakes.filter(m=>m.streak>=2)}
}
export function progress(index,sessions) {
  const events=[]
  for(const session of sessions)session.answers.forEach((a,i)=>{
    if(a?.gradedAt)events.push(eventFor(index,session,i))
  })
  events.sort(byTime)
  return applyEvents({events,seen:new Set(),last:new Map(),daily:new Map(),dailyCorrect:new Map(),mistakes:new Map(),correct:0},events)
}

// 只追加新判分。改卷、时钟回拨或相同时间戳时按完整时间线重建，避免改变先后顺序。
// 不修改已提交的状态，若 IndexedDB 事务失败，原统计仍可直接使用。
export function updateProgress(index,before,previous,next,sessions) {
  const rebuild=()=>({stats:progress(index,sessions),rebuild:true})
  if(previous&&(previous.id!==next.id||previous.ids.length!==next.ids.length))return rebuild()
  const latest=before.events.at(-1)?.at||0
  const added=[]
  for(let i=0;i<next.ids.length;i++) {
    if(previous&&previous.ids[i]!==next.ids[i])return rebuild()
    const old=previous?.answers[i],a=next.answers[i]
    if(old?.gradedAt) {
      if(old.gradedAt!==a?.gradedAt||old.verdict!==a.verdict||old.value.length!==a.value.length||old.value.some((v,j)=>v!==a.value[j]))return rebuild()
    } else if(a?.gradedAt) {
      if(a.gradedAt<=latest)return rebuild()
      added.push(eventFor(index,next,i))
    }
  }
  if(!added.length)return {stats:before,changes:[]}
  added.sort(byTime)
  const stats=applyEvents({
    events:before.events.concat(added),seen:new Set(before.seen),last:new Map(before.last),
    daily:new Map(before.daily),dailyCorrect:new Map(before.dailyCorrect),
    mistakes:new Map(before.mistakes),correct:before.correct
  },added)
  const changes=added.filter(e=>before.mistakes.get(e.id)!==stats.mistakes.get(e.id)).map(e=>stats.mistakes.get(e.id))
  return {stats,changes}
}
export function studyWeek(stats,start) {
  const dates=Array.from({length:7},(_,i)=>addDays(start,i))
  let answered=0,correct=0,active=0
  for(const day of dates) {
    const n=stats.daily.get(day)||0
    if(n)active++
    answered+=n
    correct+=stats.dailyCorrect.get(day)||0
  }
  return {dates,answered,correct,active}
}
export function pickQuestions(ids, count, stats, shuffle=false) {
  const candidates=[...ids]
  if (shuffle) {
    for (let i=candidates.length-1; i>0; i--) {
      const j=Math.floor(Math.random()*(i+1))
      ;[candidates[i],candidates[j]]=[candidates[j],candidates[i]]
    }
  } else {
    candidates.sort((a,b)=>(stats.last.get(a)?.at||0)-(stats.last.get(b)?.at||0))
  }
  return candidates.slice(0,count||ids.length)
}
export function filterQuestions(index,{chapter='',topic='',year='',type='',difficulty='',unseen=false,source=''},stats) {
  return [...index.q.values()].filter(q=>
    (!source||(source==='model'?needsModel(q):!needsModel(q))) &&
    (!chapter||index.byTopic.get(q.topicId).chapterId===chapter) &&
    (!topic||q.topicId===topic) && (!year||String(q.year)===String(year)) &&
    (!type||q.type===type) && (!difficulty||q.difficulty===Number(difficulty)) &&
    (!unseen||!stats.seen.has(q.id))
  ).map(q=>q.id)
}
