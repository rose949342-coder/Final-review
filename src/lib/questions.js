// 保持原题的题干、选项、答案与分析模型的返回值分离。这里只有上传的文字和用户核对的答案。
import { normalize } from './study.js'
import {asType,questionKind,subjective} from './items.js'
import {kindLabel,questionStarts,sectionLines} from './question-layout.js'
import {paperLine,promptKind,standardKind,stripPaperHeader,writingPrompt} from './question-recognition.js'
export {questionKind} from './items.js'

const letters='ABCDEFGHIJ'
const trueWords=/^(对|正确|是|真|√|✓|✔|t|true)$/i
const falseWords=/^(错|错误|否|假|×|✕|✗|x|f|false)$/i
const trim=s=>String(s??'').trim()
const short=s=>trim(s).slice(0,80)
export const labelKey=s=>normalize(s).replace(/\s+/g,'').toLowerCase()
const difficulty=s=>({基础:1,容易:1,简单:1,进阶:2,中等:2,挑战:3,难:3,困难:3}[trim(s)]||([1,2,3].includes(+s)?+s:2))
export const getYear=s=>Number(String(s).match(/(?:^|[^\d])((?:19|20|21)\d{2})(?=[^\d]|$)/)?.[1])||null

export function answerFor(row,raw=row.rawAnswer) {
  const value=trim(raw), clean=normalize(value)
  if(row.excluded)throw Error('已标为非题目')
  if(row.problem)throw Error(row.problem)
  if(row.selfOnly||subjective.test(row.type||''))throw Error('主观题需单独作答')
  if(!row.stem||row.stem.length>15000)throw Error('题干为空或过长')
  if(!clean)throw Error('缺少答案')
  const options=row.options.slice()
  if(options.some(s=>!s||s.length>3000)||new Set(options.map(normalize)).size!==options.length)throw Error('选项为空、过长或重复')
  let type=asType(row.type||'')
  const mark=clean.replace(/[。.]$/,'')
  if(!type&&!options.length&&/[＿_]{2,}|填空/.test(row.stem))type='blank'
  if(!type&&!options.length&&(trueWords.test(mark)||falseWords.test(mark)))type='boolean'
  if(type==='boolean'&&!options.length)options.push('正确','错误')
  if(!type&&!options.length&&/^[A-J](?:[、, ]*[A-J])*$/i.test(mark)&&!/[＿_]{2,}|填空/.test(row.stem))
    throw Error('缺少选择题选项')
  if(type==='blank'||!type&&!options.length) {
    if(options.length)throw Error('请核对题型和选项')
    const answer=[...new Set(value.split('|').map(trim).filter(Boolean))]
    if(!answer.length||answer.length>20||answer.some(a=>a.length>500)||new Set(answer.map(normalize)).size!==answer.length)throw Error('请核对填空答案')
    return {type:'blank',answer,options:[]}
  }
  if(options.length<2||options.length>10||type==='boolean'&&options.length!==2)throw Error('请核对选项数')
  const equivalent=options.findIndex(o=>normalize(o)===clean)
  let answer
  if(type==='boolean'&&(trueWords.test(mark)||falseWords.test(mark))) {
    const match=trueWords.test(mark)?trueWords:falseWords
    const idx=options.findIndex(v=>match.test(v))
    if(idx<0)throw Error('请用选项字母填写答案')
    answer=[idx]
  }else if(/^[A-J](?:[\s、,|，]*[A-J])*$/i.test(mark)) {
    answer=[...mark.toUpperCase().replace(/[\s、,|，]/g,'')].map(s=>letters.indexOf(s))
  }else if(equivalent>=0)answer=[equivalent]
  else throw Error('请用选项字母填写答案')
  if(new Set(answer).size!==answer.length||answer.some(n=>n>=options.length))throw Error('答案与选项不符')
  if(!type)type=answer.length>1?'multiple':'single'
  if((type==='multiple')!==(answer.length>1))throw Error('答案数量与题型不符')
  return {type,answer,options}
}

function tableQuestions(rows,omitted) {
  const heading=rows[0].map(labelKey)
  const col=(...names)=>heading.findIndex(k=>names.includes(k))
  const stem=col('题干','题目','问题','stem','question')
  if(stem<0)return null
  const cells=rows.slice(1).filter(r=>r.some(trim))
  if(cells.length>10000)throw Error('题库超过一万道题，请拆分后导入。')
  return cells.map((row,n)=>{
    const value=(...names)=>trim(row[col(...names)])
    const options=[...letters].map(l=>value(l.toLowerCase(),'选项'+l.toLowerCase(),'option'+l.toLowerCase()))
    while(options.length&&!options.at(-1))options.pop()
    const name=trim(row[stem])
    const type=standardKind(value('题型','type'))||(!options.length&&writingPrompt(name)?'简答题':'')
    if(!type&&!options.length&&!value('答案','正确答案','参考答案','answer')&&paperLine(name)){
      omitted.push(name)
      return null
    }
    const selfOnly=subjective.test(type)
    const number=normalize(value('题号','原题号','number'))
    const missing=options.some(o=>!o)||options.length===1
    const problem=selfOnly?'主观题需单独作答':missing?'选项编号不连续，请核对原文':''
    return {number:/^\d{1,5}$/.test(number)?Number(number):n+1,stem:name,type,options,selfOnly,problem,
      chapter:short(value('章节','单元','chapter')),topic:short(value('知识点','考点','知识点名称','topic','知识点id','topicid')),
      subject:short(value('学科','科目','课程','subject')),year:getYear(value('年份','year')),difficulty:difficulty(value('难度','difficulty')),
      rawAnswer:value('答案','正确答案','参考答案','answer'),explanation:value('解析','详解','explanation').slice(0,15000)}
  }).filter(Boolean)
}

const label=/【(?:知识点|考点|章节|单元|年份|难度|题型)[：:][^】\n]+】/gu
const meta=/(?:^|[\s;；【])((?:知识点|考点|章节|单元|年份|难度|题型))\s*[：:]\s*([^\n;；】]*?)(?=\s+(?:知识点|考点|章节|单元|年份|难度|题型|题干|题目|答案|解析)\s*[:：]|[\n;；】]|$)/gu
const ansMarker=/(?:(?:^|\n)[ \t]*(?:参考作答|参考要点|答)[ \t]*[:：]|[【\[]\s*(?:参考|正确|标准)?答案\s*[】\]]\s*[：:]?|(?:参考|正确|标准)?答案\s*[：:]|(?:^|\n)[ \t]*(?:参考|正确|标准)?答案(?:[ \t]*(?:是|为)[ \t]*[：:]?|[ \t]+)(?=[A-JＡ-Ｊ0-9对错正确错误√×]))/i
const expMarker=/(?:[【\[](?:答案)?(?:解析|详解|解答)[】\]]\s*[:：]?|(?:答案)?(?:解析|详解|解答)\s*[:：])/i
const optMarker=/(?:^|[\s　]|(?<=[?？。;；:：)）]))(?:[（(]([A-JＡ-Ｊ])[)）]|([A-JＡ-Ｊ])(?:[.．、:：)）]))[ \t]*/gm
// 判断题在判分时才补齐固定的正误按钮，补齐前后的原题使用同一去重键。
export function questionKey(row) {
  const options=!row.options.length&&questionKind(row)==='boolean'?['正确','错误']:row.options
  return JSON.stringify([row.stem.trim(),options.map(o=>o.trim())])
}
export function canSuggest(row) {
  if(row.excluded||row.problem||row.note||row.selfOnly||row.rawAnswer.trim()||!row.stem||row.stem.length>3000)return false
  if(new Set(row.options.map(normalize)).size!==row.options.length||row.options.some(o=>!o.trim()||o.length>3000))return false
  const type=questionKind(row)
  if(['boolean','blank'].includes(type))return !row.options.length||type==='boolean'&&row.options.length===2
  return ['single','multiple','choice'].includes(type)&&row.options.length>=2&&row.options.length<=10&&row.options.every(Boolean)
}
export function forStudy(row) {
  return !!(!row.excluded&&row.stem&&row.stem.length<=15000&&!row.included&&!row.stem.includes('〔嵌入对象〕')&&
    (row.selfOnly||!row.problem&&!row.rawAnswer.trim())&&row.options.length<=10&&row.options.every(o=>o&&o.length<=3000&&!o.includes('〔嵌入对象〕')))
}
export function fallbackTopic(row) {
  return row.chapter?.replace(/^第[〇零一二三四五六七八九十百0-9０-９]+(?:章|讲|单元|部分)\s*[、:：.]?\s*/,'').trim()||row.chapter||'综合应用'
}
function metadata(source) {
  const data={}
  for(const match of source.matchAll(meta))data[match[1]]=short(match[2])
  return data
}
// 单独成行且位于下一题前的分组标题，与文首相同格式时，向后作用到下一组。
function splitSection(text,section) {
  const lines=text.trimEnd().split('\n')
  const headings=[]
  while(lines.length>1) {
    const tail=lines.at(-1).trim()
    if(!tail){lines.pop();continue}
    const m=tail.match(/^【?(知识点|考点|章节|单元|题型|难度|年份)\s*[：:]/)
    if(!m||(!Object.hasOwn(section,m[1])&&!/^【.*】$/.test(tail)))break
    headings.unshift(lines.pop())
  }
  return {text:lines.join('\n'),next:metadata(headings.join('\n'))}
}
// 无标点的 A甲、B乙 只能按连续字母和选项边界识别，不能把货币公式内的英文字母拆开。
function bareOptions(body,knownChoice) {
  const possible=[...body.matchAll(/(?:^|[ \t　]+)([A-JＡ-Ｊ])(?=[^a-zA-Z\n])[ \t　]*/gm)]
  const start=possible.findIndex(m=>normalize(m[1])==='A')
  if(start<0)return []
  const marks=[]
  for(const m of possible.slice(start)) {
    if(knownChoice&&marks.length&&normalize(m[1])===letters[marks.length+1]) {
      const prev=marks.at(-1)
      const offset=prev.index+prev[0].length
      const missing=[...body.slice(offset,m.index).matchAll(/(?<=[\u3400-\u9fff])([A-JＡ-Ｊ])(?=[\u3400-\u9fff])/g)]
        .filter(k=>normalize(k[1])===letters[marks.length])
      if(missing.length===1)marks.push({0:missing[0][0],1:missing[0][1],index:offset+missing[0].index})
    }
    if(normalize(m[1])!==letters[marks.length])continue
    if(!marks.length&&!knownChoice&&!m.index)continue
    marks.push(m)
  }
  return marks.length>=2&&(knownChoice||marks.length>=3||marks.every(m=>body[m.index-1]==='\n'))?marks:[]
}
function plainQuestion(text,number,defaults,key) {
  // 旧教材用空格和 Word 的下划线样式留空。题首的空白也必须保留。
  if(asType(defaults.题型||'')==='blank')text=text.replace(/[ \t　]{4,}/g,'____')
  let body=trim(text)
  const fields={...defaults,...metadata(body)}
  body=body.replace(label,'').replace(meta,'\n').replace(/^[\s；;]+/,'')
  let type=standardKind(body.match(kindLabel)?.[1]||fields.题型||'')
  body=body.replace(kindLabel,'').replace(/^(?:题干|题目|问题)\s*[:：]/,'')
  const exp=body.match(expMarker)
  const explanation=exp?body.slice(exp.index+exp[0].length).trim().slice(0,15000):''
  if(exp)body=body.slice(0,exp.index)
  const ans=body.match(ansMarker)
  const rawAnswer=ans?trim(body.slice(ans.index+ans[0].length)).replace(/[\s；;]+$/,''):key||''
  if(ans)body=body.slice(0,ans.index)
  if(!type)type=promptKind(body)
  // “A、B”可能只是题干里的并列名词。保留真正单独标号的选项。
  if(!type&&/[AＡ]、\s*[BＢ]/.test(body)&&!/(?:[AＡ][.．:：)）]|[\s。？?][BＢ][.．、:：)）])/.test(body)&&!/[＿_]{2,}/.test(body))type='简答题'
  const shape=splitOptions(body,type,rawAnswer)
  return {number,...shape,type,rawAnswer,explanation,chapter:(fields.章节||fields.单元||'').replace(/\s+/g,' '),
    topic:fields.知识点||fields.考点||'',difficulty:difficulty(fields.难度),year:getYear(fields.年份)}
}

function splitOptions(body,type,rawAnswer) {
  const selfOnly=subjective.test(type||body)
  const knownChoice=['multiple','single'].includes(asType(type))
  let marks=selfOnly||asType(type)==='blank'?[]:[...body.matchAll(optMarker)]
  if(!selfOnly&&marks.length<2&&!/填空|判断|blank|boolean/i.test(type)) {
    // 复制 PDF 时，选项之间的空格可能消失。只接纳从 A 连续编号的紧排选项。
    const compact=[...body.matchAll(/([A-JＡ-Ｊ])[.．、:：)）][ \t]*/g)]
    if(compact.length>1&&compact.every((m,i)=>normalize(m[1])===letters[i]))marks=compact
    else {
      const bare=bareOptions(body,knownChoice)
      if(bare.length)marks=bare
    }
  }
  let problem=''
  let note=''
  // 只恢复缺失的编号，且原文必须在题干与 B 之间恰好有单独一行原选项。
  if(knownChoice&&marks.length>=2&&marks.every((m,i)=>normalize(m[1]||m[2])===letters[i+1])) {
    const head=body.slice(0,marks[0].index).trimEnd().split('\n')
    if(head.length===2&&head[1].trim()&&/[）)。？?]$/.test(head[0].trim())) {
      marks.unshift({0:'',1:'A',index:head[0].length+1})
      note='原文未标 A，请核对第一项'
    }
  }
  if(ansMarker.test(rawAnswer))problem='发现多个答案标记，请给每题单独编号'
  if(selfOnly)problem='主观题需单独作答'
  if(knownChoice&&marks.length<2)problem='缺少选择题选项'
  if(marks.some((m,i)=>normalize(m[1]||m[2])!==letters[i]))problem='选项编号不连续，请核对原文'
  if(body.includes('〔嵌入对象〕'))problem='含无法读取的嵌入对象，请对照原文件'
  const options=marks.map((m,i)=>body.slice(m.index+m[0].length,marks[i+1]?.index).trim())
  const stem=body.slice(0,marks[0]?.index).trim()
  return {stem,options,problem,note,selfOnly,...(marks.length?{originalBody:body.trim()}:{})}
}

export const correctionKinds={written:'简答题',single:'单选题',multiple:'多选题',blank:'填空题',boolean:'判断题',skip:'非题目'}
export function correctQuestion(row,mode) {
  if(mode!=='auto'&&!Object.hasOwn(correctionKinds,mode))return
  // 只保留核对阶段所需的原始结构。还原时不覆盖用户填写的知识点、答案或年份。
  const {stem,options,type,problem,note,selfOnly}=row
  const original=row.detected??={stem,options,type,problem,note,selfOnly}
  if(row.reused||row.confirmedModel)row.rawAnswer=''
  delete row.reused
  delete row.skipStudy
  row.suggestion=row.confirmedModel=''
  row.dismissed=false
  row.mode=mode
  row.excluded=mode==='skip'
  Object.assign(row,original)
  if(mode!=='auto'&&!row.excluded) {
    row.type=correctionKinds[mode]
    const body=row.originalBody||original.stem
    if(mode==='single'||mode==='multiple') {
      if(!original.options.length)Object.assign(row,splitOptions(body,row.type,row.rawAnswer))
      else row.selfOnly=false
      if(row.problem==='主观题需单独作答')row.problem=''
    }else {
      // 还原误拆的分项。表格的各选项独占一列，按原列名保留在正文中。
      row.stem=row.originalBody||[body,...original.options.map((s,i)=>s?letters[i]+'. '+s:'')].filter(Boolean).join('\n')
      row.options=[]
      row.selfOnly=mode==='written'
      row.problem=row.selfOnly?'主观题需单独作答':''
      row.note=''
    }
  }
  try{answerFor(row);row.issue=''}catch(e){row.issue=e.message}
  row.included=!row.issue
}

export function numberedAnswers(tail) {
  const keys=new Map()
  const starts=[...tail.matchAll(/(?:^|[\s;；])(?:第\s*)?([0-9０-９]{1,5})(?:题\s*[:：]?|[.．](?![0-9０-９])|[、)）:：])[ \t]*/g)]
  for(const [i,m] of starts.entries()) {
    const no=Number(normalize(m[1]))
    const answer=tail.slice(m.index+m[0].length,starts[i+1]?.index).trim()
    keys.set(no,keys.has(no)?'':answer)
  }
  return keys
}
export function applyAnswerKey(questions,text) {
  const keys=numberedAnswers(text.replace(/^(?:参考答案|答案表|答案)\s*[:：]?/,'').trim())
  questions=questions.filter(q=>!q.excluded)
  const counts=new Map()
  for(const q of questions)counts.set(q.number,(counts.get(q.number)||0)+1)
  let added=0
  for(const row of questions) {
    const value=keys.get(row.number)
    if(!value||counts.get(row.number)!==1||row.rawAnswer.trim())continue
    if(row.selfOnly) {
      if(value.length>15000||!forStudy(row))continue
      delete row.skipStudy
    }else {
      try {answerFor(row,value)}catch{continue}
      row.issue=''
      row.included=true
    }
    row.rawAnswer=value
    added++
  }
  return added
}
// 卷末答案可能从中途题号开始，或与最后一道题连在一行。小数不能充当答案表的题号。
const keyTitle=/(?:^|(?<=[\s。；;？！)）]))【?(参考答案|答案汇总|答案表|标准答案|答案)】?(?:[ \t　]*[:：])?/
const keyNumber=/(?:第[ \t　]*)?[0-9０-９]{1,5}(?:[.．](?![0-9０-９])|[、)）:：题])/
const headerLine=new RegExp(keyTitle.source+String.raw`[ \t　]*(?=$|${keyNumber.source})`)
const answerHeader=new RegExp(keyTitle.source+String.raw`\s*(?=${keyNumber.source})`,'g')
const chapterLine=/^(?:第[〇零一二三四五六七八九十百0-9０-９]+(?:章|讲|单元|部分)[^\n。？！]{0,65}|(?:综合练习|综合测试|模拟试卷|模拟卷|单元练习|练习题)[（(][一二三四五六七八九十0-9０-９]+[）)])$/
function sections(source) {
  const blocks=[]
  let defaults={},lines=[]
  function flush(){
    if(lines.length)blocks.push({text:lines.join('\n'),defaults})
    lines=[]
  }
  for(const {line,kind} of sectionLines(source)) {
    const name=line.trim()
    if(kind||chapterLine.test(name)) {
      if(!blocks.length)defaults={...defaults,...metadata(lines.join('\n'))}
      flush()
      defaults=kind?{...defaults,题型:kind}:{章节:name}
    }else lines.push(line)
  }
  flush()
  return blocks
}
function readSection(source,section) {
  const starts=questionStarts(source,section.题型)
  if(!starts.length) {
    const prose=subjective.test(section.题型||'')
    const text=source.replace(/^(?:学科|科目|课程)\s*[:：][^\n]+\n?/gm,'').trim()
    const written=prose||writingPrompt(text)
    if(text&&written&&!ansMarker.test(text)) {
      const parts=[]
      for(const line of text.split('\n')) {
        if(!parts.length||writingPrompt(line)&&/[。？！?!]$/.test(parts.at(-1).trimEnd()))parts.push(line)
        else parts[parts.length-1]+='\n'+line
      }
      return parts.map((part,i)=>plainQuestion(part,i+1,section))
    }
    if(text&&(written||kindLabel.test(text)||/[＿_]{2,}/.test(text)||['blank','boolean'].includes(asType(section.题型||''))))return [plainQuestion(text,1,section)]
    return text.split(/\n\s*\n(?=[^\n])/).filter(s=>ansMarker.test(s)||s.search(optMarker)>=0).map((s,i)=>plainQuestion(s,i+1,section))
  }
  let defaults={...section,...metadata(source.slice(0,starts[0].index))}
  return starts.map((m,i)=>{
    const text=source.slice(m.end,starts[i+1]?.index)
    const block=starts[i+1]?splitSection(text,defaults):{text,next:{}}
    const row=plainQuestion(block.text,m.number,m.type?{...defaults,题型:m.type}:defaults)
    defaults={...defaults,...block.next}
    return row
  })
}
export function parseQuestions(data,omitted=[]) {
  const rows=readQuestions(data,omitted)
  for(const row of rows) {
    // 无选项、无填空标记、未附答案的普通文本题，默认提供自由作答框。
    if(!row.type&&!row.rawAnswer&&!row.problem&&!questionKind(row)&&!row.options.length&&row.stem) {
      row.type='简答题'
      row.selfOnly=true
      row.problem='主观题需单独作答'
    }
    const options=row.options.map(o=>normalize(o).trim())
    if(options.length!==new Set(options).size)row.note='原文有重复选项，请对照原件核对后再计分'
  }
  return rows
}
function readQuestions(data,omitted) {
  if(data.rows) {
    const table=tableQuestions(data.rows,omitted)
    if(table)return table
  }
  const text=data.pages.join('\n').split('\n').map(line=>stripPaperHeader(line,omitted)).join('\n')
  // 文末答案只应用于题号唯一的范围。每章各带答案表时不截断后续章节。
  const groups=splitAnswerSections(text)
  const rows=groups.flatMap(parseGroup)
  if(rows.length>10000)throw Error('一次最多核对一万道题，请拆分文件。')
  return rows
}
function splitAnswerSections(text) {
  const blocks=[]
  let chapter='',lines=[],hasKey=false
  for(const {line,kind} of sectionLines(text)) {
    const title=chapterLine.test(line.trim())
    if(hasKey&&(title||kind)) {
      blocks.push(lines.join('\n'))
      // 分节答案表只作用到下一节之前。同章内重启题号时仍要保留章名。
      lines=kind&&chapter?[chapter]:[]
      hasKey=false
    }
    if(title)chapter=line
    if(headerLine.test(line.trim()))hasKey=true
    lines.push(line)
  }
  blocks.push(lines.join('\n'))
  return blocks
}
function sectionRows(text) {
  const rows=[]
  for(const group of sections(text)) {
    const part=readSection(group.text,group.defaults)
    if(rows.length+part.length>10000)throw Error('一次最多核对一万道题，请拆分文件。')
    rows.push(...part)
  }
  return rows
}
function parseGroup(text) {
  let split
  for(const match of text.matchAll(answerHeader))split=match
  if(!split)return sectionRows(text)
  const rows=sectionRows(text.slice(0,split.index))
  const keys=numberedAnswers(text.slice(split.index+split[0].length))
  const numbers=new Set(rows.map(r=>r.number))
  // 题后的「参考答案」也可能是该题的分点解答。题号对不上时，保留在原题内。
  const table=split[1]==='答案表'||split[1]==='答案汇总'
  const local=rows.at(-1)
  const numberedProse=local?.selfOnly&&(keys.size===1||rows.some(r=>r.rawAnswer))
  const numericValue=keys.size===1&&/^[0-9０-９]+[:：、][0-9０-９]/.test(text.slice(split.index+split[0].length))
  if(!table&&(numericValue||numberedProse||[...keys.keys()].some(n=>!numbers.has(n))))return sectionRows(text)
  if(numbers.size===rows.length)for(const row of rows)row.rawAnswer||=keys.get(row.number)||''
  return rows
}

export function parseTopics(text) {
  return [...new Map(text.split(/[、，,;\n；|]/).map(short).filter(Boolean).map(t=>[labelKey(t),t])).values()]
}

export function localReading(data,kind) {
  const omitted=[]
  const questions=kind==='exercise'?parseQuestions(data,omitted):[]
  const source=data.pages.join('\n')
  const named=short(source.match(/(?:^|\n)[ \t]*(?:学科|所属学科|科目|课程名称|课程)\s*[:：]\s*([^\n,，;；]+)/)?.[1]||questions[0]?.subject)
  const courseTitle=[source.split('\n',1)[0],data.name].map(s=>s?.trim().match(/^(?:\d+[.．、]\s*)?《([^》\n]{2,32})》|^([\u4e00-\u9fff]{2,16}学)(?:[（(].{0,24}[）)])?(?:练习题|习题集|讲义|题库|试卷|复习资料)/)).find(Boolean)
  const matches=[...source.matchAll(/(?:^|\n|【)[ \t]*(?:知识点|考点|重点|考试重点|本节内容|主题)\s*[：:]\s*([^\n】]+)/g)]
  const topics=kind==='exercise'?[]:parseTopics(matches.map(m=>m[1]).join('、')).slice(0,80)
  const date=source.slice(0,180).match(/(?:年份[：:]\s*\d{4}|\d{4}\s*年)/)
  return {omitted,subject:(named||courseTitle?.[1]||courseTitle?.[2]||'').slice(0,50),topics,questions,year:getYear(data.name)||getYear(date?.[0])}
}
