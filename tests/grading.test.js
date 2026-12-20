import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localReading,answerFor,applyAnswerKey} from '../src/lib/questions.js'
import {mergeMaterial,looseQuestions} from '../src/lib/courses.js'
import {needsModel} from '../src/lib/items.js'
import {indexContent,filterQuestions,createSession,progress,profile,finish,result,isCorrect,referenceText,updateProgress,reconcileDraft} from '../src/lib/study.js'
import {awaitingGrade,gradeBatches,readGrades,parseVerdict,gradingPrompt,promptFor} from '../src/lib/grading.js'
import {generatePlan} from '../src/lib/planner.js'
import {reportInput} from '../src/lib/insight-data.js'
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
  s.answers=[[0],[1],['fill'],['text\nline'],['PARAPHRASE_D'],[0,2],[1],null].map(value=>value?{value,gradedAt:null}:null)
  return {content,material,index,ids,s}
}
const verdict=(n,correct,answer)=>({n,correct,answer,reason:'reason '+n})
const written=(n,earned,max,answer)=>({n,answer,reason:'reason '+n,points:[{point:'item '+n,earned,max,reason:'why '+n}]})
const rows=[verdict(6,true,'AC'),verdict(2,false,'A'),verdict(7,true,'错误'),written(4,0,5,'REF_C'),written(5,8,8),verdict(3,true,'FILL')]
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
    assert.deepEqual(qs.map(needsModel),[false,true,true,true,true,true,true,false])
    assert.ok(!isCorrect(qs[4],[' REF_D ']))
    assert.ok(!isCorrect(qs[4],['REF_X']))
    assert.ok(isCorrect(qs[7],['X']))
    assert.deepEqual(filterQuestions(index,{source:'model'}),[1,2,3,4,5,6].map(n=>ids[n]))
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
test('已作答的主观题随附参考答案，客观题有答案时不发给模型，按答题卡编号绑定，超限不截断，未知、漏评、重复、冲突或空结果均不判错',()=>{
  const {index,s}=load()
  s.answers[3]=null
  const pending=awaitingGrade(index,s)
  assert.deepEqual(pending,[1,2,4,5,6])
  assert.throws(()=>gradeBatches(index,s,pending,gradingPrompt.length+15),/上限/)
  const [batch]=gradeBatches(index,s,[0,1,2,3,4,5,6],8000)
  assert.deepEqual(batch.questions.map(q=>q.n),[2,3,5,6,7])
  assert.deepEqual(batch.questions.map(q=>q.mine),['B','fill','PARAPHRASE_D','A、C','错误'])
  assert.equal(batch.questions[2].reference,'REF_D')
  assert.equal(batch.questions[2].written,true)
  assert.doesNotMatch(JSON.stringify(batch),/LOCAL|ITEM_C|TEST_KEY|filename|sessionId/)
  const bad=[verdict(2,true,'A'),verdict(6,true,'AD'),verdict(7,true,'错误'),verdict(7,false,'正确'),verdict(3,null,''),verdict(1,true,'正确')]
  for(const raw of ['{}','test',JSON.stringify({grades:bad}),JSON.stringify({grades:[{...rows[1],reason:''}]})])
    assert.deepEqual(readGrades(index,s,batch,raw),[])
  assert.equal(readGrades(index,s,batch,JSON.stringify({grades:rows})).length,5)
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

test('大题支持单独的答与批量参考答案，交给模型按得分点评阅，不把题干里的作答提示当答案',()=>{
  const paper=draft(['1. 【简答题】ITEM\n答：REF','2. 【计算题】请作答：ITEM2','3. 【论述题】ITEM3\n参考要点：TEXT'])
  assert.deepEqual(paper.questions.map(q=>q.rawAnswer),['REF','','TEXT'])
  assert.equal(applyAnswerKey(paper.questions,'1.不要替换 2.REF2 3.不要替换'),1)
  const {content}=mergeMaterial(null,paper)
  const index=indexContent(content)
  const qs=[...index.q.values()]
  assert.equal(qs.length,3)
  assert.deepEqual(qs.map(q=>q.answer),[['REF'],['REF2'],['TEXT']])
  assert.ok(!isCorrect(qs[1],[' ＲＥＦ２ ']))
  assert.ok(!isCorrect(qs[2],['OTHER']))
  assert.equal(qs.filter(needsModel).length,3)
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
  assert.deepEqual(awaitingGrade(index,saved),[3])
  const [packet]=gradeBatches(index,saved,[3],8000)
  assert.equal(packet.questions[0].reference,'text\nline')
  const regraded=readGrades(index,saved,packet,JSON.stringify({grades:[written(4,4,4)]}))
  saved.answers[3].verdict=regraded[0].verdict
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

test('参考答案与不同措辞的作答一起发送，满分和部分分由各得分点决定，错题、章节和备份一致',()=>{
  const ctx=load(true)
  const {s,index,ids}=ctx
  mark(ctx)
  const q=index.q.get(ids[4])
  const a=s.answers[4]
  assert.equal(a.verdict.fromReference,true)
  assert.equal(a.verdict.correct,true)
  assert.equal(referenceText(q,a),'REF_D')
  delete a.verdict
  const [packet]=gradeBatches(index,s,awaitingGrade(index,s),8000)
  assert.deepEqual(packet.questions.map(({n,reference,mine})=>[n,reference,mine]),[[5,'REF_D','PARAPHRASE_D']])
  const row={n:5,reason:'comment',answer:'DO_NOT_REPLACE',points:[
    {point:'A',earned:2,max:2,reason:'covered'},{point:'B',earned:.5,max:2,reason:'partial'},
    {point:'C',earned:0,max:1,reason:'missed'}]}
  const [value]=readGrades(index,s,packet,JSON.stringify({grades:[row]}))
  a.verdict=value.verdict
  assert.equal(referenceText(q,a),'REF_D')
  assert.equal(a.verdict.correct,false)
  assert.deepEqual([a.verdict.earned,a.verdict.max],[2.5,5])
  const copy=structuredClone(ctx)
  copy.s=finish(s)
  const p=profile(index,copy.s)
  assert.deepEqual([p.partial,p.score,p.earnedRate,p.correct,p.wrong,p.graded],[1,56,64,4,3,7])
  assert.equal(p.chapters[0].percent,56)
  assert.equal(p.topics[0].percent,56)
  assert.equal(p.rows[4].earned,0.5)
  assert.deepEqual(progress(index,[copy.s]).mistakes.get(ids[4]).wrong.verdict,a.verdict)
  const backup=snapshot(copy)
  assert.deepEqual(readPackage(backup).sessions[0],copy.s)
  backup.sessions[0].answers[4].verdict.earned=5
  assert.throws(()=>readPackage(backup),/得分点/)
})

test('不采纳缺项、重复、超分、空依据、错误类型或前后冲突的主观题评分',()=>{
  const {index,s,ids}=load()
  const q=index.q.get(ids[4]),a=s.answers[4]
  const row=written(5,1,2)
  const item=row.points[0]
  const parse=response=>parseVerdict(q,a.value,response)
  for(const points of [null,[],[item,item],[{...item,reason:''}],[{...item,point:''}],[{...item,max:0}],
    [{...item,earned:-1}],[{...item,earned:3}],[{...item,earned:'1'}],[{...item,max:Infinity}],[{...item,earned:.002}]])
    assert.equal(parse({...row,points}),null)
  assert.equal(parse({...row,correct:true}),null)
  assert.equal(parse(verdict(5,true,'REF_D')),null)
  assert.equal(parseVerdict(index.q.get(ids[3]),['text'],written(4,1,2)),null)
  assert.equal(parseVerdict(index.q.get(ids[1]),[1],{...row,answer:'B',correct:true}),null)
  const [batch]=gradeBatches(index,s,[4],8000)
  q.answer=['CHANGED']
  assert.deepEqual(readGrades(index,s,batch,JSON.stringify({grades:[row]})),[])
})

test('旧版已交卷主观题沿用原成绩，新作答即使与原文完全相同也需要请求模型',()=>{
  const ctx=load()
  const {s,index}=ctx
  s.answers[4].value=['REF_D']
  assert.deepEqual(awaitingGrade(index,s,4),[4])
  mark(ctx)
  delete s.answers[4].verdict
  s.answers[3].verdict={correct:false,answer:'REF_C',reason:'old'}
  ctx.s=finish(s)
  const old=readPackage(snapshot(ctx)).sessions[0]
  assert.equal(profile(index,old).score,63)
  assert.equal(old.answers[3].verdict.reason,'old')
  assert.deepEqual(awaitingGrade(index,old),[])
})

test('主观题的参考、作答和评分要求均计入发送上限，不截断参考或泄漏未作答题',()=>{
  const {s,index,ids}=load()
  const row=index.q.get(ids[4])
  row.answer=['A"\\B\n'.repeat(55)]
  const [item]=gradeBatches(index,s,[4],6000)
  const chars=promptFor(item).length+JSON.stringify(item).length
  assert.throws(()=>gradeBatches(index,s,[4],chars-1),/第 5 题超过/)
  const parts=gradeBatches(index,s,[2,4,5],chars)
  assert.deepEqual(parts.map(p=>p.questions.map(q=>q.n)),[[3],[5],[6]])
  assert.equal(parts[1].questions[0].reference,row.answer[0])
  assert.ok(parts.every(p=>promptFor(p).length+JSON.stringify(p).length<=chars))
  s.answers[4]=null
  assert.equal(gradeBatches(index,s,[4],6000).length,0)
})

test('按得分率安排复习，相同题数下先复习失分较多的知识点；报告解读不包含参考答案和作答',()=>{
  const raw=draft(['1. 【计算题】【知识点：T1】K1\n答案：reference-a','2. 【简答题】【知识点：T2】K2\n答案：reference-b'],true)
  const {content,material}=mergeMaterial(null,raw)
  const index=indexContent(content)
  const s=createSession({kind:'exam',title:'TEST',ids:material.questionIds,paperId:material.id})
  s.answers=s.ids.map((id,i)=>{
    const value=['my-work']
    return {value,gradedAt:null,verdict:parseVerdict(index.q.get(id),value,written(i+1,i?1:4,5))}
  })
  const completed=finish(s)
  const profileData=profile(index,completed)
  assert.deepEqual(profileData.topics.map(t=>t.percent),[80,20])
  const info=reportInput(index,profileData)
  assert.equal(info.score,50)
  assert.equal(info.partial,2)
  assert.doesNotMatch(JSON.stringify(info),/reference-|my-work|reason|why /)
  const options={templateId:content.templates.find(t=>t.focus>0).id,target:85,level:'有一定基础',hours:1,examDate:'2027-04-09'}
  const plan=generatePlan(index,completed,options,'2027-04-02')
  assert.equal(plan.weeks[0].tasks[0].topicId,index.topics[1].id)
  const backup={...snapshot({content,material,s:completed}),plan}
  assert.deepEqual(readPackage(backup).plan.weeks,plan.weeks)
})
