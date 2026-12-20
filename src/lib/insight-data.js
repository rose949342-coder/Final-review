// 只构造所选功能需要的字段，不包含服务端地址、Key、文件名或整份记录。
export function reportInput(index,report) {
  const {total,answered,correct,wrong,score}=report
  return {subject:index.content.subject,score,maxScore:100,totalQuestions:total,answered,correct,wrong,skipped:total-answered,...(report.partial?{partial:report.partial}:{}),
    topics:report.topics.filter(t=>t.count).map(({name,correct,count,wrong,skipped,partial,percent})=>
      ({name,correct,count,answered:count-skipped,wrong,skipped,...(partial?{partial,percent}:{})}))}
}
// 明确标为分数的数值必须与本地百分制成绩一致。题数比不作成绩处理。
export function validReportNumbers(lines,body) {
  const score=/(?:总分|得分|分数|成绩)(?:为|是|约为|达到|[：:\s])*([0-9]+(?:\.[0-9]+)?)(?:\s*\/\s*([0-9]+))?/g
  for(const line of lines) {
    for(const [,value,base] of line.normalize('NFKC').matchAll(score)) {
      if(base&&+base!==body.maxScore)return false
      if(+value!==body.score)return false
    }
  }
  return true
}
export function planInput(index,plan) {
  return {subject:index.content.subject,options:plan.options,
    weeks:plan.weeks.map(w=>({start:w.start,tasks:w.tasks.map(t=>[t.title,t.minutes])}))}
}
export function materialInput(index,m) {
  return {subject:index.content.subject,topics:m.findings.map(f=>index.byTopic.get(f.topicId).name),unit:m.unit,pages:m.pages}
}
export async function digest(data) {
  if(!crypto.subtle) throw Error('当前页面不支持模型缓存，请通过 HTTPS 或本机打开。')
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export const contextFor=(kind,body)=>digest([1,kind,body])
