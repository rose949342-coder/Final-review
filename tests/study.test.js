import test from 'node:test'
import assert from 'node:assert/strict'
import seed from './shape.mjs'
import {emptyCourse} from '../src/lib/courses.js'
import {reportInput,validReportNumbers} from '../src/lib/insight-data.js'
import {readPackage,validateContent} from '../src/lib/validate.js'
import {progress,profile,indexContent,createSession,finish,filterQuestions,addDays,isCorrect,weekStart,studyWeek,updateProgress,dateKey,retryIds} from '../src/lib/study.js'
import {generatePlan,totalMinutes,recommendTemplate,completion} from '../src/lib/planner.js'
import {analyze} from '../src/lib/analyze.js'

const content=validateContent(seed)
const index=indexContent(content)
const [paper]=content.papers
const now=Date.now()
const exam=()=>createSession({kind:'exam',ids:paper.questionIds,paperId:paper.id,title:paper.name},now)
test('空白启动不填充任何学科、资料或题目，旧版内置内容无法再导入',()=>{
  const empty=validateContent(emptyCourse('选择学科'))
  assert.deepEqual([empty.questions,empty.papers,empty.chapters,empty.samples],[[],[],[],[]])
  for(const id of ['sample-calculus-1','tour-calculus-1']) {
    assert.throws(()=>readPackage({...seed,id,example:true}),/已移除/)
    assert.equal(readPackage({...seed,id,example:false}).content.id,id)
  }
})
const answer=s=>finish({...s,answers:s.ids.map(id=>({value:index.q.get(id).answer.slice(0,1+(index.q.get(id).type==='multiple'))}))},now+1)
const start='2026-12-26'
const opts={target:85,hours:5,level:'有一定基础',templateId:'balanced',examDate:addDays(start,29)}
test('显式导入的多卷不能混淆题号或考点',()=>{
  assert.equal(content.papers.length,2)
  assert.equal(content.samples.length,3)
  const ids=content.papers.flatMap(p=>p.questionIds)
  assert.equal(new Set(ids).size,40)
  for(const p of content.papers) assert.equal(new Set(p.questionIds.map(id=>index.q.get(id).topicId)).size,15)
})
test('多选不计顺序，少选、重复选判错，填空兼容全角和等价写法',()=>{
  const q={type:'multiple',answer:[0,2]}
  assert.ok(isCorrect(q,[2,0]))
  for (const value of [[0],[1,2],[0,2,2],null]) assert.ok(!isCorrect(q,value))
  const blank={type:'blank',answer:['-12','负十二']}
  assert.ok(isCorrect(blank,['  −１２ ']))
  assert.ok(isCorrect(blank,['负十二']))
  assert.ok(!isCorrect(blank,['-1 2']))
})
test('交卷之前不计成绩，未答不进错题本，满分为 100',()=>{
  const s=exam()
  s.answers[0]={value:[9],gradedAt:null}
  assert.equal(progress(index,[s]).events.length,0)
  const partial=finish(s,now+1)
  assert.equal(profile(index,partial).score,0)
  assert.equal(progress(index,[partial]).wrong.length,1)
  const all=answer(s)
  assert.equal(profile(index,all).score,100)
  assert.equal(profile(index,all).weak.length,0)
  assert.ok(profile(index,all).chapters.every(ch=>ch.percent===100))
})
test('两次连续改对移入已掌握，再次出错保留累计错次',()=>{
  const q=content.questions[0]
  const sessions=[false,true,true,false].map((ok,i)=>{
    const s=createSession({ids:[q.id],title:'单题练习'},now+i*1000)
    s.answers[0]={value:ok?q.answer:[(q.answer[0]+1)%4]}
    return finish(s,now+i*1000+1)
  })
  assert.equal(progress(index,sessions.slice(0,2)).wrong[0].streak,1)
  assert.equal(progress(index,sessions.slice(0,3)).archived.length,1)
  const stats=progress(index,[...sessions].reverse())
  assert.equal(stats.wrong[0].missed,2)
  assert.equal(stats.seen.size,1)
  assert.equal(filterQuestions(index,{unseen:true},stats).length,content.questions.length-1)
})
test('三套模板、年度边界和不足一周的时长',()=>{
  const report=answer(exam())
  assert.equal(weekStart('2027-01-03'),'2026-12-28')
  for(const hours of [.5,1,3.5,6,42]){
    for(const days of [1,2,6,7,8,27,28,29,365,366]){
      const examDate=addDays(start,days)
      const plan=generatePlan(index,report,{...opts,examDate,hours},start)
      assert.equal(plan.weeks.at(-1).end,addDays(examDate,-1))
      assert.equal(plan.weeks.length,Math.ceil(days/7))
      for(const [i,w] of plan.weeks.entries()){
        assert.equal(totalMinutes(w.tasks),Math.floor(Math.min(7,days-i*7)*hours*60/7))
        assert.ok(w.tasks.every(t=>t.day>=w.start&&t.day<=w.end&&t.minutes>0))
      }
    }
  }
  assert.equal(recommendTemplate(content.templates,opts,25,start).id,'foundation')
  assert.equal(recommendTemplate(content.templates,{...opts,examDate:addDays(start,3)},90,start).id,'sprint')
  assert.equal(recommendTemplate(content.templates,opts,70,start).id,'balanced')
  assert.throws(()=>generatePlan(index,report,{...opts,examDate:start},start))
})
test('重点确定可重现，来源不折叠空白页，未知资料不编造考点',()=>{
  const pages=['','TAG_03\nTAG_02','TAG_08\nTAG_08 TAG_08 TAG_08']
  const data=analyze(index,pages)
  assert.deepEqual(data,analyze(index,pages))
  assert.equal(data[0].topicId,'t8')
  assert.equal(data[0].refs[0].n,2)
  assert.equal(data[0].titles,1)
  assert.deepEqual(analyze(index,['工作备忘录']),[])
  assert.deepEqual(analyze(index,['TAG_10']).map(x=>x.topicId),['t10'])
  assert.deepEqual(analyze(index,['TAG_06']).map(x=>x.topicId),['t6'])
})
test('内容校验和学习备份往返，忽略模型配置，保留打卡',()=>{
  const s=answer(exam()),plan=generatePlan(index,s,opts,start)
  plan.weeks[0].tasks[1].done=true
  const snapshot={kind:'review.snapshot',version:1,content,sessions:[s],plan,materials:[],cache:[],apiKey:'discard'}
  const parsed=readPackage(JSON.parse(JSON.stringify(snapshot)))
  assert.equal(completion(parsed.plan.weeks[0].tasks).done,1)
  assert.equal(parsed.apiKey,undefined)
  assert.deepEqual(parsed.sessions,[s])
  assert.deepEqual(parsed.plan,plan)
  const broken=structuredClone(seed)
  broken.questions[0].answer=[8]
  assert.throws(()=>validateContent(broken),/答案下标/)
  const orphan=structuredClone(seed)
  orphan.papers[0].questionIds[1]='removed'
  assert.throws(()=>validateContent(orphan),/不存在的题目/)
})

test('逐次判分与整库重算一致，已提交的历史不会因保存失败被改写',()=>{
  const batch=content.questions.filter(q=>q.type==='single').slice(0,23)
  const ids=batch.map(q=>q.id)
  let sessions=[],stats=progress(index,[])
  let stamp=new Date(2026,11,27,23,58).getTime()
  function commit(s) {
    const old=sessions.find(a=>a.id===s.id)
    const previous=structuredClone(stats)
    sessions=[s,...sessions.filter(a=>a!==old)]
    const delta=updateProgress(index,stats,old,s,sessions)
    assert.deepEqual(stats,previous)
    stats=delta.stats
    assert.deepEqual(stats,progress(index,sessions))
    if(!delta.rebuild) {
      const merged=new Map(previous.mistakes)
      for(const item of delta.changes)merged.set(item.id,item)
      assert.deepEqual(merged,stats.mistakes)
    }
    return delta
  }
  for(let round=0;round<5;round++) {
    const s=createSession({ids,title:'单元测试'},stamp)
    assert.equal(commit(structuredClone(s)).stats,stats)
    for(let i=0;i<ids.length;i++) {
      const q=batch[i]
      stamp+=13000
      const value=(round+i)%4?q.answer:[(q.answer[0]+1)%q.options.length]
      s.answers[i]={value,gradedAt:i%5?stamp:null}
      if(i%5) assert.ok(!commit(structuredClone(s)).rebuild)
    }
    const last=finish(s,++stamp)
    assert.ok(!commit(last).rebuild)
    const same=commit(structuredClone(last))
    assert.deepEqual(same.changes,[])
  }
  // Late results and regrading require replay in timestamp order.
  const changed=structuredClone(sessions[0])
  changed.answers[2]=null
  assert.ok(commit(changed).rebuild)
  const early=createSession({ids:ids.slice(0,1),title:'较早的练习'},stamp-10000000)
  early.answers[0]={value:[2],gradedAt:stamp-10000000}
  assert.ok(commit(early).rebuild)
  const tie=createSession({ids:ids.slice(0,1),title:'同毫秒交卷'},stamp)
  tie.answers[0]={value:[0],gradedAt:stamp}
  assert.ok(commit(tie).rebuild)
  const one=studyWeek(stats,'2026-12-21'),two=studyWeek(stats,'2026-12-28')
  for(const summary of [one,two]){
    const events=stats.events.filter(e=>summary.dates.includes(dateKey(e.at)))
    assert.equal(summary.answered,events.length)
    assert.equal(summary.correct,events.filter(e=>e.correct).length)
    assert.equal(summary.active,new Set(events.map(e=>dateKey(e.at))).size)
  }
  assert.equal(one.answered+two.answered,stats.events.length)
  assert.equal(studyWeek(stats,'2027-01-04').answered,0)
})

test('章节、知识点按各自题量统计，未覆盖与未作答保持不同含义',()=>{
  const s=exam()
  for(const [i,id] of s.ids.entries()) {
    if(i%3)s.answers[i]={value:index.q.get(id).answer,gradedAt:now}
  }
  const report=profile(index,finish(s))
  for(const dimension of ['topics','chapters']) {
    for(const item of report[dimension]) {
      const rows=report.rows.filter(r=>r.topic[dimension==='topics'?'id':'chapterId']===item.id)
      const correct=rows.filter(r=>r.correct).length
      assert.equal(item.count,rows.length)
      assert.equal(item.correct,correct)
      assert.equal(item.percent,rows.length?Math.round(100*correct/rows.length):null)
    }
  }
  const subset=profile(index,finish(createSession({ids:[s.ids[0]],title:'小练习'})))
  assert.equal(subset.chapters.filter(c=>c.percent===null).length,index.chapters.length-1)
  assert.equal(subset.weak.length,0)
  assert.equal(subset.topics.find(t=>t.count).skipped,1)
  const untouched=profile(index,finish(exam()))
  assert.equal(untouched.correct,0)
  assert.equal(untouched.wrong,0)
  assert.equal(untouched.weak.length,0)
  const data=reportInput(index,untouched)
  assert.equal(data.skipped,data.totalQuestions)
  assert.equal(data.maxScore,100)
  assert.equal(validReportNumbers(['本次总分0/20'],data),false)
  assert.equal(validReportNumbers(['本次成绩为0/100，答对0/20题'],data),true)
  assert.equal(data.answered,0)
  assert.ok(data.topics.every(t=>t.skipped===t.count&&t.wrong===0))
  assert.ok(!JSON.stringify(data).includes('ID_q'))
})
test('排期区分待验证和答错，恢复旧备份保留原任务与打卡',()=>{
  const s=exam()
  const question=index.q.get(s.ids[9])
  s.answers[9]={value:[(question.answer[0]+1)%4],gradedAt:now}
  const measured=finish(s,now+1)
  const next=generatePlan(index,measured,opts,start)
  const old=generatePlan(index,measured,opts,start,null,1)
  assert.equal(next.weeks[0].tasks[0].topicId,question.topicId)
  assert.notEqual(old.weeks[0].tasks[0].topicId,question.topicId)
  assert.equal(old.scheduleVersion,undefined)
  for(const plan of [next,old]){
    plan.weeks[0].tasks[0].done=true
    const snapshot={kind:'review.snapshot',version:1,content,sessions:[measured],plan,materials:[],cache:[]}
    assert.deepEqual(readPackage(JSON.parse(JSON.stringify(snapshot))).plan,plan)
  }
})

test('手动移出不改变成绩，备份还原后仍移出，再答错重新收录',()=>{
  const q=content.questions[0]
  const wrong=i=>{
    const session=createSession({ids:[q.id],title:'重练'},now+i)
    session.answers[0]={value:[(q.answer[0]+1)%4]}
    return finish(session,now+i)
  }
  const sessions=[wrong(1),wrong(2)]
  sessions[1].answers[0].dismissed=true
  const backup=readPackage({kind:'review.snapshot',version:1,content,sessions,materials:[],cache:[]})
  const before=progress(index,backup.sessions)
  assert.equal(before.allMistakes.length,0)
  assert.equal(before.events.length,2)
  assert.equal(before.correct,0)
  const next=wrong(3)
  const all=[...backup.sessions,next]
  const {stats}=updateProgress(index,before,null,next,all)
  assert.equal(stats.wrong[0].missed,1)
  assert.deepEqual(stats,progress(index,all))
})
test('重练不超过 20 题，不重复，不重排原题列表',()=>{
  const ids=content.questions.map(q=>q.id)
  const original=ids.slice()
  assert.deepEqual(retryIds(ids.slice(0,8)),ids.slice(0,8))
  const batch=retryIds(ids)
  assert.equal(batch.length,20)
  assert.equal(new Set(batch).size,20)
  assert.ok(batch.every(id=>ids.includes(id)))
  assert.deepEqual(ids,original)
})
