import './styles.css'
import './cover.css'
import './desk.css'
import './tour.css'
import './courses.css'
import {coverPage,attachCover,attachPrint} from './views/cover.js'
import {init,state,switchSubject,getSession,getMaterial,dismissMistake,savePlan,setTaskDone,local,syncStoredProgress} from './lib/store.js'
import {header,nav,toast,empty,icon,go,closeModal,confirmAction,h} from './lib/ui.js'
import {result} from './lib/study.js'
import {generatePlan} from './lib/planner.js'
import {openQuiz,leaveQuiz,quizHidden,resumeClock,quizKey,inputBlank,quizAction,revealQuestion,turnAnswers,beginChoice,startFiltered} from './lib/runner.js'
import {homePage,chooseSubject,weekSummary} from './views/home.js'
import {practicePage,filterInfo,examPage,needsPaper,requestPastPaper,mistakesPage,historyPage,historyRows,mistakeList,mistakeRows} from './views/practice.js'
import {reportPage,reviewRows,attachChapterDetails} from './views/report.js'
import {planPage,planValues,previewPlan} from './views/plan.js'
import {openImport,releaseImport,reviewAction,materialPage,sourceDialog,deleteDocument,loadDocument,cancelParse,inputMode} from './views/library.js'
import {settingsPage,updateUsage,importData,exportData,resetData,forgetKey,testModel,stopTest,saveConfig,changeProfile,newProfile,deleteProfile} from './views/settings.js'
import {explainTopic,explainWrong,stopTeaching,regenerate} from './views/teaching.js'
import {openCards} from './views/self-study.js'
import {clearInsight,mountInsight,getSuggestion} from './views/insight.js'

const $=selector=>document.querySelector(selector)
const main=$('#main'), dialog=$('#dialog')
let page='',args=[],locked=false
let disposeArtwork
const routes={
  cover:coverPage,
  home:homePage,practice:practicePage,exam:examPage,history:historyPage,
  plan:planPage,mistakes:mistakesPage,settings:settingsPage,
}
const reportError=e=>toast(e.name==='QuotaExceededError'?'浏览器可用空间不足，请先导出备份并清理资料。':e.message||'操作失败，请重试。',true)

function paint(resetScroll=true) {
  disposeArtwork?.()
  disposeArtwork=undefined
  clearInsight()
  stopTeaching()
  let content,active=page
  if (page==='quiz'||page==='report') {
    const session=getSession(args[0])
    if(session) {
      active=session.kind==='exam'?'exam':session.kind==='wrong'?'mistakes':'practice'
      content=session.finishedAt?reportPage(session):openQuiz(session)
    }
  } else if (page==='material') {
    const m=getMaterial(args[0])
    if(m) content=materialPage(m,args[1])
    active=args[1]==='exam'?'exam':'practice'
  } else if(Object.hasOwn(routes,page)) {
    content=routes[page](...args)
    if(page==='history') active='practice'
    if(page==='settings'&&args[0]==='model')active='settings/model'
  }
  if (!content) content=empty('CircleAlert','没有找到这条记录','数据可能已删除或随导入被替换。','<a class="btn primary" href="#/home">返回首页</a>')
  $('#top').innerHTML=active==='cover'?'':header(active)
  main.innerHTML=content
  const title=({history:'学习记录',quiz:'答题',report:'学习报告',settings:'设置',material:'考察重点'})[page]||nav.find(n=>n[0]===active)?.[1]
  document.title='复习屿'+(title?' · '+title:'')
  $('body').dataset.page=page
  if(page==='cover')disposeArtwork=attachCover()
  if(page==='home')disposeArtwork=attachPrint()
  if(page==='quiz')revealQuestion()
  if($('#filters')) filterInfo($('#filters'))
  if($('.mastery')) attachChapterDetails($('.mastery'))
  if($('#plan-form')) previewPlan($('#plan-form'))
  if($('#usage')) updateUsage().catch(reportError)
  if($('.week-tab.selected')) {
    const el=$('.week-tab.selected')
    el.parentNode.scrollTop=Math.max(0,el.offsetTop-85)
    el.parentNode.scrollLeft=Math.max(0,el.offsetLeft-45)
  }
  if($('#insight')) mountInsight().catch(reportError)
  if(resetScroll) {
    window.scrollTo(0,0)
    main.focus({preventScroll:true})
  }
}

let routeQueue=Promise.resolve()
function route() {
  routeQueue=routeQueue.then(async()=>{
    closeModal()
    releaseImport()
    stopTest()
    await leaveQuiz()
    if(page) await syncStoredProgress()
    const parts=location.hash.replace(/^#\/?/,'').split(/[?#]/)[0].split('/').filter(Boolean)
    const safe=parts.every(p=>/^[\w-]{1,100}$/.test(p))
    page=safe?parts[0]||(local.get('skip-cover',false)?'home':'cover'):'invalid'
    args=safe?parts.slice(1):[]
    if(page==='wrong-book') {
      const topic=new URLSearchParams(location.hash.split('?')[1]).get('topicId')
      page='mistakes'
      args=state.index.byTopic.has(topic)?['open',topic]:[]
    }
    if(page==='library') {page='practice';args=['import']}
    const importer=['practice','exam'].includes(page)&&['import','materials'].includes(args[0])
    const pane=args[0]==='materials'?'list':'file'
    if(importer) {
      args=[]
      history.replaceState(null,'','#/'+page)
    }
    if(page==='mistakes'&&args[0]&&!['open','due','mastered'].includes(args[0])) args=[]
    paint()
    if(importer)openImport(page,pane)
    else if(page==='exam'&&needsPaper())requestPastPaper()
  }).catch(e=>{
    console.error(e)
    main.innerHTML=empty('CircleAlert','页面无法打开',e.message,'<a class="btn soft" href="#/home">返回首页</a>')
  })
}

const launchActions=['quick','topic','chapter','start-exam','skip-paper','wrong-one','wrong-all','retry','redo-wrong']
const quizActions=['answer','grade','jump','mark','finish','card','pause','find-open','find-mark']
function reviews(filter,num) {
  const session=getSession(args[0])
  return reviewRows(result(state.index,session),filter,session.marks,num)
}
function turnPage(control,num) {
  const list=control.closest('[data-collection]')
  if(!list)return
  const key=list.dataset.collection
  let content
  if(key==='answers')content=turnAnswers(num)
  else if(key==='reviews')content=reviews($('#review-tabs .active').dataset.key,num)
  else if(key==='mistakes')content=mistakeRows(mistakeList(...args),args[0]==='mastered',num)
  else if(key==='history')content=historyRows(args[0],num)
  else return
  const host=list.parentNode
  list.outerHTML=content
  const target=host.querySelector('[data-collection]')
  if(!target)return
  target.focus({preventScroll:true})
  if(key!=='answers'||target.getBoundingClientRect().top<0)target.scrollIntoView({block:'start'})
}
async function once(work) {
  if(locked) return
  locked=true
  try {await work()} catch(e) {reportError(e)} finally {locked=false}
}

document.addEventListener('click',event=>{
  const btn=event.target.closest('[data-act]')
  if(!btn||btn.disabled) return
  const {act,key}=btn.dataset
  const n=Number(btn.dataset.n)
  event.preventDefault()
  if(act==='close') return closeModal()
  if(act==='skip') return main.focus()
  if(act==='suggest') return void getSuggestion().catch(reportError)
  if(act==='test-model') return void testModel(btn).catch(reportError)
  if(act==='cancel-parse') return cancelParse()
  if(act==='explain-topic') return void explainTopic(key).catch(reportError)
  if(act==='reteach') return void regenerate(btn).catch(reportError)
  if(['check-prev','check-next','fill-topics','apply-key','use-topic','edit-doc'].includes(act))return reviewAction(act,key)
  once(async()=>{
    if(launchActions.includes(act)) {
      const from=page==='material'||page==='report'?page+'/'+args[0]:btn.dataset.from
      return beginChoice(act,key,args,from)
    }
    if(quizActions.includes(act)) return quizAction(act,n)
    switch(act) {
      case 'turn': turnPage(btn,n); break
      case 'subject': chooseSubject(page); break
      case 'study-cards': openCards(key); break
      case 'switch-subject':
        closeModal()
        if(state.active!==key) {
          stopTeaching()
          await switchSubject(key)
          go(page==='settings'?'settings/data':['home','practice','exam','plan','mistakes','history'].includes(page)?page:'home')
          toast('当前学科 · '+state.index.content.subject)
        }
        break
      case 'import-material': openImport(page);break
      case 'import-exercise': openImport(page,'file',{kind:'exercise'});break
      case 'request-paper': requestPastPaper();break
      case 'new-profile': newProfile();break
      case 'remove-profile': deleteProfile();break
      case 'toggle-mistakes': {
        const expanded=btn.getAttribute('aria-expanded')!=='true'
        btn.setAttribute('aria-expanded',String(expanded))
        btn.closest('.mistake-group').querySelector('.mistake-items').hidden=!expanded
        break
      }
      case 'dismiss-mistake': {
        const sheet=Number($('.mistake-book [name="sheet"]')?.defaultValue||1)
        const label=btn.closest('.mistake').querySelector('h3').textContent
        confirmAction('移出错题本？','「'+label+'」将从错题本移出，原答题记录和成绩保留。下次答错会重新收录。',async()=>{
          await dismissMistake(key)
          if(page==='mistakes'){
            paint(false)
            const control=$('.mistake-book .page-controls')
            if(sheet>1&&control)turnPage(control,sheet-1)
          }
          toast('已移出错题本')
        },'确认移出',true)
        break
      }
      case 'toggle-chapter': {
        const expanding=btn.getAttribute('aria-expanded')==='false'
        btn.setAttribute('aria-expanded',String(expanding))
        $('#topics-'+key).hidden=!expanding
        break
      }
      case 'week': $('#week').innerHTML=weekSummary(n); break
      case 'review-filter':
        for(const tab of document.querySelectorAll('#review-tabs button')) {
          tab.classList.toggle('active',tab===btn)
          tab.setAttribute('aria-pressed',String(tab===btn))
        }
        $('#review-rows').innerHTML=reviews(key,0)
        break
      case 'file-mode': inputMode(key); break
      case 'select-file': $('#document-file').click(); break
      case 'source': sourceDialog(getMaterial(args[0]),n,key);break
      case 'delete-doc': deleteDocument(key);break
      case 'export': exportData(); break
      case 'export-content': exportData(true); break
      case 'import': $('#package-file').click();break
      case 'reset-data': resetData();break
      case 'forget': forgetKey();break
    }
  })
})

document.addEventListener('change',event=>{
  const el=event.target
  if(el.id==='package-file'||el.id==='document-file') {
    const file=el.files[0]
    el.value=''
    if(file) (el.id==='package-file'?importData(file):loadDocument(file)).catch(reportError)
    return
  }
  if(el.form?.id==='filters') filterInfo(el.form,el.name)
  if(el.id==='profile-choice')changeProfile(el.value)
  if(el.id==='mistake-filter') go('mistakes/'+(args[0]||'open')+(el.value?'/'+el.value:''))
  if(el.id==='source-select') sourceDialog(getMaterial(args[0]),Number(el.value),el.dataset.key)
  if(el.matches('[data-task]')) {
    const w=Number(el.dataset.week),i=Number(el.dataset.task)
    el.disabled=true
    setTaskDone(w,i,el.checked).then(()=>{
      if(page==='plan'&&args[0]!=='new') {
        paint(false)
        $(`[data-task="${i}"][data-week="${w}"]`)?.focus({preventScroll:true})
      }
    }).catch(e=>{el.checked=!el.checked;el.disabled=false;reportError(e)})
  }
})

document.addEventListener('input',event=>{
  const el=event.target
  if(el.id==='blank') inputBlank(el.value)
  if(el.form?.id==='plan-form') previewPlan(el.form,el.name)
})
document.addEventListener('reset',event=>{
  if(event.target.id!=='filters') return
  event.preventDefault()
  const form=event.target
  for (const select of form.querySelectorAll('select')) select.selectedIndex=0
  form.elements.count.value='10'
  form.querySelector('[name="type"][value=""]').checked=true
  form.elements.unseen.checked=false
  local.set('filters',null)
  filterInfo(form,'chapter')
})
document.addEventListener('submit',event=>{
  const form=event.target
  event.preventDefault()
  if(form.matches('.page-controls'))return turnPage(form,Number(form.elements.sheet.value)-1)
  if(form.id==='text-area') return void loadDocument(null,Object.fromEntries(new FormData(form))).catch(reportError)
  once(async()=>{
    if(form.id==='filters') return startFiltered(form)
    if(form.id==='model-form') return saveConfig(form)
    if(form.id==='plan-form') {
      const plan=generatePlan(state.index,getSession(form.dataset.id),planValues(form))
      const save=async()=>{await savePlan(plan);go('plan/current');toast('学习计划已生成')}
      if(state.plan) confirmAction('替换当前计划？','将按新的目标重新排期，旧计划的任务和打卡将被替换。测评报告和答题记录会保留。',save,'确认替换')
      else await save()
    }
  })
})
for (const type of ['dragover','dragleave','drop']) document.addEventListener(type,event=>{
  if(!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  const zone=event.target.closest('#dropzone')
  if(!zone) return
  zone.classList.toggle('drag',type==='dragover')
  if(type==='drop') {
    const files=event.dataTransfer.files
    if(files.length!==1) return toast('请每次拖入一份资料。',true)
    loadDocument(files[0]).catch(reportError)
  }
})
document.addEventListener('toggle',event=>{
  const el=event.target
  if(el.matches?.('.wrong-detail'))explainWrong(el)?.catch(reportError)
},true)
dialog.addEventListener('close',()=>{
  if(dialog.open)return
  resumeClock()
  releaseImport()
  stopTeaching(dialog)
  dialog.replaceChildren()
})
dialog.addEventListener('click',e=>{
  if(e.target!==dialog) return
  const b=dialog.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) closeModal()
})
document.addEventListener('keydown',quizKey)
document.addEventListener('visibilitychange',quizHidden)
window.addEventListener('pagehide',quizHidden)
state.subscribe(event=>{
  if(event==='route') route()
  if(event==='network'&&$('#storage-label')) $('#storage-label').textContent=state.offline?'离线使用中':'本地存储'
})

init().then(()=>{
  window.addEventListener('hashchange',route)
  route()
}).catch(e=>{
  main.innerHTML=empty('HardDrive','本地题库未能打开','请允许浏览器使用本地存储，退出无痕模式，或关闭同一应用的其他标签页后刷新。'+e.message,'<button class="btn primary" id="reload">重新打开</button>')
  $('#reload').onclick=()=>location.reload()
})
if (import.meta.env.PROD&&'serviceWorker' in navigator&&location.protocol!=='file:') {
  const service=navigator.serviceWorker
  const worker=new URL('./sw.js',location.href)
  worker.searchParams.set('entry',new URL(import.meta.url).pathname.split('/').pop())
  // 旧标签页也可能有一个 ready 的 worker。只有当前包安装完毕并接手页面才提示可离线。
  const updateOfflineLabel=()=>{
    state.readyOffline=service.controller?.scriptURL===worker.href
    const label=$('.setting-group .panel-head .badge')
    if(label)label.textContent=state.readyOffline?'可离线使用':'本机保存'
  }
  service.addEventListener('controllerchange',updateOfflineLabel)
  updateOfflineLabel()
  service.register(worker.href,{updateViaCache:'none'}).then(()=>service.ready)
    .then(updateOfflineLabel).catch(updateOfflineLabel)
}
