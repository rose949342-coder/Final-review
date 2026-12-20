import {settings,ready,request} from './model.js'
import {state} from './store.js'
import {awaitingGrade,gradeBatches,promptFor,readGrades} from './grading.js'

// 分批只发已作答的主观题和未附答案的客观题。一批中可确认的结果先存入答卷，整卷确认前不写入成绩。
export async function gradeMissing(session,only,signal,save,notify) {
  const {index,active}=state
  const pending=awaitingGrade(index,session,only)
  if(!pending.length)return
  const config=settings()
  if(!ready(config))throw Error('请先在模型设置中启用个人模型，再返回答题页判分。')
  function current() {
    signal.throwIfAborted()
    const now=settings()
    if(active!==state.active||state.index!==index||!ready(now)||config.profile!==now.profile||config.binding!==now.binding)
      throw Error('学科或模型设置已更改，请核对后重试。')
  }
  const packets=gradeBatches(index,session,pending,config.maxChars)
  for(const [batch,packet] of packets.entries()) {
    current()
    notify(batch+1,packets.length,packet.questions.length)
    const raw=await request(config,[
      {role:'system',content:promptFor(packet)},
      {role:'user',content:JSON.stringify(packet)}
    ],signal)
    current()
    const updates=readGrades(index,session,packet,raw)
    if(updates.length)await save(updates)
    current()
    if(updates.length!==packet.questions.length) {
      const missing=packet.questions.filter(({n})=>!session.answers[n-1].verdict)
      throw Error('第 '+missing.map(row=>row.n).join('、')+' 题未收到有效评分。请核对题面，或重试判分。')
    }
  }
}
