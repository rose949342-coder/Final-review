import {addDays,dateKey,daysBetween,levels,profile,ratio} from './study.js'

export const totalMinutes = tasks=>tasks.reduce((n,t)=>n+t.minutes,0)
export function completion(tasks) {
  const done=tasks.filter(t=>t.done).length
  return {count:tasks.length,done,percent:ratio(done,tasks.length)}
}

export function recommendTemplate(templates, options, score, start=dateKey()) {
  const days=daysBetween(start,options.examDate)
  const i=days<=14 ? 2 : options.level===levels[0]||score<50 ? 0 : 1
  return templates[Math.min(i,templates.length-1)]
}

// 每周从生成日开始，严格止于考试前一天。最后不足七天的时间按比例折算。
export function generatePlan(index,session,options,start=dateKey(),scope=null,scheduleVersion=2) {
  const {target,hours,examDate,level,templateId}=options
  const template=index.content.templates.find(t=>t.id===templateId)
  const days=daysBetween(start,examDate)
  if (session.kind!=='exam'||!session.finishedAt||!template) throw Error('请选择已交卷的诊断报告和计划模板。')
  if (!Number.isInteger(days)||days<1||days>366||!(hours>=0.5&&hours<=42)||
      !Number.isInteger(target)||target<1||target>100||!levels.includes(level)) throw Error('请检查考试日期、每周时长、目标分数和当前水平。')
  const {topics,score}=profile(index,session)
  const pool=topics.filter(t=>index.groups.get(t.id).length&&(!scope||scope.has(t.id)))
  if(!pool.length)throw Error('这份计划没有可练习的知识点。')
  const gap=Math.max(0,target-score)/100
  const foundation=levels.indexOf(level)
  const weights=pool.map(t=>{
    // 新计划中，未作答与未覆盖同权。旧备份按原顺序恢复，保证打卡仍对应原任务。
    const deficit=!t.count ? .45 : scheduleVersion===1?(100-t.percent)/100:(t.count-t.skipped-t.credit+.45*t.skipped)/t.count
    const factor=template.focus*(1+gap)
    return (0.45+factor*deficit*2+(2-foundation)*.12/(1+t.ci))*t.weight
  })
  const visits=pool.map(()=>0)
  const weeks=[]
  for (let offset=0;offset<days;offset+=7) {
    const length=Math.min(7,days-offset)
    const minutes=Math.max(1,Math.floor(hours*60*length/7))
    const unit=[40,55,70][foundation] - Math.round(12*gap)
    const count=Math.min(length,Math.max(1,Math.ceil(minutes/unit)))
    const tasks=[]
    const selected=new Set()
    for (let i=0;i<count;i++) {
      if (selected.size===pool.length) selected.clear()
      let j=0,highest=-1
      for(let k=0;k<weights.length;k++){
        const priority=weights[k]/(visits[k]+1)
        if(priority>highest&&!selected.has(k)){highest=priority;j=k}
      }
      selected.add(j)
      const t=pool[j]
      const day=offset+Math.floor(i*length/count)
      const cycle=visits[j]++
      const review=days>2 && day>=days*.82
      const allWrong=scheduleVersion===1?t.percent===0:t.wrong>0&&t.credit===0
      const action=review ? 2 : cycle===0 && (foundation===0||allWrong) ? 0 : cycle%3===2 ? 2 : 1
      tasks.push({
        day:addDays(start,day),topicId:t.id,
        title:`${template.actions[action]} · ${t.name}`,
        minutes:Math.floor(minutes/count)+(i<minutes%count?1:0),done:false,
      })
    }
    weeks.push({ start:addDays(start,offset),end:addDays(start,offset+length-1),tasks })
  }
  return {id:'active',sessionId:session.id,options:{target,hours,examDate,level,templateId},start,weeks,
    ...(scheduleVersion===2?{scheduleVersion}:{}),
    ...(index.content.workspace?{topicIds:pool.map(t=>t.id)}:{})}
}
