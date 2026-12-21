import {templates as defaultTemplates} from './templates.js'
import {usableCard,cardQuestion} from './items.js'
import {newId,pickQuestions} from './study.js'
import {labelKey,answerFor,forStudy,fallbackTopic,questionKey as identity} from './questions.js'
import {validateContent,validatePages} from './validate.js'

export const materialKinds={lesson:'教案',exercise:'练习',focus:'考试重点'}
export function emptyCourse(subject,templates=defaultTemplates) {
  return {kind:'review.content',version:1,id:newId(),subject,example:false,workspace:true,
    previewSubject:'',chapters:[],questions:[],papers:[],samples:[],templates}
}
const answers=q=>JSON.stringify([q.type,q.answer.slice().sort()])

// 题干和选项只从本地原文取。未核对的模型建议不能写入答案或影响判分。
export function mergeMaterial(content,draft,templates) {
  const {data,kind,past,subject,topics,questions,year}=draft
  if(!Object.hasOwn(materialKinds,kind)||!subject?.trim()||subject.length>50)throw Error('请确认学科和资料类别。')
  if(content&&labelKey(content.subject)!==labelKey(subject))throw Error('所选学科已变更，请返回后重新核对。')
  const pack=content?structuredClone(content):emptyCourse(subject.trim(),templates)
  pack.workspace=true
  const existing=new Map(pack.questions.map(q=>[identity(q),q]))
  const cards=new Map((pack.cards||[]).map(q=>[identity(q),q]))
  const order=new Set(pack.questionOrder||[...pack.questions,...(pack.cards||[])].map(q=>q.id))
  let cardsAdded=0
  const chapterMap=new Map(pack.chapters.map(c=>[labelKey(c.name),c]))
  const topicMap=new Map(pack.chapters.flatMap(c=>c.topics.map(t=>[labelKey(t.name),t])))
  const byChapter=new Map(pack.chapters.flatMap(c=>c.topics.map(t=>[labelKey(c.name)+'\0'+labelKey(t.name),t])))
  const usedTopics=new Set(),questionIds=new Set()
  const material={...validatePages({...data,kind}),id:newId(),kind,createdAt:Date.now(),past:kind==='exercise'&&!!past}
  function bind(name,chapter) {
    name=name?.trim()||'综合应用'
    const key=labelKey(name)
    const section=chapter?.trim()||'课程知识点'
    const k=labelKey(section),code=k+'\0'+key
    let topic=chapter?byChapter.get(code):topicMap.get(key)
    if(!topic&&chapter)topic=byChapter.get('课程知识点\0'+key)
    if(!topic) {
      if(!chapterMap.has(k)) {
        const c={id:newId(),name:section,topics:[],weight:1}
        pack.chapters.push(c)
        chapterMap.set(k,c)
      }
      topic={id:newId(),name,keywords:[name]}
      chapterMap.get(k).topics.push(topic)
      topicMap.set(key,topic)
      byChapter.set(code,topic)
    }
    const id=topic.id
    usedTopics.add(id)
    return id
  }
  if(kind!=='exercise') {
    if(!topics.length)throw Error('请至少填一个知识点，方便之后查找和解析。')
    for(const name of topics)bind(name)
  }else{
    const kept=questions.filter(row=>!row.excluded)
    const scored=new Set(kept.filter(r=>r.included).map(identity))
    for(const row of kept) {
      if(draft.keepCards!==false&&!row.skipStudy&&forStudy(row)&&usableCard(row)) {
        const token=identity(row)
        if(scored.has(token))continue
        const previous=cards.get(token),fixed=existing.get(token)
        const reference=row.selfOnly?row.rawAnswer.slice(0,15000).trim():''
        if(previous&&reference&&previous.reference&&previous.reference!==reference)
          throw Error('第 '+row.number+' 题与已有原题的参考答案冲突，请核对后再导入。')
        let item=fixed||previous
        if(!item) {
          item={id:newId(),topicId:bind(row.topic||fallbackTopic(row),row.chapter),type:row.type||'自测题',
            stem:row.stem,number:row.number,options:[...row.options],reference,explanation:row.explanation,
            note:row.note||'',year:row.year||year||null,difficulty:row.difficulty||2}
          cards.set(token,item)
          cardsAdded++
        }else if(previous&&reference&&!previous.reference) {
          previous.reference=reference
          previous.upgraded=true
          cardsAdded++
        }
        questionIds.add(item.id)
        order.add(item.id)
        usedTopics.add(item.topicId)
        continue
      }
      if(!row.included)continue
      const values=answerFor(row)
      const q={...values,id:newId(),stem:row.stem,year:row.year||year||null,difficulty:row.difficulty,explanation:row.explanation}
      if(row.confirmedModel&&row.confirmedModel===row.rawAnswer)q.answerSource='model'
      const token=identity(q)
      const previous=cards.get(token)
      if(previous) {
        // 沿用自测原题的 ID，让以前的答卷、历史评分、原卷顺序和错题仍可回看。
        q.id=previous.id
        q.previousType=cardQuestion(previous).type
        q.topicId=previous.topicId
        cards.delete(token)
      }
      const old=existing.get(token)
      if(row.reused&&(!past||row.reused!==old?.id))throw Error('沿用的原题已变化，请重新核对当前学科与答案。')
      if(old) {
        if(answers(q)!==answers(old))throw Error('第 '+row.number+' 题与已有原题的答案冲突，请核对后再导入。')
        questionIds.add(old.id)
        usedTopics.add(old.topicId)
        continue
      }
      q.topicId||=bind(row.topic||fallbackTopic(row),row.chapter)
      usedTopics.add(q.topicId)
      order.add(q.id)
      pack.questions.push(q)
      questionIds.add(q.id)
      existing.set(token,q)
    }
    if(cards.size||pack.cards)pack.cards=[...cards.values()]
    if(cards.size||pack.questionOrder)pack.questionOrder=[...order]
    if(!questionIds.size)throw Error('请至少保留一道题干和选项完整的原题。')
  }
  material.questionIds=[...questionIds]
  material.topicIds=[...usedTopics]
  const added=pack.questions.length-(content?.questions.length||0)
  if(material.past) {
    const same=pack.papers.find(p=>p.past&&JSON.stringify(p.questionIds)===JSON.stringify(material.questionIds))
    if(same&&!added&&!cardsAdded)throw Error('这套真题已经导入，可以直接在诊断测评中使用。')
    // 同一套试卷补上答案时保留原卷 ID，避免出现两张相同的诊断卷。
    if(!same)pack.papers.push({id:material.id,name:material.name.replace(/\.(pdf|docx?|pptx|txt|csv)$/i,'').slice(0,100)||'历年真题',
      past:true,year:year||null,questionIds:material.questionIds})
  }
  if(kind==='exercise'&&!material.past&&!added&&!cardsAdded)throw Error('所选题目已经在当前学科的题库里了。')
  return {content:validateContent(pack),material,added,cardsAdded}
}

export function priorities(materials) {
  const rank=new Map()
  for(const m of materials) {
    if(m.kind==='exercise')continue
    const weight=m.kind==='focus'?2:1
    for(const key of [...(m.topicIds||[]),...(m.findings||[]).map(f=>f.topicId)])
      rank.set(key,Math.max(weight,rank.get(key)||0))
  }
  return rank
}
export function selectPractice(index,materials,stats,ids,count,order='fresh') {
  if(order==='original')return ids.slice(0,count||ids.length)
  if(order==='random')return pickQuestions(ids,count,stats,true)
  const rank=priorities(materials)
  const candidates=pickQuestions(ids,ids.length,stats)
  const weight=id=>Number(!stats.seen.has(id))*3+(rank.get(index.q.get(id).topicId)||0)
  if(rank.size)candidates.sort((a,b)=>weight(b)-weight(a))
  return candidates.slice(0,count||ids.length)
}

// 一份原卷完整保留原顺序。没有原卷时，只用零散原题，按考点轮换取题。
export function availablePapers(index) {
  return index.content.papers.slice().sort((a,b)=>Number(!!b.past)-Number(!!a.past)||(b.year||0)-(a.year||0))
}
export function looseQuestions(index,materials,stats) {
  if(!index.content.workspace&&index.content.papers.length)return []
  const used=new Set(index.content.papers.flatMap(p=>p.questionIds))
  const loose=[...index.q.keys()].filter(id=>!used.has(id))
  const ids=selectPractice(index,materials,stats,loose,0)
  const groups=new Map()
  for(const id of ids) {
    const topic=index.q.get(id).topicId
    if(!groups.has(topic))groups.set(topic,[])
    groups.get(topic).push(id)
  }
  const result=[]
  for(let round=0;result.length<Math.min(20,ids.length);round++) {
    for(const group of groups.values()) {
      if(group[round])result.push(group[round])
      if(result.length===20)break
    }
  }
  return result
}

// 每类资料分别分配篇幅，长讲义不能挤掉考试重点。只把所选学科的片段交给模型。
export function topicSources(topic,materials,size=1500) {
  const refs=[]
  for(const kind of ['focus','lesson']) {
    let remaining=size
    for(const m of materials) {
      if((m.kind||'lesson')!==kind)continue
      const hit=m.findings?.find(f=>f.topicId===topic.id)
      const direct=m.topicIds?.includes(topic.id)
      if(!hit&&!direct)continue
      const positions=hit?hit.refs.slice().sort((a,b)=>b.inTitle-a.inTitle||b.count-a.count).map(r=>r.n):m.pages.map((_,i)=>i)
      const shown=new Set()
      for(const n of positions.slice(0,3)) {
        if(shown.has(n))continue
        const page=m.pages[n].trim()
        if(!page)continue
        const pos=page.toLowerCase().indexOf(topic.name.toLowerCase())
        const start=Math.max(0,pos-100)
        const cap=Math.min(remaining,1000)
        let text=page.slice(start,start+cap),end=n
        shown.add(n)
        // Word 常把短标题和解释拆成不同段。向后取正文，不能跨到下一考点。
        while(m.unit==='段'&&end+1<m.pages.length&&end-n<3&&text.length<cap-20) {
          const next=m.pages[end+1].trim()
          if(shown.has(end+1)||/^(?:#{1,6}\s|第[一二三四五六七八九十百\d]+[章节讲]|[一二三四五六七八九十]+、|【?(?:知识点|考点|章节|单元|主题)\s*[:：])/.test(next))break
          text+='\n'+next.slice(0,cap-text.length-1)
          shown.add(++end)
        }
        refs.push({kind,id:m.id,name:m.name,position:'第 '+(n+1)+(end>n?'–'+(end+1):'')+' '+m.unit,text})
        remaining-=text.length
        if(remaining<=0)break
      }
      if(remaining<=0)break
    }
  }
  return refs
}
