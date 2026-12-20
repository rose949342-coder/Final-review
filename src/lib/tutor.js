import {request,settings,ready,cacheInfo} from './model.js'
import {saveCache,state} from './store.js'
import {topicSources,materialKinds,priorities} from './courses.js'
import {answerText,referenceText} from './study.js'
import {labelKey} from './questions.js'
import {answerPrompt,stageAnswers} from './answers.js'

import {dataBoundary as boundary,makePackets,readerPrompt,withContext,applyReading} from './reading.js'
const prompts={
  card:'这是一道自测原题。先概括解决思路，再分步骤解释关键概念、依据和推导，最后给出参考要点。若没有原始参考答案，请注明这是模型建议。若题目信息不足，指出缺少的条件。不得补题、改写选项、打分或判断学生对错。',
  topic:'讲解指定学科的一个知识点。若有考试重点，先明确复习范围，再结合教案讲清理解和应用；只有教案时以教案为主；没有教案时用专业知识讲解。区分原文信息和补充说明，不虚构教材或考试要求。按核心概念、适用条件与方法、易错点、复习建议分段。不要出练习题。',
  solution:'只讲解这道未得满分的原题。如果有得分点明细，先肯定已有步骤，再说明还缺哪些要点。先指出考点和已知条件，再从关键依据开始逐步推理，列出必要中间过程，说明我的回答错在哪里，最后给出核对方法。结合提供的教案和考试重点。遇到参考答案疑误要说明，不能修改判分，禁止另编题。',
}
const msg=(system,payload)=>[{role:'system',content:system},{role:'user',content:JSON.stringify(payload)}]
const strip=raw=>typeof raw==='string'?raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''):''
function extract(raw) {
  try{return JSON.parse(strip(raw))}catch{return null}
}
export async function suggestAnswers(questions,packets,config,signal,report) {
  let received=0
  for(const [i,packet] of packets.entries()){
    const current=settings()
    if(!ready(current)||current.profile!==config.profile||current.binding!==config.binding)throw Error('模型配置已变化，请重新打开资料导入。')
    report(i+1,packets.length,received)
    const raw=await request(config,msg(answerPrompt,packet),signal)
    signal.throwIfAborted()
    const result=extract(raw)
    if(Array.isArray(result?.answers))received+=stageAnswers(questions,packet,result)
  }
  return received
}
// 不传文件路径。长题库分批传题号和题干片段，每一批都保留课程背景。
function outlineFor(subject,limit) {
  const {index,materials}=state
  if(!index.topics.length||limit<150)return
  if(subject&&labelKey(subject)!==labelKey(index.content.subject))return
  const rank=priorities(materials)
  const outline={subject:index.content.subject,focus:[],lesson:[]}
  for(const level of [2,1]) {
    for(const t of index.topics) {
      if(rank.get(t.id)!==level)continue
      const list=level===2?outline.focus:outline.lesson
      list.push(t.name)
      if(JSON.stringify(outline).length>limit){list.pop();break}
    }
  }
  if(outline.focus.length||outline.lesson.length)return outline
}
export function readingBatches(data,kind,reading,limit,withOutline=false,missingOnly=false) {
  const outline=withOutline?outlineFor(reading.subject,Math.floor(limit*.14)):undefined
  return makePackets(data,kind,reading,limit,outline,missingOnly)
}

export async function recognize(reading,packets,signal,step,config) {
  if(!ready(config))throw Error('请先设置模型，或手动核对学科。')
  const reader={...config,model:config.reader||config.model}
  for(const [i,packet] of packets.entries()) {
    const current=settings()
    if(!ready(current)||current.profile!==reader.profile||current.binding!==reader.binding)throw Error('模型配置已变化，已停止识别。')
    step(i+1,packets.length)
    const payload=withContext(packet,reading,reader.maxChars)
    const raw=await request(reader,msg(readerPrompt(packet),payload),signal)
    signal.throwIfAborted()
    // 单批格式异常不丢弃其余批次。只在用户明确点击后重试遗漏项。
    applyReading(reading,packet,extract(raw),reader.model)
  }
  if(!reading.model)throw Error('模型没有返回有效的学科名称，请核对学科。')
}

export function teachingContext(topic,wrong,config=settings(),card) {
  const kind=card?'card':wrong?'solution':'topic'
  const source=state.index.content
  const body={subject:source.subject,chapter:topic.chapterName,topic:topic.name}
  if(wrong) {
    const q=state.index.q.get(wrong.id)
    body.question={stem:q.stem,options:q.options,reference:referenceText(q,wrong.wrong),
      mine:answerText(q,wrong.wrong.value),explanation:q.explanation,
      referenceSource:wrong.wrong.verdict?.fromReference?'导入时提供的参考答案':wrong.wrong.verdict?'上次模型判分的参考答案，需要核对':q.answerSource==='model'?'已采用的模型建议，需独立核对':'导入时核对的答案'}
  }
  const points=wrong?.wrong.verdict?.points
  if(points)body.question.points=points.map(({point,earned,max})=>({point,earned,max}))
  if(card)body.question={type:card.type,stem:card.stem,options:card.options,reference:card.reference,explanation:card.explanation}
  const prompt=boundary+prompts[kind]+'请用简体中文，纯文本分步说明，不用 Markdown。输出 JSON {"lines":["第一段","第二段"]}，每一段讲一个步骤。'
  const budget=Math.max(0,config.maxChars-prompt.length-JSON.stringify(body).length-220)
  const refs=topicSources(topic,state.materials,Math.max(80,Math.min(2400,Math.floor(budget*.42))))
  body.sources=refs.map(r=>({type:materialKinds[r.kind],position:r.position,text:r.text}))
  return {kind,prompt,body,refs,config,course:state.active}
}

function textLines(raw) {
  const parsed=extract(raw)
  const input=strip(raw)
  const rows=Array.isArray(parsed?.lines)?parsed.lines:parsed?[]:
    input&&!/^[{[]/.test(input)?input.split(/\n+/).map(v=>v.trim()).filter(Boolean):[]
  if(!rows.length||rows.length>54||rows.some(s=>typeof s!=='string'||!s.trim()||s.length>4000))throw Error('模型没有返回可用的步骤，请重试。')
  return rows.map(s=>s.trim())
}

export async function teach(ctx,signal,force=false) {
  const {kind,body,config,prompt,course}=ctx
  const info=await cacheInfo(kind,body,config)
  signal.throwIfAborted()
  if(info.exact&&!force)return {...info.exact,cached:true}
  if(!ready(config))return null
  const raw=await request(config,msg(prompt,body),signal)
  signal.throwIfAborted()
  if(state.active!==course||settings().profile!==config.profile)throw Error('学科或模型配置已切换，请重新打开解析。')
  const lines=textLines(raw)
  const item={kind,context:info.context,id:info.id,lines,at:Date.now()}
  await saveCache(item)
  return item
}
