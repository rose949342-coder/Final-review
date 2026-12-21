// 只取约定字段。学习备份不能改动浏览器里的模型地址和凭据。
import { types, indexContent, normalize, addDays, dateKey } from './study.js'
import {manyChoices,needsModel,textEntry,usableCard} from './items.js'
import {parseVerdict} from './grading.js'
import { generatePlan } from './planner.js'

function ensure(ok,message) {
  if (!ok) throw new Error(message)
}
function str(x,path,max=500,empty=false) {
  ensure(typeof x==='string'&&(empty||x.trim())&&x.length<=max,`${path} 需要${empty?'':'非空'}文字，最多 ${max} 字。`)
  return x
}
function id(x,path) {
  ensure(typeof x==='string' && /^[a-zA-Z0-9][\w-]{0,79}$/.test(x),`${path} 的 ID 应以英文字母或数字开头，只用字母、数字、短横线和下划线，最多 80 位。`)
  return x
}
function number(x,lo,hi,path,int=true) {
  ensure(Number.isFinite(x)&&(!int||Number.isInteger(x))&&x>=lo&&x<=hi,`${path} 应在 ${lo} 到 ${hi} 之间。`)
  return x
}
function list(x,lo,hi,path) {
  ensure(Array.isArray(x),path+' 需要列表。')
  if(hi===null)ensure(x.length>=lo,`${path} 至少需要 ${lo} 项。`)
  else ensure(x.length>=lo&&x.length<=hi,`${path} 需要 ${lo===hi?lo:lo+' 至 '+hi} 项。`)
  return x
}
function unique(items,path) {
  ensure(new Set(items).size===items.length,`${path} 有重复项。`)
  return items
}
function collection(items,lo,hi,path,parse) {
  const result=list(items,lo,hi,path).map((v,i)=>{
    const p=`${path}第 ${i+1} 项`
    const key=id(v?.id,p)
    return {id:key,...parse(v,p+' ('+key+')')}
  })
  unique(result.map(x=>x.id),path+' ID')
  return result
}
const time=(x,p)=>number(x,1,8640000000000000,p)
function date(x,p) {
  ensure(typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&dateKey(x+'T12:00:00')===x,`${p} 日期无效。`)
  return x
}
function allowed(x,choices,p) {
  ensure(choices.includes(x),`${p} 的值无效。`)
  return x
}

export function validatePages(v,p='资料') {
  const max=v.kind==='exercise'&&(v.unit==='行'||v.unit==='段')?10001:600
  const pages=list(v.pages,1,max,p+'内容').map(t=>str(t,p+'正文',400000,true))
  const joined=pages.join('\n')
  ensure(joined.trim() && joined.length<=1500000,p+' 没有可读取文字，或超过 150 万字。')
  return {name:str(v.name,p+'名称',300),unit:allowed(v.unit,['页','段','行','节'],p+'定位单位'),pages}
}
// 不按学科名匹配，允许用户自行导入同名学科。
export const retiredPack=p=>p?.example===true&&['sample-calculus-1','tour-calculus-1'].includes(p.id)

export function validateContent(input) {
  ensure(input?.kind==='review.content' && input.version===1,'请选择第 1 版教研内容包 JSON。')
  ensure(!retiredPack(input),'旧版内置题库已移除，请导入自己的学习资料。')
  const workspace=input.workspace===true
  const chapters=collection(input.chapters,workspace?0:1,null,'章节',(c,p)=>({
    name:str(c.name,p+'名称',80), weight:number(c.weight??1,.2,5,p+'权重',false),
    topics:collection(c.topics,1,workspace?500:80,p+'知识点',(t,k)=>({
      name:str(t.name,k+'名称',80),
      keywords:unique(list(t.keywords,1,32,k+'关键词').map(s=>str(s,k+'关键词',80).trim()),k+'关键词')
    }))
  }))
  const topicIds=new Set(unique(chapters.flatMap(c=>c.topics.map(t=>t.id)),'知识点 ID'))
  const questions=collection(input.questions,workspace?0:1,10000,'题库',(q,p)=>{
    const type=allowed(q.type,Object.keys(types),p+'题型')
    const blank=type==='blank', bool=type==='boolean'
    const options=unique(list(q.options,blank?0:2,blank?0:bool?2:10,p+'选项').map(s=>str(s,p+'选项',3000)),p+'选项')
    const answer=unique(list(q.answer,type==='multiple'?2:1,blank?20:type==='multiple'?options.length:1,p+'答案').map(a=>
      blank?str(a,p+'答案',500):number(a,0,options.length-1,p+'答案下标')
    ),p+'答案')
    if (blank) unique(answer.map(normalize),p+'填空答案')
    ensure(topicIds.has(q.topicId),p+' 引用了不存在的知识点。')
    return {topicId:q.topicId,year:q.year==null?null:number(q.year,1900,2200,p+'年份'),
      difficulty:number(q.difficulty,1,3,p+'难度'), type, stem:str(q.stem,p+'题干',15000),
      options,answer,explanation:str(q.explanation,p+'解析',15000,workspace),
      ...(workspace&&q.answerSource==='model'?{answerSource:'model'}:{}),
      ...(workspace&&q.previousType?{previousType:allowed(q.previousType,['choice','single','multiple','boolean','blank','written'],p+'原题型')}:{})}
  })
  const cards=workspace&&input.cards?collection(input.cards,0,10000,'自测题',(q,p)=>{
    ensure(topicIds.has(q.topicId),p+' 引用了不存在的知识点。')
    return {topicId:q.topicId,number:number(q.number,0,99999,p+'原题号'),type:str(q.type,p+'原题型',80),
      stem:str(q.stem,p+'题干',15000),options:list(q.options,0,10,p+'选项').map(o=>str(o,p+'选项',3000)),
      reference:str(q.reference,p+'参考',15000,true),explanation:str(q.explanation,p+'解析',15000,true),note:str(q.note,p+'提示',500,true),
      ...(q.difficulty!=null?{difficulty:number(q.difficulty,1,3,p+'难度'),year:q.year==null?null:number(q.year,1900,2200,p+'年份')}:{}),
      ...(q.upgraded===true?{upgraded:true}:{})}
  }):[]
  const all=unique([...questions,...cards].map(q=>q.id),'原题 ID')
  const ids=new Set([...questions,...cards.filter(usableCard)].map(q=>q.id))
  let questionOrder
  if(workspace&&input.questionOrder) {
    const known=new Set(all)
    questionOrder=unique(list(input.questionOrder,all.length,all.length,'原题顺序'),'原题顺序')
    for(const key of questionOrder)ensure(known.has(key),'原题顺序中存在未知题目。')
  }
  const covered=new Set(questions.map(q=>q.topicId))
  if(!workspace)for (const item of topicIds) ensure(covered.has(item),`知识点 ${item} 暂无配套题目。`)
  const papers=collection(input.papers,workspace?0:1,workspace?500:20,'诊断卷',(v,p)=>{
    const questionIds=unique(list(v.questionIds,workspace?1:20,workspace?10000:20,p+'题目'),p+'题目')
    for (const key of questionIds) ensure(ids.has(key),p+' 引用了不存在的题目 '+String(key).slice(0,80)+'。')
    return {name:str(v.name,p+'名称',100),questionIds,...(workspace&&v.past===true?{past:true,year:v.year==null?null:number(v.year,1900,2200,p+'年份')}:{})}
  })
  const templates=collection(input.templates,3,3,'计划模板',(v,p)=>({
    name:str(v.name,p+'名称',40), description:str(v.description,p+'说明',200), focus:number(v.focus,0,1,p+'侧重',false),
    actions:list(v.actions,3,3,p+'任务').map(s=>str(s,p+'任务',60))
  }))
  const samples=collection(input.samples,0,20,'配套资料',validatePages)
  return {kind:'review.content',version:1,id:id(input.id,'内容包'),example:false,
    ...(workspace?{workspace:true}:{}),subject:str(input.subject,'主学科',50),previewSubject:workspace?'':str(input.previewSubject,'预留学科',50),
    chapters,questions,papers,templates,samples,...(cards.length?{cards}:{}),...(questionOrder?{questionOrder}:{})}
}

function validateSession(s,p,index) {
  const kind=allowed(s.kind,['practice','wrong','exam'],p+'类型')
  const ids=unique(list(s.ids,1,10000,p+'题目'),p+'题目')
  const paper=index.content.papers.find(x=>x.id===s.paperId)
  const assembled=kind==='exam'&&s.paperId===null&&index.content.workspace&&ids.length<=20
  if (kind==='exam'&&!assembled) ensure(paper && JSON.stringify(ids)===JSON.stringify(paper.questionIds),p+' 和原试卷不匹配。')
  const ended=s.finishedAt==null ? null : time(s.finishedAt,p+'交卷时间')
  const answers=list(s.answers,ids.length,ids.length,p+'回答').map((a,i)=>{
    const q=index.q.get(ids[i])
    ensure(q,p+' 题目已失效。')
    if (a===null) return null
    // 原文未标明单多选时，补答案前的草稿可能选了多项，保留这些原始选择。
    const oldValues=q.previousType==='choice'&&a?.value?.length>1||q.previousType==='written'&&textEntry(q)
    const variant=q.previousType&&(a?.verdict||oldValues)?{...q,type:q.previousType}:q
    const value=unique(list(a?.value,1,manyChoices(variant)?q.options.length:1,p+'回答').map(v=>
      textEntry(variant)?str(v,p+'作答',variant.type==='written'?15000:500):number(v,0,q.options.length-1,p+'选项')
    ),p+'回答')
    const gradedAt=a.gradedAt==null ? null : time(a.gradedAt,p+'判分时间')
    ensure((!ended||gradedAt)&&(kind!=='exam'||ended||!gradedAt),p+' 的判分状态冲突。')
    const verdict=a.verdict==null?null:parseVerdict(variant,value,a.verdict,{saved:true})
    if(a.verdict!=null)ensure(verdict&&(needsModel(q)||q.previousType||q.upgraded),p+' 模型评分无效。')
    // 保留旧版有参考答案的主观题历史成绩，旧题库和答卷都无需迁移或重新请求模型。
    if(gradedAt&&!q.answer.length)ensure(verdict,p+' 缺少模型评分。')
    if(verdict?.points) {
      ensure(a.verdict.earned===verdict.earned&&a.verdict.max===verdict.max&&a.verdict.correct===verdict.correct,p+' 得分点与评分冲突。')
      ensure(verdict.fromReference||!q.answer.length||q.upgraded||q.previousType,p+' 参考答案来源不一致。')
    }
    return {value,gradedAt,...(verdict?{verdict}:{})}
  })
  return {kind,ids,answers,...(kind==='practice'&&s.selfStudy===true?{selfStudy:true}:{}),title:str(s.title,p+'标题',400),paperId:kind==='exam'?s.paperId:null,
    from:s.from==null?null:str(s.from,p+'来源',200),index:number(s.index,0,ids.length-1,p+'题号'),
    marks:unique(list(s.marks,0,ids.length,p+'标记').map(n=>number(n,0,ids.length-1,p+'标记')),p+'标记'),
    createdAt:time(s.createdAt,p+'时间'),updatedAt:time(s.updatedAt,p+'时间'),finishedAt:ended,
    duration:number(s.duration,0,1e12,p+'时长',false)}
}

export function readPackage(input) {
  if (input?.kind==='review.content') return {content:validateContent(input),sessions:[],plan:null,materials:[],cache:[]}
  ensure(input?.kind==='review.snapshot'&&input.version===1,'文件格式不匹配。请选择学习备份或教研内容包 JSON。')
  const content=validateContent(input.content)
  const index=indexContent(content)
  const sessions=collection(input.sessions,0,50000,'练习记录',(v,p)=>validateSession(v,p,index))
  let plan=null
  if (input.plan) {
    const v=input.plan
    const session=sessions.find(s=>s.id===v.sessionId)
    ensure(session&&v.options,'计划引用的测评不存在。')
    date(v.options.examDate,'考试日期')
    number(v.options.hours,.5,42,'每周时长',false)
    const scope=content.workspace&&v.topicIds?new Set(unique(list(v.topicIds,1,index.topics.length,'计划知识点'),'计划知识点')):null
    if(scope)for(const key of scope)ensure(index.groups.get(key)?.length,'计划知识点已失效。')
    ensure(v.scheduleVersion==null||v.scheduleVersion===2,'计划版本无法识别，请用生成备份时的版本恢复。')
    plan=generatePlan(index,session,v.options,date(v.start,'计划开始'),scope,v.scheduleVersion??1)
    list(v.weeks,plan.weeks.length,plan.weeks.length,'周计划')
    plan.weeks.forEach((week,i)=>{
      const tasks=list(v.weeks[i]?.tasks,week.tasks.length,week.tasks.length,'学习任务')
      week.tasks.forEach((t,j)=>{
        ensure(tasks[j]?.topicId===t.topicId && tasks[j].day===t.day && typeof tasks[j].done==='boolean','计划任务与测评不匹配。')
        t.done=tasks[j].done
      })
    })
  }
  const materials=collection(input.materials,0,500,'个人资料',(v,p)=>{
    const record={...validatePages(v,p),createdAt:time(v.createdAt,p)}
    if(v.kind==null)return record
    const kind=allowed(v.kind,['lesson','exercise','focus'],p+'类别')
    const topicIds=unique(list(v.topicIds,0,index.topics.length,p+'知识点'),p+'知识点')
    const questionIds=unique(list(v.questionIds,0,index.q.size,p+'题目'),p+'题目')
    for(const key of topicIds)ensure(index.byTopic.has(key),p+'知识点已失效。')
    for(const key of questionIds)ensure(index.q.has(key),p+'原题已失效。')
    return {...record,kind,topicIds,questionIds,past:kind==='exercise'&&v.past===true}
  })
  const cache=collection(input.cache,0,2000,'解读记录',(v,p)=>({
    kind:allowed(v.kind,['report','plan','material','topic','solution','card'],p),context:id(v.context,p),at:time(v.at,p),
    lines:list(v.lines,1,54,p).map(s=>str(s,p,['topic','solution','card'].includes(v.kind)?4000:600)),example:v.example===true,
  }))
  return {content,sessions,plan,materials,cache}
}
