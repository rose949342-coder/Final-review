import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localReading,answerFor,applyAnswerKey} from '../src/lib/questions.js'
import {mergeMaterial,looseQuestions} from '../src/lib/courses.js'
import {needsModel} from '../src/lib/items.js'
import {indexContent,filterQuestions,createSession,progress,profile,finish,result,isCorrect,referenceText,updateProgress,reconcileDraft} from '../src/lib/study.js'
import {awaitingGrade,gradeBatches,readGrades,parseVerdict,gradingPrompt} from '../src/lib/grading.js'
import {readPackage,validateContent} from '../src/lib/validate.js'

// 离线顺序标记，无学科答案。模型协议检查只使用测试返回值。
const source=[
  '1. 【判断题】LOCAL\n答案：正确','2. 【单选题】ITEM_A\nA. v0 B. v1',
  '3. 【填空题】ITEM_B ____','4. 【简答题】ITEM_C',
  '5. 【论述题】ITEM_D\n参考答案：REF_D','6. 【多选题】ITEM_E\nA. a B. b C. c',
  '7. 【判断题】ITEM_F','8. 【填空题】LOCAL_BLANK ____\n答案：x|X'
]
function draft(lines=source,past=false) {
  const data={pages:lines,unit:'段',name:'TEST'}
  const reading=localReading(data,'exercise')
  for(const row of reading.questions) {
    try{answerFor(row);row.included=true}catch{row.included=false}
  }
  return {...reading,subject:'TEST',kind:'exercise',past,data,keepCards:true}
}
function load(past=false) {
  const {content,material}=mergeMaterial(null,draft(source,past))
  const index=indexContent(content)
  const ids=[...index.q.keys()]
  const s=createSession({kind:'exam',title:'TEST',ids,paperId:past?material.id:null})
  s.answers=[[0],[1],['fill'],['text\nline'],['REF_D'],[0,2],[1],null].map(value=>value?{value,gradedAt:null}:null)
  return {content,material,index,ids,s}
}
const verdict=(n,correct,answer)=>({n,correct,answer,reason:'reason '+n})
const rows=[verdict(6,true,'AC'),verdict(2,false,'A'),verdict(7,true,'错误'),verdict(4,false,'REF_C'),verdict(3,true,'FILL')]
function snapshot({content,material,s}){
  return {kind:'review.snapshot',version:1,content,materials:[material],sessions:[s],cache:[],plan:null}
}
function mark(ctx) {
  const {index,s}=ctx
  for(const batch of gradeBatches(index,s,awaitingGrade(index,s),8000)){
    for(const {i,verdict} of readGrades(index,s,batch,JSON.stringify({grades:rows})))s.answers[i].verdict=verdict
  }
}
test('同一份混合原题可在自由练习筛选、零散题组卷和历年卷使用，保留导入顺序',()=>{
  for(const past of [true,false]) {
    const {content,index,material,ids}=load(past)
    const qs=[...index.q.values()]
    assert.equal(qs.length,8)
    assert.deepEqual(qs.map(q=>q.type),['boolean','single','blank','written','written','multiple','boolean','blank'])
    assert.deepEqual(qs.map(needsModel),[false,true,true,true,false,true,true,false])
    assert.ok(isCorrect(qs[4],[' REF_D ']))
    assert.ok(!isCorrect(qs[4],['REF_X']))
    assert.ok(isCorrect(qs[7],['X']))
    assert.deepEqual(filterQuestions(index,{source:'model'}),[1,2,3,5,6].map(n=>ids[n]))
    assert.deepEqual(filterQuestions(index,{type:'written'}),[ids[3],ids[4]])
    assert.deepEqual(material.questionIds,ids)
    assert.deepEqual(looseQuestions(index,[material],progress(index,[])),past?[]:ids)
    if(past)assert.deepEqual(content.papers[0].questionIds,ids)
    else assert.equal(content.papers.length,0)
  }
})
test('没有一道标准答案也能保留试卷，新版读取旧自测题无需重新导入',()=>{
  const data=mergeMaterial(null,draft(source.slice(1,4),true))
  assert.equal(data.content.papers[0].questionIds.length,3)
  assert.equal(data.material.past,true)
  const prior=structuredClone(data.content)
  delete prior.questionOrder
  prior.papers=[]
  for(const q of prior.cards){delete q.difficulty;delete q.year}
  const index=indexContent(validateContent(prior))
  assert.equal(looseQuestions(index,[],progress(index,[])).length,3)
  assert.ok(index.cards.every(needsModel))
})
test('阅卷只含无答案的已答题，按答题卡编号绑定，超限不截断，未知、漏评、重复、冲突或空结果均不判错',()=>{
  const {index,s}=load()
  s.answers[3]=null
  const pending=awaitingGrade(index,s)
  assert.deepEqual(pending,[1,2,5,6])
  assert.throws(()=>gradeBatches(index,s,pending,gradingPrompt.length+15),/上限/)
  const [batch]=gradeBatches(index,s,[0,1,2,3,4,5,6],8000)
  assert.deepEqual(batch.questions.map(q=>q.n),[2,3,6,7])
  assert.deepEqual(batch.questions.map(q=>q.mine),['B','fill','A、C','错误'])
  assert.doesNotMatch(JSON.stringify(batch),/LOCAL|ITEM_C|ITEM_D|REF_D|TEST_KEY|filename|sessionId/)
  const bad=[verdict(2,true,'A'),verdict(6,true,'AD'),verdict(7,true,'错误'),verdict(7,false,'正确'),verdict(3,null,''),verdict(1,true,'正确')]
  for(const raw of ['{}','test',JSON.stringify({grades:bad}),JSON.stringify({grades:[{...rows[1],reason:''}]})])
    assert.deepEqual(readGrades(index,s,batch,raw),[])
  assert.equal(readGrades(index,s,batch,JSON.stringify({grades:rows})).length,4)
  assert.equal(parseVerdict(index.q.get(s.ids[2]),['fill'],verdict(3,false,'fill')),null)
})
test('分批评分中断可恢复，仅补评遗漏题，交卷前不计错题，交卷后统计、错题和备份一致',()=>{
  const ctx=load(true)
  const {index,s,ids}=ctx
  mark(ctx)
  delete s.answers[2].verdict
  const saved=readPackage(snapshot(ctx)).sessions[0]
  assert.deepEqual(awaitingGrade(index,saved),[2])
  assert.equal(result(index,saved).graded,0)
  assert.equal(progress(index,[saved]).events.length,0)
  const copy={...ctx,s:saved}
  mark(copy)
  copy.s=finish(saved)
  const report=profile(index,copy.s)
  assert.deepEqual([report.correct,report.wrong,report.graded,report.answered,report.score],[5,2,7,7,63])
  const stats=progress(index,[copy.s])
  assert.equal(stats.mistakes.get(ids[1]).wrong.verdict.answer,'A')
  assert.equal(stats.mistakes.get(ids[3]).wrong.verdict.reason,'reason 4')
  assert.deepEqual(updateProgress(index,progress(index,[]),saved,copy.s,[copy.s]).stats,stats)
  const pkg=snapshot(copy)
  assert.deepEqual(readPackage(pkg).sessions[0],copy.s)
  const fake=structuredClone(pkg)
  fake.sessions[0].answers[0].verdict=saved.answers[6].verdict
  assert.throws(()=>readPackage(fake),/评分/)
  delete pkg.sessions[0].answers[1].verdict
  assert.throws(()=>readPackage(pkg),/缺少模型评分/)
})
test('补充标准答案后继续使用原题 ID 和新答案，不改写过去的模型评分',()=>{
  const ctx=load()
  mark(ctx)
  ctx.s=finish(ctx.s)
  const added=mergeMaterial(ctx.content,draft([source[1]+'\n答案：B']))
  const upgraded=readPackage({...snapshot(ctx),content:added.content})
  const index=indexContent(upgraded.content)
  const q=index.q.get(ctx.ids[1])
  assert.equal(index.q.size,8)
  assert.deepEqual(q.answer,[1])
  assert.equal(isCorrect(q,[1]),true)
  assert.equal(referenceText(q,upgraded.sessions[0].answers[1]),'A')
  assert.equal(profile(index,upgraded.sessions[0]).score,63)
  assert.equal(progress(index,upgraded.sessions).wrong.length,2)
})

test('大题支持单独的答与批量参考答案，使用本机比对，不把题干里的作答提示当答案',()=>{
  const paper=draft(['1. 【简答题】ITEM\n答：REF','2. 【计算题】请作答：ITEM2','3. 【论述题】ITEM3\n参考要点：TEXT'])
  assert.deepEqual(paper.questions.map(q=>q.rawAnswer),['REF','','TEXT'])
  assert.equal(applyAnswerKey(paper.questions,'1.不要替换 2.REF2 3.不要替换'),1)
  const {content}=mergeMaterial(null,paper)
  const index=indexContent(content)
  const qs=[...index.q.values()]
  assert.equal(qs.length,3)
  assert.deepEqual(qs.map(q=>q.answer),[['REF'],['REF2'],['TEXT']])
  assert.ok(isCorrect(qs[1],[' ＲＥＦ２ ']))
  assert.ok(!isCorrect(qs[2],['OTHER']))
  assert.equal(qs.filter(needsModel).length,0)
})

test('补答案后同一套历年卷不会重复，未交卷的临时评分让位于原文，历史记录不变',()=>{
  const ctx=load(true)
  mark(ctx)
  const finished=finish(ctx.s)
  const lines=source.slice()
  lines[1]+='\n答案：B'
  lines[3]+='\n答：text\nline'
  const updated=mergeMaterial(ctx.content,draft(lines,true))
  const index=indexContent(updated.content)
  assert.deepEqual(index.content.papers,ctx.content.papers)
  assert.throws(()=>mergeMaterial(updated.content,draft(lines,true)),/已经导入/)
  assert.equal(reconcileDraft(index,finished),finished)
  const saved=reconcileDraft(index,ctx.s)
  assert.notEqual(saved,ctx.s)
  assert.deepEqual(saved.answers[1],{value:[1],gradedAt:null})
  assert.deepEqual(saved.answers[3],{value:['text\nline'],gradedAt:null})
  assert.equal(saved.answers[2],ctx.s.answers[2])
  assert.deepEqual(awaitingGrade(index,saved),[])
  assert.equal(profile(index,finish(saved)).score,88)
  assert.equal(profile(index,finished).score,63)
  const pack=readPackage({...snapshot(ctx),content:updated.content,sessions:[saved]})
  assert.deepEqual(pack.sessions[0],saved)
})

test('一批最多五道题，二次请求只含仍待判的作答，换答案后不接收迟到的结果',()=>{
  const lines=Array.from({length:12},(_,i)=>(i+1)+'. 【填空题】ITEM_'+i+' ____')
  const {content}=mergeMaterial(null,draft(lines))
  const index=indexContent(content)
  const s=createSession({title:'BATCH',ids:[...index.q.keys()]})
  s.answers=s.ids.map(()=>({value:['v'],gradedAt:null}))
  const packets=gradeBatches(index,s,awaitingGrade(index,s),8000)
  assert.deepEqual(packets.map(p=>p.questions.length),[5,5,2])
  const packet=packets[0]
  s.answers[2]={value:['edited'],gradedAt:null}
  const accepted=readGrades(index,s,packet,JSON.stringify({grades:packet.questions.map(q=>verdict(q.n,true,'v'))}))
  assert.deepEqual(accepted.map(it=>it.i),[0,1,3,4])
  for(const {i,verdict:v} of accepted)s.answers[i].verdict=v
  const retries=gradeBatches(index,s,awaitingGrade(index,s),600)
  assert.ok(retries.every(p=>gradingPrompt.length+JSON.stringify(p).length<=600))
  assert.equal(retries[0].questions[0].mine,'edited')
  assert.deepEqual(retries.flatMap(p=>p.questions.map(q=>q.n)),[3,6,7,8,9,10,11,12])
})
