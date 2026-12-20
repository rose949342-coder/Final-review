import Dexie from 'dexie'
import { readPackage, retiredPack } from './validate.js'
import { indexContent, progress, updateProgress, dateKey, newId } from './study.js'
import { analyze } from './analyze.js'
import { emptyCourse, mergeMaterial } from './courses.js'
import { labelKey } from './questions.js'

function database(name,options) {
  const db=new Dexie(name,options)
  db.version(1).stores({
    meta:'id', content:'id', sessions:'id,updatedAt', mistakes:'id', plans:'id',
    materials:'id,createdAt', cache:'id,context', usage:'day'
  })
  return db
}
// 仅开发环境的独立试用页。学习数据只存在内存里，服务商的调用仍如实计数。
export const inTrial=import.meta.env?.DEV&&location.pathname==='/tests/trial.html'
const usageDb=database('review-isle-v1')
const db=inTrial?database('temporary',await import('fake-indexeddb')):usageDb
const temporary=inTrial?new Map():null
const prefix='isle.v1.'
export const local={
  get(key,def=null){
    if(temporary&&!/^(?:model|profiles|rememberedKey)(?:\.|$)/.test(key))return temporary.get(key)??def
    try {return JSON.parse(localStorage.getItem(prefix+key))??def} catch {return def}
  },
  set(key,value){
    if(temporary)return temporary.set(key,value)
    if(value==null) localStorage.removeItem(prefix+key)
    else localStorage.setItem(prefix+key,JSON.stringify(value))
  }
}
const listeners=new Set()
export const state={
  index:null,stats:null,sessions:[],plan:null,materials:[],cache:[],revision:0,subjects:[],active:'start',
  offline:!navigator.onLine,readyOffline:location.protocol==='file:',
  subscribe(fn){listeners.add(fn); return ()=>listeners.delete(fn)},
  notify(event){for (const fn of listeners) fn(event)}
}

const dataset=[db.meta,db.content,db.sessions,db.mistakes,db.plans,db.materials,db.cache]
const order=(a,b)=>b.updatedAt-a.updatedAt
let samples=[]
const computeMaterial=(m,index)=>({...m,findings:analyze(index,m.pages)})
const initial=()=>emptyCourse('选择学科')
function summary(key,pack) {
  return {key,name:pack.subject,count:pack.questions.length,topics:pack.chapters.reduce((n,c)=>n+c.topics.length,0)}
}
export function personalSubject(name) {
  return state.subjects.find(s=>labelKey(s.name)===labelKey(name))
}
export async function subjectIndex(key) {
  if(key===state.active)return state.index
  const record=await db.content.get(archiveId(key))
  return record?indexContent(record.data.content):null
}
export function getMaterial(id) {
  return [...samples,...state.materials].find(m=>m.id===id)
}
export function getSession(id) {
  return state.sessions.find(s=>s.id===id)
}
// 导入包只能回到应用内仍然存在的来源，不能把外部地址变成操作链接。
export function studyOrigin(session) {
  const path=session.from||''
  const [page,key,num]=path.split('/')
  if (/^material\/[\w-]+$/.test(path)&&getMaterial(key)) return {path,label:'返回资料重点'}
  if (/^report\/[\w-]+$/.test(path)&&getSession(key)?.finishedAt&&key!==session.id) return {path,label:getSession(key).kind==='exam'?'返回诊断报告':'返回练习结果'}
  if (/^plan\/week\/\d+$/.test(path)&&state.plan?.weeks[num]) return {path,label:'返回计划打卡'}
  return null
}
export function latestExam() {
  return state.sessions.filter(s=>s.kind==='exam'&&s.finishedAt).sort((a,b)=>b.finishedAt-a.finishedAt)[0]
}

async function refresh() {
  const {pack,sessions,plan,materials,cache,revision,directory}=await db.transaction('r',dataset,async()=>({
    pack:(await db.content.get('current')).pack,
    directory:await db.meta.get('courses'),
    sessions:await db.sessions.toArray(),plan:await db.plans.get('active'),
    materials:await db.materials.orderBy('createdAt').reverse().toArray(),
    cache:await db.cache.toArray(),revision:(await db.meta.get('rev')).value
  }))
  const active=directory?.active||'legacy'
  const index=indexContent(pack)
  const subjects=[...(active==='start'?[]:[summary(active,pack)]),...(directory?.others||[])]
  samples=index.content.samples.map(item=>computeMaterial({...item,id:'sample-'+item.id,sample:true},index))
  const stats=progress(index,sessions)
  Object.assign(state,{revision,index,stats,sessions:sessions.sort(order),plan:plan||null,materials,cache,active,subjects})
}

// 老版本可能把内置学科留在当前工作区，或切换后放进档案。
// 只清理确定属于内置内容的记录。与之一起保存的个人原文单独保留。
function personalFiles(materials=[]) {
  return materials.filter(m=>!(m.id==='demo-notes'&&m.name?.endsWith('（示例）')))
    .map(({findings,...m})=>({...m,questionIds:[],topicIds:[],past:false}))
}
async function initializeWorkspace() {
  const current=await db.content.get('current')
  if(!current) {
    await db.content.put({id:'current',pack:initial()})
    await db.meta.put({id:'courses',active:'start',others:[]})
    await db.meta.put({id:'rev',value:1})
    return false
  }
  const dir=await db.meta.get('courses')||{id:'courses',active:'legacy',others:[]}
  const reset=retiredPack(current.pack)
  const obsolete=dir.others.filter(s=>s.example||s.key==='example')
  if(!reset&&!obsolete.length)return false
  let changed=reset
  for(const s of obsolete) {
    const archived=await db.content.get(archiveId(s.key))
    if(archived&&!retiredPack(archived.data.content))continue
    changed=true
    dir.others=dir.others.filter(x=>x.key!==s.key)
    await db.content.delete(archiveId(s.key))
    const files=personalFiles(archived?.data.materials)
    if(files.length) {
      const pack=emptyCourse('历史资料 · '+s.name.slice(0,40))
      await db.content.put({id:archiveId(pack.id),data:{...blankData(pack),materials:files}})
      dir.others.push(summary(pack.id,pack))
    }
  }
  if(reset) {
    const files=personalFiles(await db.materials.toArray())
    const pack=files.length?emptyCourse('历史资料 · '+current.pack.subject.slice(0,40)):initial()
    dir.active=files.length?pack.id:'start'
    for(const table of [db.sessions,db.mistakes,db.plans,db.materials,db.cache])await table.clear()
    if(files.length)await db.materials.bulkPut(files.map(m=>({...m,findings:[]})))
    await db.content.put({id:'current',pack})
  }
  if(changed) {
    await db.meta.put(dir)
    await db.meta.put({id:'rev',value:((await db.meta.get('rev'))?.value||0)+1})
  }
  return reset
}
export async function init() {
  await db.open()
  if(await db.transaction('rw',dataset,initializeWorkspace)) {
    local.set('resume',null)
    local.set('filters',null)
  }
  await refresh()
  for (const event of ['online','offline']) window.addEventListener(event,()=>{
    state.offline=!navigator.onLine
    state.notify('network')
  })
}

// 写入前核对版本，避免两个标签页以旧记录覆盖新进度。所有导入/重置都在同一事务提交。
let writes=Promise.resolve()
// 旧标签页关闭时会保存计时。切换页面前重读已提交的版本，续答时沿用最新记录。
// 正在作答的页面仍由 commit 的版本检查保护。
export async function syncStoredProgress() {
  await writes
  if((await db.meta.get('rev'))?.value!==state.revision) await refresh()
}
function commit(tables,write,apply) {
  const run=async()=>{
    const revision=state.revision
    await db.transaction('rw',db.meta,...tables,async()=>{
      const current=await db.meta.get('rev')
      if(current?.value!==revision) throw Error('另一页面更新了学习数据，请刷新后继续。')
      await write()
      await db.meta.put({id:'rev',value:revision+1})
    })
    state.revision=revision+1
    await apply()
  }
  const result=writes.then(run)
  writes=result.catch(()=>{})
  return result
}

// 当前学科沿用原来的增量写入。切换时才把整份当前数据收进同库，
// 档案、目录、当前学科和版本号一起提交，失败时全部回滚。
const archiveId=key=>'course-'+key
const blankData=content=>({content,sessions:[],plan:null,materials:[],cache:[]})
async function readCourse(key) {
  if(key===state.active)return snapshot()
  const archived=await db.content.get(archiveId(key))
  if(archived)return archived.data
  throw Error('学科不存在，请刷新后再试。')
}
async function activate(key,data,{discard=false}={}) {
  const {content,sessions,plan,materials,cache}=data
  const index=indexContent(content)
  const list=materials.map(m=>computeMaterial(m,index))
  const others=state.subjects.filter(s=>s.key!==key&&(!discard||s.key!==state.active))
  if(state.active!==key) {
    if(!discard&&state.active!=='start')await db.content.put({id:archiveId(state.active),data:snapshot()})
    await db.content.delete(archiveId(key))
  }
  if(state.active!==key||discard) {
    for(const t of dataset.slice(2))await t.clear()
    await db.sessions.bulkPut(sessions)
    await db.mistakes.bulkPut(progress(index,sessions).allMistakes)
    if(plan)await db.plans.put(plan)
    await db.cache.bulkPut(cache)
  }else {
    await db.materials.clear()
    if(plan)await db.plans.put(plan)
  }
  await db.content.put({id:'current',pack:content})
  await db.meta.put({id:'courses',active:key,others})
  await db.materials.bulkPut(list)
}
async function afterChange() {
  await refresh()
  local.set('resume',null)
  local.set('filters',null)
  state.notify('replaced')
}
export async function switchSubject(key) {
  if(key===state.active)return
  if(!state.subjects.some(s=>s.key===key))throw Error('请选择已有学科。')
  await commit(dataset.slice(1),async()=>activate(key,await readCourse(key)),afterChange)
}
export async function replaceData(input) {
  if(!input) {
    return commit(dataset.slice(1),()=>activate('start',blankData(initial()),{discard:true}),afterChange)
  }
  const replacement=readPackage(input)
  const c=replacement.content
  const match=personalSubject(c.subject)
  const key=match?.key||newId()
  await commit(dataset.slice(1),()=>activate(key,replacement,{discard:key===state.active}),afterChange)
}
export async function importMaterial(draft) {
  let result
  const revision=state.revision
  await commit(dataset.slice(1),async()=>{
    if(revision!==state.revision)throw Error('学习数据已变化，请确认后重试。')
    const found=personalSubject(draft.subject)
    const key=found?.key||newId()
    const current=found?await readCourse(key):blankData(null)
    if(current.materials.length>=500)throw Error('这个学科的资料已达 500 份，请先整理已有资料。')
    const {content,material,added,cardsAdded}=mergeMaterial(current.content,draft)
    if(current.plan&&!current.plan.topicIds)current.plan={...current.plan,
      topicIds:current.content.chapters.flatMap(c=>c.topics.map(t=>t.id))}
    await activate(key,{...current,content,materials:[material,...current.materials]})
    result={material,added,cardsAdded}
  },afterChange)
  return result
}

export function snapshot() {
  const {index,sessions,plan,materials,cache}=state
  return {kind:'review.snapshot',version:1,exportedAt:new Date().toISOString(),
    content:index.content,sessions,plan,materials:materials.map(({findings,...m})=>m),cache}
}

export function saveSession(session,regrade=false) {
  let sessions,stats
  return commit(regrade?[db.sessions,db.mistakes]:[db.sessions],async()=>{
    const old=state.sessions.find(s=>s.id===session.id)
    sessions=old?state.sessions.filter(s=>s!==old):state.sessions.slice()
    sessions.unshift(session)
    if(sessions[1]?.updatedAt>session.updatedAt)sessions.sort(order)
    await db.sessions.put(session)
    if (regrade) {
      const delta=updateProgress(state.index,state.stats,old,session,sessions)
      stats=delta.stats
      if(delta.rebuild) {
        await db.mistakes.clear()
        await db.mistakes.bulkPut(stats.allMistakes)
      } else if(delta.changes.length)await db.mistakes.bulkPut(delta.changes)
    }
  },()=>{
    state.sessions=sessions
    if(stats) state.stats=stats
    local.set('resume',session.finishedAt?null:{id:session.id,index:session.index})
    state.notify('session')
  })
}

// 错题表从答题历史重建。只标记最后一次错答，保留成绩，也允许以后答错重新收录。
export function dismissMistake(id) {
  let sessions,stats
  return commit([db.sessions,db.mistakes],async()=>{
    const mistake=state.stats.mistakes.get(id)
    if(!mistake)throw Error('这道题已移出，请刷新错题本。')
    const original=getSession(mistake.wrong.sessionId)
    const answers=original.answers.slice()
    const i=original.ids.indexOf(id)
    answers[i]={...answers[i],dismissed:true}
    const changed={...original,answers}
    sessions=state.sessions.map(s=>s===original?changed:s)
    stats=progress(state.index,sessions)
    await db.sessions.put(changed)
    await db.mistakes.delete(id)
  },()=>{
    state.sessions=sessions
    state.stats=stats
    state.notify('session')
  })
}

export function savePlan(plan) {
  return commit([db.plans],()=>db.plans.put(plan),()=>{
    state.plan=plan
    state.notify('plan')
  })
}
// 进入写队列后才读取最新计划，快速连续勾选不同任务时保留每一笔。
export function setTaskDone(week,task,checked) {
  let updated
  const original=state.plan
  return commit([db.plans],async()=>{
    if(!state.plan||state.plan.options!==original.options) throw Error('计划已调整，请刷新后重新打卡。')
    const weeks=state.plan.weeks.slice()
    const tasks=weeks[week].tasks.slice()
    tasks[task]={...tasks[task],done:checked}
    weeks[week]={...weeks[week],tasks}
    updated={...state.plan,weeks}
    await db.plans.put(updated)
  },()=>{
    state.plan=updated
    state.notify('plan')
  })
}
export function removeMaterial(id,context) {
  return commit([db.materials,db.cache],async()=>{
    await db.materials.delete(id)
    if(context) await db.cache.where({context}).delete()
  },()=>{
    state.materials=state.materials.filter(m=>m.id!==id)
    state.cache=state.cache.filter(c=>c.context!==context)
  })
}
export function saveCache(item) {
  return commit([db.cache],async()=>{
    await db.cache.put(item)
    if(state.cache.length>=2000) await db.cache.delete(state.cache.reduce((a,b)=>a.at<b.at?a:b).id)
  },async()=>{state.cache=await db.cache.toArray()})
}
const usageKey=profile=>!profile||profile==='default'?dateKey():profile+'-'+dateKey()
export async function callsToday(profile) {
  return (await usageDb.usage.get(usageKey(profile)))?.count||0
}
export function reserveCall(limit,profile) {
  return usageDb.transaction('rw',usageDb.usage,async()=>{
    const day=usageKey(profile)
    const count=(await usageDb.usage.get(day))?.count||0
    if(count>=limit) throw Error('已达到今日调用上限，继续使用本地规则结果。')
    await usageDb.usage.put({day,count:count+1})
    return count+1
  })
}
