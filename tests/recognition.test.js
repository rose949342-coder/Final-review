import test from 'node:test'
import assert from 'node:assert/strict'
import {answerFor,applyAnswerKey,correctQuestion,forStudy,localReading,parseQuestions} from '../src/lib/questions.js'
import {indexContent} from '../src/lib/study.js'
import {mergeMaterial} from '../src/lib/courses.js'
import {candidates} from '../src/lib/answers.js'
import {makePackets,applyReading} from '../src/lib/reading.js'

// 测试仅用排版符号和占位编号，不使用学科资料。
const read=(...pages)=>localReading({unit:'段',name:'TEST',pages},'exercise')
const draft=questions=>({subject:'TEST',kind:'exercise',past:true,questions,data:{unit:'段',name:'TEST',pages:['TEST']}})
test('题号前缀、重复卷头、姓名学号和页脚不作为题目，不改变实际题号',()=>{
  const data=['1. 《TEST》期末考试试卷（A卷）','姓名：____ 班级：____ 学号：____','考试时间：120 分钟 满分：100 分',
    '三、简答题','17. 简述 ID_17。','第 1 页 共 2 页','《TEST》期末考试试卷（A卷）','18. 请回答 ID_18。']
  const reading=read(...data)
  assert.deepEqual(reading.questions.map(q=>q.number),[17,18])
  assert.equal(reading.questions[0].stem,'简述 ID_17。')
  assert.deepEqual(reading.omitted,[data[0],data[1],data[2],data[5],data[6]])
  assert.equal(read('2025 学年期末考试试卷','姓名____ 学号____').questions.length,0)
  assert.equal(read('1. 试卷标题','2. ID_2').questions.length,1)
  assert.equal(read('1. 测试题 1','A. X B. Y','答案：A','2. 测试题 2','A. X B. Y','答案：B').questions.length,2)
})
test('卷名与题目中的试卷、姓名等词分开处理，明确标为题目的原文仍可保留',()=>{
  const rows=read('一、简答题','1. 请简述如何设计一份试卷。','2. 姓名字段的含义是什么？','3. 【简答题】试卷标题').questions
  assert.deepEqual(rows.map(q=>q.number),[1,2,3])
  assert.equal(rows[2].stem,'试卷标题')
})
test('上一节多选不会带进简答题。正文里的 A、B 分项与小问一并保留为文字作答',()=>{
  const {questions}=read('一、多项选择题','1. ID_1 A. X B. Y','二、简答（每题 5 分）',
    '1. ID_2','A. LINE_A','B. LINE_B','2. 试比较 A、B、C。','（1）SUB_1','（2）SUB_2')
  assert.equal(questions.length,3)
  assert.deepEqual(questions[0].options,['X','Y'])
  assert.equal(questions[1].stem,'ID_2\nA. LINE_A\nB. LINE_B')
  assert.equal(questions[2].stem,'试比较 A、B、C。\n（1）SUB_1\n（2）SUB_2')
  assert.deepEqual(candidates(questions,'all').map(t=>t.n),[1])
  const {content,material}=mergeMaterial(null,draft(questions))
  const index=indexContent(content)
  assert.deepEqual(material.questionIds.map(id=>index.q.get(id).type),['multiple','written','written'])
})
test('缺题型标题的简答保留分项、参考答案和自由输入，明确的选择与填空仍沿用原题型',()=>{
  const reading=read('1. 简述 A、B、C 的联系。','2. 请简要说明：','A. ID_A','B. ID_B','参考答案：REF_A',
    '3. 【多选题】请说明 ID 相关选项。','A. ID_3 B. ID_4','4. 【填空题】简述 ID ____。',
    '5. 选出正确项。 A. X B. Y','6. 请回答 ID。','（1）P1','（2）P2')
  const rows=reading.questions
  assert.equal(rows.length,6)
  assert.ok([0,1,5].every(i=>rows[i].selfOnly&&!rows[i].options.length))
  assert.equal(rows[1].rawAnswer,'REF_A')
  assert.deepEqual(candidates(rows,'all').map(t=>t.n),[3,4,5])
  const packet=makePackets({pages:['TEST']},'exercise',reading,8000)[0]
  applyReading(reading,packet,{subject:'TEST',labels:[{n:1,type:'多选题',topic:'TAG',options:['X','Y']}]},'reader')
  assert.equal(rows[0].stem,'简述 A、B、C 的联系。')
  assert.equal(rows[0].type,'简答题')
  assert.ok(!rows[0].rawAnswer)
  assert.equal(applyAnswerKey(rows,'1.REF_B'),1)
  assert.throws(()=>answerFor(rows[0]),/主观题/)
})
test('未编号的明确简答可作答，表格题型别名同样识别，真实选项不受影响',()=>{
  assert.equal(read('简述 A、B、C 的差异。').questions[0].selfOnly,true)
  const rows=parseQuestions({rows:[['题号','题型','题干','A','B'],['1','简答','ID_1','V1','V2'],['2','多选题','ID_2','V3','V4']]})
  assert.equal(rows[0].selfOnly,true)
  assert.deepEqual(candidates(rows,'all').map(t=>t.n),[2])
})
test('有括号、字间空格、答题要求或省略小标题时，简答与前一节的选择题保持独立',()=>{
  for(const heading of ['【简答题】','二、简 答 题 （共10分）','三、【问答题】','二、简述题（每题5分）请按要求作答。','']) {
    const {questions:rows}=read('一、多选题','1. ID_1 A. X B. Y',heading,'2. '+(heading?'ID_2':'简述 ID_2。'),'A. ID_A','B. ID_B','（1）PART_1','（2）PART_2')
    assert.deepEqual(rows.map(r=>r.type),['多选题',heading.includes('问答')?'问答题':'简答题'],heading)
    assert.ok(rows[1].selfOnly)
    assert.deepEqual(rows[0].options,['X','Y'])
    assert.equal(rows[1].options.length,0)
    assert.ok(rows[1].stem.endsWith('（2）PART_2'))
  }
  const rows=read('一、简答题','简述 ID_A。','请说明 ID_B。').questions
  assert.deepEqual(rows.map(r=>r.stem),['简述 ID_A。','请说明 ID_B。'])
})
test('并列字母及含选择字样的简答不会被误拆，选项充足的客观题仍按原文导入',()=>{
  const rows=read('1. 请简述选择 A、B、C 的条件。','2. A、B、C？','3. 说明 ID_3 的选项是（ ） A. X B. Y','4. 为什么 ID_4？','A. X','B. Y').questions
  assert.equal(rows.length,4)
  assert.ok(rows.slice(0,2).every(q=>q.type==='简答题'&&q.selfOnly&&!q.options.length&&q.stem.includes('A、B、C')))
  assert.ok(rows.slice(2).every(q=>!q.selfOnly&&q.options.join('')==='XY'))
})
test('卷面标注允许书名号、学年和考试方式；保留要求作答的原文',()=>{
  const rows=read('1. 试卷名称：ID_1','1. （2026年）《TEST》期末考试试卷（B卷）','1. 【TEST期末试卷】',
    '1. TEST考试试题（闭卷）','1. TEST期末考试试卷（满分100分）','2. 请设计一份试卷','3. 【简答题】期末试卷')
  assert.equal(rows.omitted.length,5)
  assert.deepEqual(rows.questions.map(q=>q.number),[2,3])
})
test('手动改为简答时还原题面和分项，切换、恢复均保留用户知识点与答案，旧模型答案不再沿用',()=>{
  const [row]=read('1. 【多选题】ID_1','A. LINE_1','B. LINE_2').questions
  Object.assign(row,{topic:'TAG_1',suggestion:'AB',confirmedModel:'AB',rawAnswer:'AB',included:true})
  const {stem,options}=row
  correctQuestion(row,'written')
  assert.equal(row.stem,'ID_1\nA. LINE_1\nB. LINE_2')
  assert.equal(row.rawAnswer,'')
  assert.equal(row.suggestion,'')
  assert.equal(row.confirmedModel,'')
  assert.deepEqual(row.options,[])
  assert.ok(forStudy(row))
  row.rawAnswer='REF_1'
  correctQuestion(row,'auto')
  assert.equal(row.stem,stem)
  assert.deepEqual(row.options,options)
  assert.equal(row.type,'多选题')
  assert.equal(row.rawAnswer,'REF_1')
  assert.equal(row.topic,'TAG_1')
  correctQuestion(row,'written')
  const {content}=mergeMaterial(null,draft([row]))
  const card=content.cards[0]
  assert.equal(card.reference,'REF_1')
  assert.equal(indexContent(content).q.get(card.id).type,'written')
  assert.doesNotMatch(JSON.stringify(content),/originalBody|detected|confirmedModel/)
})
test('忽略的条目不会进入知识点标注、答案建议、批量填答和组卷，可以恢复自动识别',()=>{
  const reading=read('1. 【单选题】HEADER_ID A. X B. Y','2. 【简答题】ID_2')
  const [row]=reading.questions
  const packet=makePackets({pages:['TEST']},'exercise',reading,8000)[0]
  correctQuestion(row,'skip')
  assert.ok(!row.included&&!forStudy(row))
  assert.deepEqual(candidates(reading.questions,'all'),[])
  assert.throws(()=>answerFor(row,'A'),/非题目/)
  assert.equal(applyAnswerKey(reading.questions,'1.A'),0)
  applyReading(reading,packet,{subject:'TEST',labels:[{n:1,topic:'TAG_X'}]},'reader')
  assert.ok(!row.topic)
  assert.deepEqual(makePackets(null,'exercise',reading,8000,null,true)[0].questions.map(q=>q.n),[2])
  const {content,material}=mergeMaterial(null,draft(reading.questions))
  assert.equal(material.questionIds.length,1)
  assert.doesNotMatch(JSON.stringify(content),/HEADER_ID/)
  correctQuestion(row,'auto')
  assert.equal(row.stem,'HEADER_ID')
  assert.equal(candidates(reading.questions,'all').length,1)
  assert.equal(applyAnswerKey(reading.questions,'1.A'),1)
  assert.equal(row.included,true)
})
test('改错可双向切换，表格选项随题型还原，原文字母分项也可纠正为选项',()=>{
  const [row]=parseQuestions({rows:[['题干','题型','A','B','答案'],['ID_A','多选题','X','Y','AB']]})
  correctQuestion(row,'written')
  assert.equal(row.stem,'ID_A\nA. X\nB. Y')
  assert.deepEqual(row.options,[])
  correctQuestion(row,'auto')
  assert.equal(row.included,true)
  assert.deepEqual(answerFor(row).answer,[0,1])
  const [other]=read('1. 【简答题】ID_B A. X B. Y','参考答案：A').questions
  correctQuestion(other,'single')
  assert.equal(other.stem,'ID_B')
  assert.deepEqual(answerFor(other).answer,[0])
  correctQuestion(other,'auto')
  assert.equal(other.stem,'ID_B A. X B. Y')
  assert.ok(forStudy(other))
})
test('卷头与第一题在同一行时，只移除标题或考生栏，不吞第一题或后面的分项',()=>{
  for(const header of ['TEST期末考试试卷（B卷）','班级____ 姓名____ 学号____','试卷标题：TEST']) {
    const reading=read(header+' 1. 简述 ID_1。','（1）SUB_1','（2）SUB_2','2. ID_2')
    assert.deepEqual(reading.omitted,[header])
    assert.deepEqual(reading.questions.map(q=>q.number),[1,2])
    assert.equal(reading.questions[0].stem,'简述 ID_1。\n（1）SUB_1\n（2）SUB_2')
  }
})
test('简答后的单项选择、多选与填空标题能切换回来，字母并列不截断填空题',()=>{
  const {questions:rows}=read('一、简答题','1. 简述 ID_1。 2. 请简述 ID_2。','二、单项选择','1. ID_3 A. X B. Y',
    '三、多选（共10分）','1. ID_4 A. X B. Y','四、填空','1. A、B、C ____')
  assert.deepEqual(rows.map(r=>r.type),['简答题','简答题','单项选择题','多选题','填空题'])
  assert.equal(rows[4].stem,'A、B、C ____')
  assert.deepEqual(rows[4].options,[])
  assert.deepEqual(candidates(rows,'all').map(t=>t.n),[3,4,5])
})
test('题号和标签独占一行时保留原题号，题型分节后另起题号时不建空题',()=>{
  const rows=read('17. 【简答题】','ID_17','A. LINE_A','B. LINE_B','18. 【简答题】','','ID_18',
    '3. 【多选题】','','1. ID_1 A. X B. Y').questions
  assert.deepEqual(rows.map(r=>r.number),[17,18,1])
  assert.deepEqual(rows.map(r=>r.type),['简答题','简答题','多选题'])
  assert.equal(rows[0].stem,'ID_17\nA. LINE_A\nB. LINE_B')
  assert.deepEqual(rows[2].options,['X','Y'])
})
