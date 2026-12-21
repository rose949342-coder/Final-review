import {asType,subjective,writtenKinds} from './items.js'
import {promptKind,standardKind,writingPrompt} from './question-recognition.js'

// 只转换题号里的全角数字，题干里的符号、公式和答案都按原文截取。
const digits='[0-9０-９]{1,5}'
const numberMark=String.raw`第[ \t　]*(${digits})[ \t　]*题(?:[ \t　]*[.．、:：])?|[（(](${digits})[)）]|(${digits})(?:[.．](?![0-9０-９])|[、)）:：])`
const start=new RegExp(String.raw`(?:(^[^\S\r\n]*)|(?<![0-9０-９]))(?:${numberMark}|(?:题干|题目|问题)[ \t　]*[:：])`,'gm')
const kinds=`(?:单项选择|单选|多项选择|多选|选择|填空|判断|是非)题?|${writtenKinds.source}|简述题|简答|问答|简述|简要回答(?:下列问题)?|回答下列问题`
export const kindLabel=new RegExp(String.raw`^[【\[(（]\s*(?:题型\s*[:：]\s*)?(${kinds})\s*[】\])）]\s*`)

const serial='[一二三四五六七八九十百0-9０-９]{1,6}'
const prefix=String.raw`第?${serial}[、.．）)节]|[（(]${serial}[）)]`
const points=String.raw`[（(](?!${digits}[）)])(?:[^（）()\r\n]|[（(][^（）()\r\n]{0,40}[）)]){1,130}[）)]`
const heading=new RegExp(String.raw`(?:^|(?<=[\s。！？?!；;）)]))(?:(${prefix})\s*)?(${kinds})(?:\s*${points}|\s*[,，]?\s*(?:共|每)[0-9０-９一二三四五六七八九十百\s分题道小共计每,，、.．]{1,50}分)?(?:\s*[:：。])?(?=\s*(?:$|${numberMark}))`,'g')

// 独占一行的标题可能有字间距、方括号或答题要求。只为匹配标题去空格，题面保持原貌。
const separate=new RegExp(String.raw`^(?:${prefix})?(?:[【\[(（](?:题型[:：])?)?(${kinds})[】\])）]?(?:${points})?(?:[:：，,。]?(?:请)?(?:按要求|用自己的话|在答题纸上|在答题卡上)(?:回答|作答|答题))?[:：。]?$`)

const numberedLine=new RegExp(String.raw`^\s*(?:${numberMark})`)
// PDF 和 Word 常把上道题、题型标题、下一道题压在同一行。行中标题必须有独立序号。
export function* sectionLines(source) {
  const lines=source.split('\n')
  for(const [i,line] of lines.entries()) {
    const title=line.length<=240&&line.replace(/\s/g,'').match(separate)
    if(title) {
      // “17. 【简答题】”之后换行写题干时，题号仍属于这道题。下一行另起题号才作分节。
      if(numberedLine.test(line)&&/[【\[]/.test(line)) {
        let next=i+1
        while(next<lines.length&&!lines[next].trim())next++
        if(!numberedLine.test(lines[next]||'')) {
          yield {line}
          continue
        }
      }
      yield {kind:standardKind(title[1]),line}
      continue
    }
    let offset=0
    const first=line.search(/\S/)
    for(const match of line.matchAll(heading)) {
      if(match.index!==first&&!match[1])continue
      const before=line.slice(offset,match.index)
      if(before.trim())yield {line:before}
      yield {kind:standardKind(match[2]),line:match[0]}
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
  if(subjective.test(prev.type)) {
    return adjacent&&!mark.part&&/[。？！?!]$/.test(tail)&&writingPrompt(after)&&
      !/(?:答案|步骤|要求|解答|答)\s*[:：]/.test(tail)
  }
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
  const prose=subjective.test(sectionType)||writingPrompt(source.slice(0,256))
  let step=0
  for(const m of source.matchAll(start)) {
    const line=m[1]!==undefined
    const raw=m[2]||m[3]||m[4]
    if(!line&&!raw)continue
    const prev=result.at(-1)
    const number=raw?Number(raw.normalize('NFKC')):result.length+1
    const index=m.index,end=index+m[0].length
    const lead=source.slice(end,end+256).trimStart().replace(leadingMetadata,'')
    const tag=standardKind(lead.match(kindLabel)?.[1])
    const type=tag||promptKind(lead,sectionType)
    const mark={number,index,end,tag,part:!!m[3],explicit:!!m[2],type}
    if(!line) {
      if(!inlineStart(source,prev,mark))continue
      if(!mark.type)mark.type=prev.type
    }else if(!tag&&(prev?subjective.test(prev.type):prose)) {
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
