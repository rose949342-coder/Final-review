import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseQuestions,answerFor,applyAnswerKey} from '../src/lib/questions.js'
import {mergeMaterial} from '../src/lib/courses.js'
import {indexContent,createSession,finish,profile} from '../src/lib/study.js'
import {readPackage,validateContent} from '../src/lib/validate.js'
import {applyReading,makePackets} from '../src/lib/reading.js'
import {candidates} from '../src/lib/answers.js'
import seed from './shape.mjs'

const parse=(...pages)=>parseQuestions({pages})
const data={unit:'段',name:'TEST',pages:['TEST']}
const draft=questions=>({subject:'TEST',kind:'exercise',questions,data,past:true})

test('判断题挤在一行，题号、题型、章节、选择框和紧接的计算分析题各自独立',()=>{
  for(const gap of ['',' ','\t','　','\u00a0','\n','       ']) {
    const rows=parse('第一章 章节甲','三、判断题','17. 标记甲。（ ）',
      ['18. 标记乙。（ ）','19.标记丙。 （ ）','20.标记丁。（ ）','四、计算分析题'].join(gap),
      '1. 材料甲。','（1）项目一','（2）项目二','参考答案：参考甲')
    assert.deepEqual(rows.map(r=>r.number),[17,18,19,20,1],JSON.stringify(gap))
    assert.deepEqual(rows.slice(0,4).map(r=>r.stem),['标记甲。（ ）','标记乙。（ ）','标记丙。 （ ）','标记丁。（ ）'])
    assert.ok(rows.every(r=>r.chapter==='第一章 章节甲'))
    assert.ok(rows.slice(0,4).every(r=>r.type==='判断题'&&!r.rawAnswer))
    assert.deepEqual(candidates(rows,'all').map(r=>r.n),[1,2,3,4])
    assert.equal(rows[4].type,'计算分析题')
    assert.ok(rows[4].selfOnly)
    assert.equal(rows[4].stem,'材料甲。\n（1）项目一\n（2）项目二')
    assert.equal(rows[4].rawAnswer,'参考甲')
    const {content,material}=mergeMaterial(null,draft(rows))
    const index=indexContent(content)
    assert.deepEqual(material.questionIds.map(id=>index.q.get(id).type),['boolean','boolean','boolean','boolean','written'])
    assert.deepEqual(content.papers[0].questionIds,material.questionIds)
  }
})

test('全角题号、同一行的标题和下一题、分值、题号重排，保留原始数学符号',()=>{
  const rows=parse('三、判断题（每题 １ 分） １８．甲值为 ２．５。（ ）１９、乙。（）２０．丙。（ ）四、计算分析题（本题共 12 分） １．材料 A＋B。',
    '（1）问甲  （2）问乙','２．材料乙。')
  assert.deepEqual(rows.map(q=>q.number),[18,19,20,1,2])
  assert.equal(rows[0].stem,'甲值为 ２．５。（ ）')
  assert.equal(rows[2].stem,'丙。（ ）')
  assert.equal(rows[3].stem,'材料 A＋B。\n（1）问甲  （2）问乙')
  assert.ok(rows.slice(3).every(q=>q.selfOnly&&q.type==='计算分析题'))
  assert.equal(applyAnswerKey(rows,'１８．对 １９．错 ２０．对'),3)
  assert.deepEqual(rows.map(q=>q.rawAnswer),['对','错','对','',''])
})

test('紧排选择题保留选项和答案。小数、时间、步骤和引用不单独建题',()=>{
  const rows=parse('一、单选题','1. 甲为 2.5，时间 2:30。 A. 1.5 B. 2.6 2. 乙？A.丙B.丁',
    '二、填空题','3. x=____，值为 4.6。 4. y=____。','参考答案：1.B 2.A 3. 4.6 4. 0.2')
  assert.deepEqual(rows.map(q=>q.number),[1,2,3,4])
  assert.deepEqual(rows[0].options,['1.5','2.6'])
  assert.deepEqual(rows[1].options,['丙','丁'])
  assert.deepEqual(rows.map(q=>answerFor(q).answer),[[1],[0],['4.6'],['0.2']])
  const steps=parse('1. 【计算分析题】逐一说明：1. 步骤甲 2. 步骤乙；参见第 2 题。','（1）A＝2.5','（2）B＝3.5','2. 【简答题】说明理由。')
  assert.equal(steps.length,2)
  assert.match(steps[0].stem,/（2）B＝3.5$/)
  assert.ok(steps.every(q=>q.selfOnly))
})

test('在同一学科中追加第 51 章，模型跨批标注、合并、原卷、计分和备份恢复不截掉末章',()=>{
  function batch(from,count) {
    const reading={questions:parse(...Array.from({length:count},(_,i)=>(i+1)+'. 【判断题】ID_'+(from+i)))}
    for(const p of makePackets(data,'exercise',reading,8000)){
      const labels=p.questions.map(({n})=>({n,topic:'TAG',chapter:'C'+(from+n-1)}))
      assert.equal(applyReading(reading,p,{subject:'TEST',labels},'reader'),labels.length)
    }
    return draft(reading.questions)
  }
  const first=mergeMaterial(null,batch(1,50))
  const next=mergeMaterial(first.content,batch(51,103))
  assert.equal(first.content.chapters.length,50)
  assert.equal(next.content.chapters.length,153)
  const index=indexContent(next.content)
  const last=next.material.questionIds.at(-1)
  assert.deepEqual(index.chapters.at(-1).ids,[last])
  const exam=finish(createSession({kind:'exam',title:'TEST',paperId:next.material.id,ids:next.material.questionIds}))
  assert.equal(profile(index,exam).chapters.at(-1).count,1)
  const saved=readPackage({kind:'review.snapshot',version:1,content:next.content,sessions:[exam],
    materials:[first.material,next.material],plan:null,cache:[]})
  assert.equal(saved.content.chapters.length,153)
  assert.deepEqual(saved.content.papers[1].questionIds,next.material.questionIds)
  assert.equal(saved.sessions[0].ids.at(-1),last)
})

test('教研包也没有章节数上限，仍校验章节结构和知识点引用',()=>{
  const extra=Array.from({length:60},(_,i)=>({id:'C'+i,name:'C'+i,topics:[{id:'T'+i,name:'T'+i,keywords:['T'+i]}]}))
  const pack={...seed,chapters:[...seed.chapters,...extra],questions:[...seed.questions,
    ...extra.map((c,i)=>({...seed.questions[0],id:'Q'+i,topicId:c.topics[0].id}))]}
  assert.equal(validateContent(pack).chapters.length,65)
  assert.throws(()=>validateContent({...pack,chapters:null}),/章节/)
  assert.throws(()=>validateContent({...pack,chapters:[]}),/章节/)
  assert.throws(()=>validateContent({...pack,chapters:[...pack.chapters,extra[0]]}),/重复/)
  assert.throws(()=>validateContent({...pack,chapters:pack.chapters.slice(0,-1)}),/不存在的知识点/)
})
test('从中间开始的题号、跳号和同行答案表按原号对应，不借用其他题的答案',()=>{
  const rows=parse('三、判断题','１８．甲。 （ ） ２０．丙。 （ ）21. 丁。 （ ）参考答案：１８．正确 ２０．错误 21. 对')
  assert.deepEqual(rows.map(q=>q.number),[18,20,21])
  assert.deepEqual(rows.map(q=>q.rawAnswer),['正确','错误','对'])
  assert.deepEqual(rows.map(q=>answerFor(q).answer),[[0],[1],[0]])
  assert.deepEqual(parse('判断题','18. 甲。 （ ） 19. 乙。 （ ）','参考答案：18.对 19.错').map(q=>q.rawAnswer),['对','错'])
  const decimal=parse('填空题','１．甲 ____。 ２．乙 ____。','参考答案：１． ２．５ ２． 1.75')
  assert.deepEqual(decimal.map(q=>q.rawAnswer),['２．５','1.75'])
  const prose=parse('1. 【简答题】甲','参考答案：1. 甲一 2. 甲二','2. 【简答题】乙','参考答案：1. 乙一 2. 乙二')
  assert.deepEqual(prose.map(q=>q.rawAnswer),['1. 甲一 2. 甲二','1. 乙一 2. 乙二'])
})

test('无空格的两组选项、主观题要求中的编号和独立题号不混用',()=>{
  const rows=parse('第１章 章节甲','一、选择题','1.标记甲？A.甲B.乙2.标记乙？A.丙B.丁',
    '二、计算与分析题','第1题. 材料一。要求：','1. 计算标记 2.5。','2. 说明标记。','第2题. 材料二。','（1）项目。')
  assert.deepEqual(rows.map(q=>q.number),[1,2,1,2])
  assert.deepEqual(rows[0].options,['甲','乙'])
  assert.deepEqual(rows[1].options,['丙','丁'])
  assert.equal(rows[2].stem,'材料一。要求：\n1. 计算标记 2.5。\n2. 说明标记。')
  assert.ok(rows.slice(2).every(q=>q.selfOnly))
  assert.ok(rows.every(q=>q.chapter==='第１章 章节甲'))
})

test('分节答案表不会吞掉后续大题，嵌套括号说明不进入题干，也不会跨节复用答案',()=>{
  const rows=parse('第8章 GROUP','三、判断题（标记写入（ ）内）','1. ID_A（） 2. ID_B（）',
    '参考答案：1.× 2.√','四、计算分析题','1. 【知识点：TAG】【计算分析题】ID_C','（1）P1','（2）P2',
    '参考答案：','1. V1','2. V2','2. 【计算分析题】ID_D','参考答案：','1. V3','2. V4')
  assert.deepEqual(rows.map(q=>q.number),[1,2,1,2])
  assert.deepEqual(rows.map(q=>q.rawAnswer),['×','√','1. V1\n2. V2','1. V3\n2. V4'])
  assert.equal(rows[2].stem,'ID_C\n（1）P1\n（2）P2')
  assert.ok(rows.every(q=>q.chapter==='第8章 GROUP'))
  assert.deepEqual(rows.map(q=>q.type),['判断题','判断题','计算分析题','计算分析题'])
})

test('题首元数据不使主观题小问独立成题，题后时间和数字列表保留原样',()=>{
  const rows=parse('1. 【知识点：TAG】【计算分析题】ID_A','（1）P1','（2）P2',
    '2. 【填空题】ID_B ____','答案：2:30','3. 【填空题】ID_C ____','答案：3、4、5')
  assert.deepEqual(rows.map(q=>q.number),[1,2,3])
  assert.equal(rows[0].stem,'ID_A\n（1）P1\n（2）P2')
  assert.deepEqual(rows.map(q=>q.rawAnswer),['','2:30','3、4、5'])
})
