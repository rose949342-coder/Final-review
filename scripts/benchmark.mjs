// Reproducible CPU measurements. No browser profile, IndexedDB, files or network writes.
import sample from '../tests/shape.mjs'
import {strict as assert} from 'node:assert'
import {indexContent,profile,progress,addDays,dateKey,studyWeek,updateProgress} from '../src/lib/study.js'
import {validateContent} from '../src/lib/validate.js'
import {generatePlan} from '../src/lib/planner.js'
console.log('本机计算耗时，不含文件读取、数据库和界面绘制。')
function median(label,fn,n=21) {
  const times=[]
  fn()
  for(let i=0;i<n;i++) {
    const start=performance.now()
    fn()
    times.push(performance.now()-start)
  }
  times.sort((a,b)=>a-b)
  console.log(label,'p50',times[n>>1].toFixed(3),'ms','p95',times[Math.floor(n*.95)].toFixed(3),'ms')
}
const pack={...sample,chapters:[],questions:[]}
for(let c=0;c<40;c++){
 const chapter={id:'s'+c,name:'选修'+c,weight:1,topics:[]}
 pack.chapters.push(chapter)
 for(let t=0;t<25;t++){
   const topic={id:'s'+c+'t'+t,name:'基础知识'+c+'.'+t,keywords:['关键词'+c+'.'+t]}
   chapter.topics.push(topic)
   for(let q=0;q<10;q++)pack.questions.push({...sample.questions[0],topicId:topic.id,id:topic.id+'q'+q})
 }
}
pack.papers=[{id:'large',name:'全范围测评',questionIds:pack.questions.filter((_,i)=>i%500===0).map(q=>q.id)}]
const data=validateContent(pack)
const index=indexContent(data),now=Date.now()
function attempt(j,size) {
 const ids=data.questions.slice(j%10*size,j%10*size+size).map(q=>q.id)
 return {id:'test'+j,kind:'practice',ids,answers:ids.map((_,k)=>({value:[k%3===1?1:2],gradedAt:now-(j+1)*86400000+k*900})),finishedAt:now-j*86400000}
}
const large=attempt(0,10000)
const sessions=Array.from({length:50},(_,k)=>attempt(k,1000))
const exam={...attempt(0,20),kind:'exam',ids:pack.papers[0].questionIds}
const opts={target:85,hours:6,level:'有一定基础',examDate:addDays(dateKey(),90),templateId:pack.templates[1].id}
assert.equal(index.q.size,10000)
assert.equal(index.topics.length,1000)
median('校验 1 万题、1 千个知识点',()=>validateContent(pack),11)
median('统计 1 万题、1 千个知识点',()=>profile(index,large),11)
median('统计 20 题、1 千个知识点',()=>profile(index,exam))
median('编排 90 天计划',()=>generatePlan(index,exam,opts))
median('重建 5 万条答题记录',()=>progress(index,sessions),11)
const stats=progress(index,sessions)
assert.equal(stats.events.length,50000)
const start=addDays(dateKey(),-6)
median('从 5 万条记录里查看一周',()=>studyWeek(stats,start))
const recent=attempt(0,1)
recent.id='next'
recent.answers[0].gradedAt=now
const merged=[recent,...sessions]
median('在 5 万条记录后判 1 题',()=>updateProgress(index,stats,null,recent,merged),11)
assert.equal(updateProgress(index,stats,null,recent,merged).stats.events.length,50001)
