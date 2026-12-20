import {test} from 'node:test'
import assert from 'node:assert/strict'
import seed from './shape.mjs'
import {indexContent,createSession,finish,progress,profile,addDays,dateKey} from '../src/lib/study.js'
import {generatePlan} from '../src/lib/planner.js'
import {analyze} from '../src/lib/analyze.js'
import {validateContent,readPackage} from '../src/lib/validate.js'
import {answerFor,localReading,parseQuestions,applyAnswerKey} from '../src/lib/questions.js'
import {mergeMaterial,availablePapers,looseQuestions,selectPractice,topicSources} from '../src/lib/courses.js'

function draft(text,kind='exercise',past=false) {
  const data={pages:[text],unit:'段',name:past?'物理 2023 年真题':'物理讲义'}
  const reading=localReading(data,kind)
  for(const q of reading.questions)q.included=true
  return {...reading,subject:'物理',kind,past,data}
}
const notes=draft('知识点：动量、能量\n动量是质量与速度的乘积。','lesson')
const focus=draft('考点：动量\n注意动量和速度是矢量。','focus')
const bank=draft('1. 【知识点：能量】能量的单位是？\nA. 牛 B. 焦\n答案：B\n2. 【判断题】【知识点：动量】动量是标量。\n答案：错误\n3. 【知识点：动量】质量 2 千克，速度 1 米每秒，动量大小是 ____。\n答案：2')
const add=(content,d)=>mergeMaterial(content,d,seed.templates)
test('题干的「正确答案是什么」不是答案标志，标题向后分组，填空 x 保持文字',()=>{
  const rows=parseQuestions({pages:['知识点：速度\n1. 等式的正确答案是什么？\nA. 甲 B. 乙\n答案：B\n知识点：加速度\n2. 填空 x=____\n答案：x\n3. 选择正确项。\nA. 甲 B. 乙\n正确答案为B']})
  assert.deepEqual(rows.map(q=>q.topic),['速度','加速度','加速度'])
  assert.equal(rows[0].stem,'等式的正确答案是什么？')
  assert.deepEqual(answerFor(rows[0]).answer,[1])
  assert.deepEqual(answerFor(rows[1]),{type:'blank',answer:['x'],options:[]})
  assert.deepEqual(answerFor(rows[2]).answer,[1])
})
test('另一份答案表只填入空白、无歧义并且可以判分的原题',()=>{
  const q=parseQuestions({pages:['1. 原题一\nA. 甲 B. 乙\n答案：A\n2. 原题二\nA. 甲 B. 乙\n3. 原题三\nA. 甲 B. 乙\n4. 原题四\nA. 甲 B. 乙']})
  assert.equal(applyAnswerKey(q,'参考答案：1.B 2.B 3.C 4.A 4.B'),1)
  assert.deepEqual(q.map(v=>v.rawAnswer),['A','B','',''])
  assert.equal(applyAnswerKey([...q,q[2]],'3.A'),0)
})
test('题号后紧跟数字、紧排选项和小数填空保持原样',()=>{
  const rows=parseQuestions({pages:['1、2+2等于多少？A.2B.4C.6\n【答案】B\n2. 【填空题】求结果 ____\n答案：1.5']})
  assert.equal(rows.length,2)
  assert.deepEqual(answerFor(rows[0]),{type:'single',options:['2','4','6'],answer:[1]})
  assert.deepEqual(answerFor(rows[1]).answer,['1.5'])
})
test('原文解析保留题干、答案、解释和分组，卷末答案按题号关联',()=>{
  const input=draft('学科：高中化学\n知识点：溶解性\n1. 【多选题】选出正确项。\nA. 盐 B. 糖 C. 水\n解析：详见讲义。\n2. 【判断题】检验说法。\n3. 【填空题】填空 ____\n参考答案：1.AC 2.对 3.原文答案')
  assert.equal(input.questions.length,3)
  assert.deepEqual(input.questions.map(q=>answerFor(q).answer),[[0,2],[0],['原文答案']])
  assert.equal(input.questions[0].explanation,'详见讲义。')
  assert.equal(input.questions[2].topic,'溶解性')
})
test('表格题库、空行、错误答案和缺失选项不会被猜测补全',()=>{
  const rows=[['科目','知识点','题干','选项A','选项B','正确答案'],['物理','功','选择题','单位一','单位二','Ｂ'],[],['物理','能量','第二题','甲','乙','']]
  const reading=localReading({name:'题库.csv',pages:['a'],rows},'exercise')
  assert.equal(reading.subject,'物理')
  assert.equal(reading.questions.length,2)
  assert.deepEqual(answerFor(reading.questions[0]).answer,[1])
  assert.throws(()=>answerFor(reading.questions[1]),/缺少答案/)
  assert.throws(()=>answerFor(reading.questions[1],'C'),/不符/)
  assert.throws(()=>answerFor({...reading.questions[1],options:[]},'B'),/缺少选择题选项/)
})
test('教案允许零题，重点优先，但不会凭空增加题量或套卷',()=>{
  const one=add(null,notes),two=add(one.content,focus)
  assert.equal(two.content.questions.length,0)
  assert.equal(two.content.papers.length,0)
  assert.equal(two.content.chapters[0].topics.length,2)
  const three=add(two.content,bank)
  const index=indexContent(three.content)
  const materials=[one.material,two.material].map(m=>({...m,findings:analyze(index,m.pages)}))
  const stats=progress(index,[])
  const chosen=selectPractice(index,materials,stats,[...index.q.keys()],5)
  assert.equal(chosen.length,3)
  assert.equal(index.byTopic.get(index.q.get(chosen[0]).topicId).name,'动量')
  const refs=topicSources(index.topics[0],materials)
  assert.deepEqual(refs.map(r=>r.kind),['focus','lesson'])
  assert.ok(refs[0].text.includes('矢量'))
  assert.throws(()=>add(three.content,bank),/已经在/)
  assert.throws(()=>add(three.content,{...bank,subject:'另一个学科'}),/所选学科/)
})

test('历年卷保持来源顺序，跳过只可选零散题，重复原题不会重复入库',()=>{
  const loose=add(null,bank)
  const paper=draft('1. 【判断题】【知识点：动量】动量是标量。\n答案：错误\n2. 【知识点：运动学】位移是矢量吗？\nA. 是 B. 否\n答案：A','exercise',true)
  const exam=add(loose.content,paper)
  const index=indexContent(exam.content)
  assert.equal(exam.added,1)
  assert.equal(availablePapers(index)[0].year,2023)
  assert.equal(index.content.papers[0].questionIds[0],loose.content.questions[1].id)
  const others=looseQuestions(index,[],progress(index,[]))
  assert.equal(others.length,2)
  assert.ok(others.every(id=>!exam.material.questionIds.includes(id)))
  assert.throws(()=>add(exam.content,paper),/已经导入/)
  const clash=structuredClone(paper)
  clash.questions[0].rawAnswer='正确'
  assert.throws(()=>add(exam.content,clash),/答案冲突/)
})
test('小卷按百分制计分，新增考点不改变旧计划，备份可完整恢复',()=>{
  const first=add(null,bank)
  const index=indexContent(first.content)
  const attempt=createSession({ids:[...index.q.keys()],kind:'exam',title:'诊断'})
  attempt.answers[0]={value:[1]}
  const session=finish(attempt)
  assert.equal(profile(index,session).score,33)
  const plan=generatePlan(index,session,{examDate:addDays(dateKey(),12),hours:4,level:'有一定基础',target:82,templateId:seed.templates[1].id})
  plan.weeks[0].tasks[0].done=true
  const second=add(first.content,draft('1. 【知识点：电学】电阻的单位是什么？\nA. V B. Ω\n答案：B'))
  const snapshot={kind:'review.snapshot',version:1,content:second.content,sessions:[session],plan,materials:[first.material,second.material],cache:[]}
  const restored=readPackage(JSON.parse(JSON.stringify(snapshot)))
  assert.deepEqual(restored.plan,plan)
  assert.deepEqual(restored.materials,snapshot.materials)
  assert.throws(()=>validateContent({...second.content,workspace:false}),/解析/)
  assert.throws(()=>validateContent({...seed,papers:[]}),/诊断卷/)
  const broken=structuredClone(snapshot)
  broken.materials[0].questionIds[0]='unknown'
  assert.throws(()=>readPackage(broken),/原题已失效/)
})
test('只有教案时不能组卷，超过 20 道原题时均衡抽取不同考点',()=>{
  const empty=indexContent(add(null,notes).content)
  assert.deepEqual(looseQuestions(empty,[],progress(empty,[])),[])
  const data=draft(Array.from({length:36},(_,i)=>(i+1)+'. 【知识点：'+(i<30?'能量':'动量')+'】题目 '+i+'\nA. 一 B. 二\n答案：B').join('\n'))
  const index=indexContent(add(null,data).content)
  const ids=looseQuestions(index,[],progress(index,[]))
  assert.equal(ids.length,20)
  assert.equal(new Set(ids).size,20)
  assert.equal(new Set(ids.map(id=>index.q.get(id).topicId)).size,2)
})
