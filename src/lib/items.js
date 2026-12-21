// 分节标题、题首标签和表格题型共享同一组主观题名称。
export const writtenKinds=/简答题|论述题|证明题|问答题|辨析题|计算题|(?:计算[和与]?|案例|材料|综合)?分析题|名词解释|材料题|解答题|综合题|主观题|大题/
export const subjective=new RegExp(String.raw`^[【\[(（]?(?:${writtenKinds.source})`)
export function asType(s) {
  return /填空|blank/i.test(s)?'blank':/判断|是非|boolean/i.test(s)?'boolean':
    /多选|多项选择|multiple/i.test(s)?'multiple':/单选|单项选择|single/i.test(s)?'single':''
}
export function questionKind(row) {
  if(row.selfOnly||subjective.test(row.type||''))return 'self'
  return asType(row.type||'')||(row.options.length>1?'choice':/[＿_]{2,}|填空/.test(row.stem)?'blank':'')
}
export const textEntry=q=>q.type==='written'||q.type==='blank'
export const manyChoices=q=>q.type==='multiple'||q.type==='choice'
export const needsModel=q=>q.type==='written'||q.answer.length===0
export const hasReference=q=>q.type==='written'&&q.answer.length>0
export const missingNotice='未附答案的题，答案和评分由大模型决定，结果仅供参考。'
export const writtenNotice='主观题参考答案来自原文，评分由大模型根据语义和得分点决定，结果仅供参考。'
export const modelNotice='未附答案的题，答案和评分由大模型决定。主观题附有参考答案时，评分由大模型根据语义和得分点决定。结果仅供参考。'

export function gradingNotice(questions) {
  const supplied=questions.some(hasReference)
  const missing=questions.some(q=>!q.answer.length)
  return supplied?(missing?modelNotice:writtenNotice):missing?missingNotice:''
}

// 老备份把无答案题和主观题存放在 cards 中。读取时只建一次索引，不复制进正式答案库。
export function cardQuestion(row) {
  const kind=questionKind(row)
  const type=!kind||kind==='self'?'written':kind
  const options=type==='boolean'&&!row.options.length?['正确','错误']:row.options
  const reference=row.reference?.trim()
  return {id:row.id,topicId:row.topicId,type,stem:row.stem,options,number:row.number,
    originalType:row.type,explanation:row.explanation,note:row.note,upgraded:row.upgraded,
    answer:type==='written'&&reference?[reference]:[],year:row.year??null,difficulty:row.difficulty||2}
}
export function usableCard(row) {
  const q=cardQuestion(row)
  if(row.stem.includes('〔嵌入对象〕')||row.options.some(s=>s.includes('〔嵌入对象〕')))return false
  if(textEntry(q))return q.type==='written'||!q.options.length
  return q.options.length>=2&&(q.type!=='boolean'||q.options.length===2)&&
    new Set(q.options.map(o=>o.normalize('NFKC').trim())).size===q.options.length
}
