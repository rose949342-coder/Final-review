import {asType,subjective,writtenKinds} from './items.js'

// 只转换题号里的全角数字，题干里的符号、公式和答案都按原文截取。
const digits='[0-9０-９]{1,5}'
const numberMark=String.raw`第[ \t　]*(${digits})[ \t　]*题(?:[ \t　]*[.．、:：])?|[（(](${digits})[)）]|(${digits})(?:[.．](?![0-9０-９])|[、)）:：])`
const start=new RegExp(String.raw`(?:(^[^\S\r\n]*)|(?<![0-9０-９]))(?:${numberMark}|(?:题干|题目|问题)[ \t　]*[:：])`,'gm')
const kinds=`单项选择题|单选题|多项选择题|多选题|选择题|填空题|判断题|是非题|${writtenKinds.source}`
export const kindLabel=new RegExp(String.raw`^[【\[(（]\s*(?:题型\s*[:：]\s*)?(${kinds}|单选|单项选择|多选|多项选择|判断|填空|是非)\s*[】\])）]\s*`)

const serial='[一二三四五六七八九十百0-9０-９]{1,6}'
const prefix=String.raw`第?${serial}[、.．）)节]|[（(]${serial}[）)]`
const points=String.raw`[（(](?!${digits}[）)])(?:[^（）()\r\n]|[（(][^（）()\r\n]{0,40}[）)]){1,130}[）)]`
const heading=new RegExp(String.raw`(?:^|(?<=[\s。！？?!；;）)]))(?:(${prefix})\s*)?(${kinds})(?:\s*${points})?(?:\s*[:：])?(?=\s*(?:$|${numberMark}))`,'g')

// PDF 和 Word 常把上道题、题型标题、下一道题压在同一行。行中标题必须有独立序号。
export function* sectionLines(source) {
  for(const line of source.split('\n')) {
    let offset=0
    const first=line.search(/\S/)
    for(const match of line.matchAll(heading)) {
      if(match.index!==first&&!match[1])continue
      const before=line.slice(offset,match.index)
      if(before.trim())yield {line:before}
      yield {kind:match[2],line:match[0]}
      offset=match.index+match[0].length
    }
    const rest=line.slice(offset)
    if(!offset||rest.trim())yield {line:rest}
  }
}

const box=/[（(]\s*(?:[√✓×✗对错]|正确|错误)?\s*[）)]/
const slot=new RegExp(box.source+'[。.;；]?$')
const endOfSentence=/[。？?!！；;]$/
const blank=/[_＿]{2,}/
const options=/[AＡ][.．、:：)）][\s\S]*[BＢ][.．、:：)）]/
const answer=/(?:答案\s*[:：]|答案】)\s*(?:[A-JＡ-Ｊ]{1,10}|正确|错误|[对错√×])[。;；]?$/i

function inlineStart(source,prev,mark) {
  if(!prev||mark.number<=prev.number)return false
  // 只查看分界处附近的文字，长卷中每个数字都不必重新扫描整题。
  const before=source.slice(Math.max(prev.end,mark.index-512),mark.index)
  const tail=before.trimEnd()
  const after=source.slice(mark.end,mark.end+1024)
  if(!tail||!after.trim()||/[：:]$/.test(source[mark.end-1])&&/^[0-9０-９]/.test(after))return false
  const adjacent=mark.number===prev.number+1
  const separate=before!==tail||/[。？！!;；)）_＿]$/.test(tail)
  if(mark.tag&&separate)return true
  // 大题中的序号通常是作答步骤，不能因为同一行里有连续数字就拆开。
  if(subjective.test(prev.type))return false
  if(slot.test(tail))return adjacent||box.test(after)
  if(!adjacent||mark.part&&!prev.part)return false
  const kind=asType(prev.type)
  if(!kind||kind==='single'||kind==='multiple') {
    if((separate||/[\u3400-\u9fff]$/.test(tail))&&options.test(tail)&&options.test(after))return true
  }
  if(!separate)return false
  if(answer.test(tail))return true
  if(kind==='boolean'&&endOfSentence.test(tail))return true
  if(kind==='blank'||blank.test(tail))return endOfSentence.test(tail)||/[_＿]$/.test(tail)
  return before.length-tail.length>=6||mark.explicit&&endOfSentence.test(tail)
}

const leadingMetadata=/^(?:【(?:知识点|考点|章节|单元|年份|难度)\s*[:：][^】\n]+】\s*)+/
const pointList=/(?:要求|参考答案|参考要点|参考作答|答案|解答|步骤|答)\s*[:：]\s*$/
export function questionStarts(source,sectionType='') {
  const result=[]
  const first=source.search(/\S/)
  let step=0
  for(const m of source.matchAll(start)) {
    const line=m[1]!==undefined
    const raw=m[2]||m[3]||m[4]
    if(!line&&!raw)continue
    const prev=result.at(-1)
    const number=raw?Number(raw.normalize('NFKC')):result.length+1
    const index=m.index,end=index+m[0].length
    const tag=source.slice(end,end+256).trimStart().replace(leadingMetadata,'').match(kindLabel)?.[1]
    const mark={number,index,end,tag,part:!!m[3],explicit:!!m[2],type:tag||sectionType}
    if(!line) {
      if(!inlineStart(source,prev,mark))continue
      if(!mark.type)mark.type=prev.type
    }else if(!tag&&subjective.test(prev?.type||sectionType)) {
      // 「第 n 题」下的数字列表，或材料后的（1）（2），都是题内要求。
      if(mark.part&&(prev?!prev.part:index>first))continue
      if(prev&&!mark.explicit) {
        if(prev.explicit)continue
        if(step?number===step+1:number===1&&pointList.test(source.slice(Math.max(prev.end,index-80),index))) {
          step=number
          continue
        }
      }
    }
    step=0
    result.push(mark)
    if(result.length>10000)throw Error('一次最多核对一万道题，请拆分文件。')
  }
  return result
}
