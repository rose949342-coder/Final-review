import test from 'node:test'
import assert from 'node:assert/strict'
import {asParagraphs} from '../src/lib/analyze.js'
import {wordText} from '../src/lib/word97.js'
import {makePackets,readerPrompt,applyReading,withContext} from '../src/lib/reading.js'
import {answerBatches,answerPrompt,candidates,stageAnswers,adoptSuggestion,matchingAnswers} from '../src/lib/answers.js'
import {answerFor,applyAnswerKey,localReading,forStudy,canSuggest,questionKey} from '../src/lib/questions.js'
import {mergeMaterial} from '../src/lib/courses.js'
import {readPackage} from '../src/lib/validate.js'

// 最小复合文件，两个常规流。无需任何随包教材或二进制文件。
function legacy(body) {
  const b=Buffer.alloc(19*512), word=512*3,table=512*11
  const put=(i,v)=>b.writeUInt32LE(v,i),short=(i,v)=>b.writeUInt16LE(v,i)
  put(0,0xe011cfd0);put(4,0xe11ab1a1)
  short(28,65534);short(30,9);short(32,6)
  put(44,1);put(48,1);put(56,4096);put(76,0)
  const end=0xfffffffe
  put(512,0xfffffffd);put(516,end)
  for(const start of [2,10])for(let i=start;i<start+8;i++)put(512+4*i,i===start+7?end:i+1)
  b[1024+66]=5
  put(1024+76,1)
  for(const [i,name] of ['WordDocument','1Table'].entries()){
    const at=1024+(i+1)*128
    b.write(name,at,'utf16le');short(at+64,name.length*2+2);b[at+66]=2
    put(at+68,0xffffffff);put(at+72,i===0?2:0xffffffff)
    put(at+116,2+i*8);put(at+120,4096)
  }
  short(word,0xa5ec);short(word+2,0xc1);short(word+10,512)
  put(word+24,512);short(word+34,4);put(word+48,body.length);short(word+52,34)
  put(word+54+33*8+4,21)
  b[table]=2;put(table+1,16);put(table+9,body.length);put(table+15,512)
  b.write(body+'END_PRIVATE_HEADER',word+512,'utf16le')
  return b
}
test('Word 97 正文保留段落和嵌入对象提示，不收录域指令与正文外文字',()=>{
  const file=legacy('开头\r\x13IGNORE\x14正文\x15\x01末尾')
  assert.equal(wordText(file),'开头\n正文〔嵌入对象〕末尾')
  assert.throws(()=>wordText(file.subarray(0,95)),/结构不完整/)
  const cyclic=Buffer.from(file)
  cyclic.writeUInt32LE(1,516)
  assert.throws(()=>wordText(cyclic),/结构不完整/)
  file.writeUInt16LE(0x100,3*512+10)
  assert.throws(()=>wordText(file),/密码/)
})

function row(n,extra={}) {
  return {number:n,chapter:'C',topic:'',type:'单选题',stem:'ID_'+n,options:['v0','v1'],rawAnswer:'',difficulty:1,explanation:'',...extra}
}
const data={name:'test.txt',unit:'段',pages:['TEXT']}
test('多批标注沿用有效学科，异常批次可单独重试，跳过重复冲突和越界题号',()=>{
  const reading={questions:Array.from({length:103},(_,i)=>row(i+1))}
  reading.questions[0].topic='LOCAL'
  const [first,second,third]=makePackets(data,'exercise',reading,8000)
  assert.equal(first.questions.length,50)
  assert.equal(applyReading(reading,first,{subject:'TAG',groups:[{topic:'T1',ids:[1,2,3,50,51,999]},{topic:'T2',ids:[3]}]},'reader'),2)
  assert.equal(reading.questions[0].topic,'LOCAL')
  assert.equal(reading.questions[2].topic,'')
  assert.equal(reading.questions[50].topic,'')
  assert.equal(applyReading(reading,second,null,'reader'),0)
  assert.equal(applyReading(reading,third,[['101','T3'],[102,'T3'],[103,'T4']],'reader'),3)
  assert.equal(reading.subject,'TAG')
  assert.equal(reading.questions[102].topic,'T4')
  const retry=makePackets(null,'exercise',reading,8000,undefined,true)
  assert.deepEqual(retry.flatMap(p=>p.questions.map(q=>q.n)),reading.questions.flatMap((r,i)=>!r.topic?[i+1]:[]))
  assert.ok(retry.every(p=>!p.text&&p.questions.length<=25))
  const withHints=withContext(retry[0],reading,8000)
  assert.ok(withHints.known.includes('T1'))
  applyReading(reading,withHints,{labels:[{n:3,topic:'T5'}],questions:[{n:799,stem:'INJECT'}]},'reader')
  assert.equal(reading.questions[2].topic,'T5')
  assert.equal(reading.questions.length,103)
  assert.ok(!JSON.stringify(reading).includes('INJECT'))
})
test('所有识别与答案请求遵守字数上限，长题干识别截取，答案不截断',()=>{
  const reading={subject:'TAG',model:'reader',questions:Array.from({length:65},(_,i)=>row(i+1,{stem:'"abc\\\n'.repeat(i+1)+i}))}
  const src={...data,pages:['\n\\'.repeat(8000)]}
  for(const limit of [500,700,1600,8000]) {
    const packets=makePackets(src,'exercise',reading,limit)
    assert.deepEqual(packets.flatMap(p=>p.questions.map(q=>q.n)),reading.questions.map((_,i)=>i+1))
    for(const p of packets)assert.ok(readerPrompt(p).length+JSON.stringify(withContext(p,reading,limit)).length<=limit)
    const items=candidates(reading.questions,'all')
    const answers=answerBatches('TAG',items,limit)
    for(const p of answers.packets)assert.ok(answerPrompt.length+JSON.stringify(p).length<=limit)
    assert.equal(answers.skipped.length+answers.packets.flatMap(p=>p.questions).length,65)
    const [note]=makePackets(src,'lesson',{questions:[]},limit)
    assert.ok(readerPrompt(note).length+JSON.stringify(note).length<=limit)
  }
})
test('原题去重、模型答复边界、采用及二次导入升级，不向模型发送主观题或已计分题',()=>{
  const rows=[row(1),row(1),row(2),row(3),row(4,{problem:'题面不全'}),row(5,{type:'问答题',selfOnly:true,options:[],problem:'主观题'})]
  const items=candidates(rows,'all')
  assert.deepEqual(items.map(q=>q.n),[1,3,4])
  const {packets:[packet]}=answerBatches('TEST',items,8000)
  const draft={data,subject:'TEST',questions:rows,kind:'exercise',keepCards:true}
  assert.equal(stageAnswers(rows,packet,{answers:[{n:1,answer:'A'},{n:3,answer:'F'},{n:4,answer:'B'},{n:4,answer:'A'},{n:5,answer:'A'},{n:123,answer:'B'}]}),1)
  assert.deepEqual(candidates(rows,'all').map(q=>q.n),[3,4])
  const first=mergeMaterial(null,draft)
  assert.equal(first.cardsAdded,4)
  assert.equal(first.added,0)
  assert.ok(adoptSuggestion(rows[0]))
  assert.equal(rows[0].confirmedModel,'A')
  const second=mergeMaterial(first.content,draft)
  assert.equal(second.added,1)
  assert.equal(second.content.cards.length,3)
  assert.equal(second.content.questions[0].answerSource,'model')
  assert.deepEqual(candidates([row(1),row(2)],'all',second.content.questions).map(q=>q.n),[2])
  const parsed=readPackage({kind:'review.snapshot',version:1,content:second.content,sessions:[],plan:null,materials:[second.material],cache:[]})
  assert.deepEqual(parsed.content,second.content)
  assert.ok(!JSON.stringify(parsed).includes('suggestion'))
})
test('分章重复题号和全角标点不串题，缺失对象不被猜测或判分',()=>{
  const src={name:'《自选课程》练习题.doc',unit:'段',pages:[
    '第1章 分组甲','一、单项选择题','１．标记一','Ａ．甲 Ｂ．乙','第2章 分组乙','一、单项选择题','1. 标记二','A. 甲 B. 乙',
    '二、计算题','1. 〔嵌入对象〕','（1）子项甲','（2）子项乙'
  ]}
  const {questions,subject}=localReading(src,'exercise')
  assert.equal(subject,'自选课程')
  assert.equal(questions.length,3)
  assert.deepEqual(questions.map(q=>q.number),[1,1,1])
  assert.notEqual(questions[0].chapter,questions[1].chapter)
  assert.deepEqual(questions[0].options,['甲','乙'])
  assert.ok(!forStudy(questions[2])&&!canSuggest(questions[2]))
})

test('每章附答案的重复题号只在本章匹配，不漏掉后续章节',()=>{
  const doc={name:'x.txt',pages:[
    '第1章 K1','一、单选题','1. ID1','A. v0 B. v1','2. ID2','A. v0 B. v1','答案表：1.A 2.B',
    '第2章 K2','一、单选题','1. ID3','A. v0 B. v1','2. ID4','A. v0 B. v1','参考答案','1.B 2.A'
  ]}
  const {questions}=localReading(doc,'exercise')
  assert.deepEqual(questions.map(q=>q.rawAnswer),['A','B','B','A'])
  assert.deepEqual(questions.map(q=>q.chapter),['第1章 K1','第1章 K1','第2章 K2','第2章 K2'])
  const unscoped=localReading({...doc,pages:doc.pages.filter(x=>!x.startsWith('答案表'))},'exercise')
  assert.deepEqual(unscoped.questions.map(q=>q.rawAnswer),['','','',''])
})
test('CSV 主观题的附带参考只供自测，重号或重复选项不自动判分',()=>{
  const table={...data,rows:[
    ['题号','题型','题干','A','B','答案'],
    ['１２','简答题','ID1','','','SOURCE'],
    ['13','单选题','ID2','a','a',''],
    ['14','单选题','ID3','v0','v1',''],
    ['14','单选题','ID4','v0','v1',''],
  ]}
  const {questions}=localReading(table,'exercise')
  assert.deepEqual(questions.map(q=>q.number),[12,13,14,14])
  assert.throws(()=>answerFor(questions[0]),/自测/)
  assert.ok(forStudy(questions[0]))
  assert.ok(forStudy(questions[1]))
  assert.match(questions[1].note,/重复选项/)
  assert.ok(!canSuggest(questions[1]))
  assert.equal(applyAnswerKey(questions,'13.A 14.B'),0)
  assert.deepEqual(candidates(questions,'all').map(item=>item.n),[3,4])
  const result=mergeMaterial(null,{subject:'TEST',kind:'exercise',data:table,questions,keepCards:true})
  assert.equal(result.content.cards[0].reference,'SOURCE')
  assert.equal(result.added,0)
})
test('判断题判分前后沿用同一原题标识，长题干保留原有换行',()=>{
  const q=row(1,{type:'判断题',options:[]})
  const saved={stem:q.stem,...answerFor(q,'正确')}
  assert.equal(questionKey(q),questionKey(saved))
  assert.equal(candidates([q],'all',[saved]).length,0)
  const long='a'.repeat(2500)
  const source='1. '+long+'\nA. v0 B. v1'
  const doc={name:'x.txt',pages:asParagraphs(source,'exercise')}
  const {questions}=localReading(doc,'exercise')
  assert.equal(questions.length,1)
  assert.equal(questions[0].stem,long)
})
test('沿用已核对答案只匹配同题同选项，拒绝冲突、手填、不同题型和原文异常',()=>{
  const saved=[row(1),row(2,{options:[],type:'判断题'}),row(3,{type:'填空题',options:[]})].map((r,i)=>({
    id:'q'+i,stem:r.stem,...answerFor(r,['B','正确','v0|v1'][i]),answerSource:i===0?'model':undefined
  }))
  const rows=[row(1),row(2,{options:[],type:'判断题'}),row(3,{options:[],type:'填空题'}),
    row(1,{options:['v1','v0']}),row(1,{rawAnswer:'A'}),row(1,{type:'多选题'}),row(1,{note:'!'}),row(1,{suggestion:'A'})]
  const found=matchingAnswers(rows,saved)
  assert.deepEqual(found.map(({raw,model})=>[raw,model]),[['B',true],['A',false],['v0|v1',false]])
  assert.ok(rows.every(r=>r.rawAnswer!=='B'))
  assert.equal(matchingAnswers([row(1)],[saved[0],saved[0]]).length,0)
  assert.equal(matchingAnswers(rows,[]).length,0)
})
