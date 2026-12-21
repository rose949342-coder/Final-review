import {modelNotice,usableCard} from '../lib/items.js'
import {h,icon,selectOptions} from '../lib/ui.js'
import {answerFor,canSuggest,forStudy,fallbackTopic,applyAnswerKey,questionKey,correctQuestion,correctionKinds,questionKind} from '../lib/questions.js'
import {answerBatches,candidates,adoptSuggestion,matchingAnswers} from '../lib/answers.js'
import {suggestAnswers,readingBatches,recognize} from '../lib/tutor.js'
import {untagged} from '../lib/reading.js'
import {ready,settings} from '../lib/model.js'
import {callsToday} from '../lib/store.js'

const $=selector=>document.querySelector(selector)
const pageSize=10
export function answerIssue(row) {
  try {answerFor(row);return ''}catch(e){return e.message}
}
const retained=q=>forStudy(q)&&usableCard(q)
const problem=q=>!q.excluded&&!!(q.note||q.issue&&!retained(q))
const filters={any:()=>true,ignored:q=>q.excluded,suggested:q=>!!q.suggestion,selected:q=>q.included,study:retained,problem,untagged}
const scopeOptions=[['sample','先试 20 道'],['choice','全部选择和判断'],['all','全部可补题目']]
function tagControls(preview,config) {
  if(!preview.readerBinding||!ready(config))return ''
  return `<div class="tag-retry">
    <div class="actions"><button type="button" class="link" data-review="unmarked"></button>
      <button type="button" class="btn soft sm" data-review="retag">只识别未标注题</button>
      <button type="button" class="btn plain sm" data-review="cancel" hidden>停止识别</button></div>
    <small id="tag-budget"></small>
    <p id="tag-status" class="small" role="status"></p>
  </div>`
}
function tagPlan(preview,config) {
  const subject=$('#import-review [name=subject]').value.trim()
  const reading={...preview,subject}
  const packets=readingBatches(null,'exercise',reading,config.maxChars,preview.useOutline,true)
  return {packets,reading}
}
function updateTags(preview) {
  const box=$('.tag-retry')
  const missing=preview.questions.filter(untagged).length
  const total=preview.questions.filter(q=>!q.excluded).length
  $('#tag-summary').textContent=`已标注 ${total-missing} / ${total} 道题的知识点。`
  if(!box||preview.sending)return
  const config=settings()
  const budget=$('#tag-budget')
  const action=$('[data-review=retag]')
  box.hidden=!missing&&!$('#tag-status').textContent
  box.querySelector('.actions').hidden=!missing
  budget.hidden=!missing
  if(!missing)return
  $('[data-review=unmarked]').textContent=missing+' 道待标注'
  action.disabled=true
  try {
    if(!ready(config)||config.binding!==preview.readerBinding)throw Error('模型配置发生变化，重新打开导入后可继续识别。')
    const {packets}=tagPlan(preview,config)
    budget.textContent=`仅将未标注题的题干片段和相关知识点名称发送到 ${new URL(config.endpoint).host}，预计 ${packets.length} 次请求。`
    action.disabled=false
  }catch(e){budget.textContent=e.message}
}
function pendingRequest(preview,stop) {
  const controller=new AbortController()
  preview.sending=controller
  const controls=Array.from(document.querySelectorAll('#import-review input,#import-review select,#import-review textarea,#import-review button,[data-act=edit-doc],#save-doc')).filter(c=>!c.disabled&&c!==stop)
  controls.forEach(c=>c.disabled=true)
  stop.hidden=false
  return {signal:controller.signal,release(){
    preview.sending=null
    if(!stop.isConnected)return false
    controls.forEach(c=>c.disabled=false)
    stop.hidden=true
    return true
  }}
}
async function retryTags(preview) {
  const status=$('#tag-status')
  const config=settings()
  if(!ready(config)||config.binding!==preview.readerBinding){status.textContent='配置已变化，请重新打开导入。';return}
  const {signal,release}=pendingRequest(preview,$('.tag-retry [data-review=cancel]'))
  const start=preview.questions.filter(untagged).length
  try {
    const {packets,reading}=tagPlan(preview,config)
    if(!reading.subject)throw Error('请先确认学科。')
    const remain=config.limit-await callsToday(config.profile)
    signal.throwIfAborted()
    if(remain<packets.length)throw Error('今日还可请求 '+Math.max(0,remain)+' 次，可手动核对后继续。')
    await recognize(reading,packets,signal,(i,total)=>{
      status.textContent=`正在识别缺失项 ${i} / ${total}…`
    },config)
    preview.model=reading.model
    const left=preview.questions.filter(untagged).length
    status.textContent=`本次补充 ${start-left} 道题的知识点。`+(left?'其余题目可手动核对。':'')
    if(!left&&$('#reading-error'))$('#reading-error').hidden=true
  }catch(e){
    status.textContent=signal.aborted?'已停止，保留已收到的标注。':e.message
  }finally{
    if(release()) {
      const filter=$('#review-mode')
      if(filter.value==='untagged'&&!preview.questions.some(untagged))filter.value='any'
      showRows(preview)
    }
  }
}

function answerTool(config) {
  if(!ready(config))return ''
  return `<details class="key-sheet answer-tool"><summary>用模型获取参考答案</summary>
    <p>仅把所选范围里缺少答案的选择、判断和填空原题发送到 ${h(new URL(config.endpoint).host)}。已有答案和本轮待确认的题会跳过，重题只请求一次，主观题及题面异常的题不发送。</p>
    <div class="actions"><select id="suggest-scope" aria-label="获取参考答案范围">${selectOptions(scopeOptions,'sample')}</select>
      <button type="button" class="btn primary sm" data-review="suggest">获取参考答案</button>
      <button type="button" class="btn plain sm" data-review="cancel" hidden>停止获取</button></div>
    <small id="suggest-estimate"></small>
    <small id="suggest-status" role="status"></small>
    <p>模型可能答错。展开原题核对后再采用，未采用的建议不参与判分。</p>
    </details>`
}
export function reviewControls(preview) {
  const {questions:rows,past}=preview
  const config=settings()
  preview.modelBinding=config.binding
  preview.keepCards=true
  const chapters=[...new Set(rows.map(q=>q.chapter).filter(Boolean))]
  // 自动识别结果固定在本轮导入的初始状态，手填答案时筛选器不会来回跳动。
  for(const row of rows)row.autoKind=automaticKind(row)
  const types=reviewTypes(rows)
  return `<div class="line-title"><h3>核对原题</h3><span id="check-summary" role="status"></span></div>
    <p class="small"><span id="tag-summary"></span>需要文字作答可改为「简答题」，卷名等内容选「非题目」。</p>
    ${tagControls(preview,config)}
    <div class="study-choice" hidden>
      <label class="check"><input type="checkbox" id="keep-cards" ${preview.keepCards?'checked':''}>保留未附答案的题和主观题，可自测、练习和组卷</label>
      <small id="card-summary"></small><small>${modelNotice}提交判分时才发送作答，主观题会附上已有的参考答案。</small>
    </div>
    <button class="flag-issues" type="button" data-review="issues" hidden>${icon('CircleAlert',15)}<span></span></button>
    ${past?'<button type="button" class="link" data-review="reuse" hidden></button>':''}
    ${answerTool(config)}
    <details class="key-sheet bulk-key"><summary>按题号批量补答案</summary>
      <label class="field"><span>粘贴参考答案</span><textarea rows="3" maxlength="120000" id="answer-sheet" placeholder="1.A  2.BC  3.正确  4.填写答案"></textarea></label>
      <p class="small">按当前章节和题型筛选范围的原题号匹配。已有答案、重复题号和无法判分的题目会跳过。</p>
      <div class="actions"><button class="btn soft sm" data-act="apply-key" type="button">补齐空白答案</button><small role="status" id="key-status"></small></div></details>
    <div class="bulk-topic"><input aria-label="统一知识点" list="topic-suggestions" maxlength="80" id="fill-topic" placeholder="为未标注的题目填写知识点"><button type="button" class="btn plain sm" data-act="fill-topics">填入空白项</button></div>
    <div class="review-filter" id="review-filters">
      ${chapters.length>1?`<select id="review-section" aria-label="筛选原题章节">${selectOptions([['','全部章节'],...chapters.map(s=>[s,s])],'')}</select>`:''}
      <select id="review-kind" aria-label="筛选原题题型" ${types.length<=1?'hidden':''}>${typeOptions(types)}</select>
      <select id="review-mode" aria-label="核对状态">${selectOptions([['any','全部原题'],['selected','已核对答案'],['suggested','待确认建议'],['study','未附答案或主观题'],['untagged','知识点待标注'],['problem','需核对'],['ignored','已忽略']],'any')}</select>
    </div>
    <div id="suggest-note" hidden></div><div id="check-rows"></div>`
}
function automaticKind(row) {
  const kind=questionKind(row)
  if(row.type&&/[\u3400-\u9fff]/.test(row.type))return row.type
  if(kind==='self')return '简答题'
  if(!row.issue)return correctionKinds[answerFor(row).type]
  if(kind==='choice')return '选择题'
  return correctionKinds[kind]||'待核对'
}
const kindName=row=>correctionKinds[row.mode]||row.autoKind
const reviewTypes=rows=>[...new Set(rows.map(kindName))]
const typeOptions=types=>selectOptions([['','全部题型'],...types.map(s=>[s,s])],'')
function kindPicker(q) {
  const choices=[['auto','自动 · '+q.autoKind],...Object.entries(correctionKinds)]
  return `<div class="original-meta"><span>${h(q.chapter)}</span>
    <label>题型<select name="question-mode" aria-label="第 ${q.number} 题题型">${selectOptions(choices,q.mode||'auto')}</select></label>
  </div>`
}
function reviewQuestion(q,i) {
  const head=`<div class="import-question${q.excluded?' excluded':''}" data-i="${i}">${kindPicker(q)}`
  if(q.excluded)return `${head}<div class="skipped-row"><span>${q.number}. ${h(q.stem)}</span><small>已忽略，重新选择题型即可恢复。</small></div></div>`
  return `${head}
    <div class="original-line"><input type="checkbox" aria-label="导入第 ${q.number} 题" name="included" ${q.included?'checked':''} ${q.issue?'disabled':''}>
    <details ${q.suggestion?'open':''}><summary>${q.number}. ${h(q.stem||'未读到题干')}</summary>
    ${q.options.length?`<ol type="A">${q.options.map(s=>`<li>${h(s)}</li>`).join('')}</ol>`:''}
    ${q.explanation?`<p class="small pre">${h(q.explanation)}</p>`:''}
    </details></div>
    <div class="question-fields${q.selfOnly?' written-fields':''}">
      <label><span>知识点</span><input name="topic" list="topic-suggestions" maxlength="80" placeholder="${h(fallbackTopic(q))}" value="${h(q.topic)}"></label>
      ${q.selfOnly?`<label class="written-key"><span>参考答案（选填）</span><textarea name="answer" maxlength="15000" rows="2" placeholder="可留空，练习时自行作答">${h(q.rawAnswer)}</textarea></label>`:
        q.problem?'':`<label>答案<input name="answer" maxlength="10000" placeholder="待补充" value="${h(q.rawAnswer)}"></label>`}
    </div>
    ${q.note?`<small class="warning-text">${h(q.note)}</small>`:''}
    ${q.suggestion?`<div class="candidate-answer"><span>模型建议　<b>${h(q.suggestion)}</b></span>
      <button type="button" data-review="adopt" class="link">采用</button>
      <button type="button" data-review="discard" class="link">忽略</button></div>`:''}
    ${q.reused?'<small class="reused-answer">已沿用本学科原题答案</small>':''}
    ${q.confirmedModel?'<small class="accepted-model">已采用模型参考答案</small>':''}
    <small class="error-text" ${q.issue&&!q.suggestion?'':'hidden'}></small></div>`
}
function sectionMatches(q) {
  const section=$('#review-section')?.value,type=$('#review-kind')?.value
  return (!section||q.chapter===section)&&(!type||kindName(q)===type)
}
function filtered(preview) {
  const section=$('#review-section')?.value,type=$('#review-kind')?.value
  const include=filters[$('#review-mode').value]
  return preview.questions.flatMap((q,i)=>(!section||q.chapter===section)&&(!type||kindName(q)===type)&&include(q)?[i]:[])
}
function showIssue(row,box,keep) {
  if(row.excluded)return
  const msg=box.querySelector('.error-text')
  msg.hidden=!row.issue||!!row.suggestion
  const card=retained(row)
  const boxInput=box.querySelector('[name=included]')
  if(card) {
    boxInput.disabled=!keep
    boxInput.checked=!!keep&&!row.skipStudy
  }
  msg.classList.toggle('self-text',card)
  msg.textContent=card?(row.selfOnly?'文字作答':'未附答案')+(keep&&!row.skipStudy?(row.rawAnswer.trim()?' · 模型参照原文按得分点评分':' · 作答后由模型判分'):' · 暂不导入'):row.issue?(row.note||row.issue)+'，此题暂不导入。':''
}
function updateSummary(preview) {
  const rows=preview.questions.filter(q=>!q.excluded)
  const ignored=preview.questions.length-rows.length
  const warnings=rows.filter(problem).length
  const flag=$('[data-review=issues]')
  flag.hidden=!warnings
  flag.querySelector('span').textContent=warnings+' 道题的选项或原文需要核对，点击查看'
  $('.bulk-key').hidden=!rows.some(q=>!q.rawAnswer)&&!$('#answer-sheet').value
  const count=rows.filter(q=>q.included).length
  const scored=new Set(rows.filter(q=>q.included).map(questionKey))
  const available=rows.filter(retained)
  $('.study-choice').hidden=!available.length
  const extras=available.filter(q=>!q.skipStudy&&!scored.has(questionKey(q)))
  const cards=new Set(extras.map(questionKey)).size
  const selected=count+(preview.keepCards?extras.length:0)
  const unique=scored.size+(preview.keepCards?cards:0)
  const pending=rows.filter(q=>q.suggestion).length
  $('#check-summary').textContent=`选中 ${selected} / ${rows.length} 道原题`+(selected>unique?'，去重后 '+unique+' 道':'')+(pending?'，'+pending+' 道建议待确认':'')+(ignored?'，已忽略 '+ignored+' 项':'')
  updateTags(preview)
  const reuse=$('[data-review=reuse]')
  if(reuse) {
    const matches=matchingAnswers(rows,preview.binding?.content.questions)
    reuse.hidden=!matches.length
    reuse.textContent=`沿用本学科 ${matches.length} 道相同原题的已核对答案`
  }
  const note=$('#card-summary')
  if(note)note.textContent=(preview.keepCards?'已保留 ':'可保留 ')+cards+' 道。主观题可以获得部分分。'
  $('#save-doc').disabled=!!preview.sending||!count&&!(preview.keepCards&&cards)
  const tool=$('#suggest-note')
  tool.hidden=!pending
  const shown=$('#check-rows').querySelectorAll('.candidate-answer').length
  tool.innerHTML=`<div class="actions">${pending} 道建议尚未采用。<button type="button" class="link" data-review="pending">只看待确认</button>${shown?`<button type="button" class="btn soft sm" data-review="adopt-visible">采用本页 ${shown} 道建议</button>`:''}</div>`
  if($('#suggest-scope')&&!preview.sending) {
    $('.answer-tool').hidden=!pending&&!rows.some(canSuggest)&&!$('#suggest-status').textContent
    updateEstimate(preview)
  }
}
export function showRows(preview) {
  const ids=filtered(preview)
  const pages=Math.ceil(ids.length/pageSize)
  preview.page=Math.max(0,Math.min(preview.page,pages-1))
  const page=preview.page,start=page*pageSize
  $('#check-rows').innerHTML=ids.slice(start,start+pageSize).map(i=>reviewQuestion(preview.questions[i],i)).join('')+
    (pages>1?`<div class="actions check-pages"><button class="btn plain sm" type="button" data-act="check-prev" ${page===0?'disabled':''}>上一页</button><span>${page+1} / ${pages}</span><button class="btn plain sm" type="button" data-act="check-next" ${page+1===pages?'disabled':''}>下一页</button></div>`:'')+
    (ids.length?'':'<p class="small no-rows">当前筛选下没有题目。可切换到「全部原题」继续查看。</p>')
  for(const box of document.querySelectorAll('.import-question'))showIssue(preview.questions[+box.dataset.i],box,preview.keepCards)
  updateSummary(preview)
}
function applyFilter(preview,mode) {
  if(mode) {
    $('#review-mode').value=mode
    for(const el of document.querySelectorAll('#review-section,#review-kind'))el.value=''
  }
  preview.page=0
  showRows(preview)
}
function plan(preview,config) {
  const subject=$('#import-review [name=subject]').value.trim()
  const items=candidates(preview.questions,$('#suggest-scope').value,preview.binding?.content.questions)
  return {subject,items,...answerBatches(subject,items,config.maxChars)}
}
function updateEstimate(preview) {
  const el=$('#suggest-estimate')
  const config=settings()
  const {packets,items,skipped}=plan(preview,config)
  el.textContent=`本次将发送 ${items.length-skipped.length} 道待补原题，预计 ${packets.length} 次请求。${skipped.length?'超过单次字数上限的 '+skipped.length+' 道将跳过。':''}`
  $('[data-review=suggest]').disabled=!packets.length||!ready(config)||config.binding!==preview.modelBinding
}
async function requestAnswers(preview) {
  const config=settings(),status=$('#suggest-status')
  if(preview.sending)return
  const {packets,subject}=plan(preview,config)
  if(!subject){status.textContent='请先填写学科。';return}
  if(!ready(config)||config.binding!==preview.modelBinding){status.textContent='配置已变化，请重新打开导入。';return}
  const {signal,release}=pendingRequest(preview,$('.answer-tool [data-review=cancel]'))
  status.textContent='正在核对今日调用次数…'
  try {
    const remain=config.limit-await callsToday(config.profile)
    signal.throwIfAborted()
    if(remain<packets.length)throw Error('今日还可请求 '+Math.max(0,remain)+' 次，请选择较少的题目。')
    const requested=packets.reduce((sum,p)=>sum+p.questions.length,0)
    const n=await suggestAnswers(preview.questions,packets,config,signal,(i,total,n)=>{
      status.textContent=`正在获取第 ${i} / ${total} 批，已收到 ${n} 道建议…`
    })
    status.textContent=n?'收到 '+n+' 道建议，请逐题核对后采用。'+(n<requested?'其余 '+(requested-n)+' 道暂未返回可用答案。':''):'没有收到可用建议。请核对资料或手动填写。'
  } catch(e) {
    status.textContent=signal.aborted?'已停止，已收到的建议可继续核对。':e.message
  }finally{
    if(release()) {
      if(preview.questions.some(q=>q.suggestion))applyFilter(preview,'suggested')
      else showRows(preview)
    }
  }
}
export function attachReview(form,preview) {
  form.addEventListener('click',e=>{
    const target=e.target.closest('[data-review]')
    if(!target)return
    e.preventDefault()
    const action=target.dataset.review
    if(action==='cancel')return preview.sending?.abort()
    if(preview.sending)return
    if(action==='reuse'&&preview.past) {
      for(const {row,raw,model,id} of matchingAnswers(preview.questions,preview.binding?.content.questions)) {
        row.reused=id
        row.rawAnswer=raw
        row.confirmedModel=model?raw:''
        row.included=true
        row.issue=''
      }
      return applyFilter(preview,'selected')
    }
    if(action==='retag')return void retryTags(preview)
    if(action==='unmarked'){applyFilter(preview,'untagged');$('#review-filters').scrollIntoView({block:'nearest'});return}
    if(action==='suggest')return void requestAnswers(preview)
    if(['pending','issues'].includes(action)){
      applyFilter(preview,action==='pending'?'suggested':'problem')
      $('#review-filters').scrollIntoView({block:'nearest'})
      return
    }
    const box=target.closest('.import-question')
    if(action==='adopt-visible') {
      for(const row of form.querySelectorAll('.import-question'))adoptSuggestion(preview.questions[+row.dataset.i])
    } else if(box) {
      const row=preview.questions[+box.dataset.i]
      if(action==='adopt')adoptSuggestion(row)
      if(action==='discard'){row.suggestion='';row.dismissed=true}
    }
    if($('#review-mode').value==='suggested'&&!preview.questions.some(q=>q.suggestion))$('#review-mode').value='any'
    showRows(preview)
  })
}
function changeType(preview,box,mode) {
  const i=+box.dataset.i
  const row=preview.questions[i]
  correctQuestion(row,mode)
  const types=reviewTypes(preview.questions)
  const picker=$('#review-kind')
  const prior=picker.value
  picker.innerHTML=typeOptions(types)
  picker.hidden=types.length<=1
  if(prior===kindName(row)&&!picker.hidden)picker.value=prior
  if(!filters[$('#review-mode').value](row))$('#review-mode').value='any'
  const index=filtered(preview).indexOf(i)
  if(index>=0)preview.page=Math.floor(index/pageSize)
  showRows(preview)
  $('#check-rows [data-i="'+i+'"] [name=question-mode]')?.focus({preventScroll:true})
}
export function updateReview(preview,el) {
  if(el.id==='keep-cards'){preview.keepCards=el.checked;showRows(preview);return}
  if(el.closest('.review-filter'))return applyFilter(preview)
  if(el.id==='suggest-scope'){
    $('#suggest-status').textContent=''
    return updateEstimate(preview)
  }
  const box=el.closest('.import-question')
  if(!box)return
  const row=preview.questions[+box.dataset.i]
  if(el.name==='question-mode')return changeType(preview,box,el.value)
  if(el.name==='topic'){row.topic=el.value;row.customTopic=true;updateTags(preview)}
  if(el.name==='included') {
    if(retained(row))row.skipStudy=!el.checked
    else row.included=el.checked
    showIssue(row,box,preview.keepCards)
  }
  if(el.name==='answer') {
    delete row.reused
    box.querySelector('.reused-answer')?.remove()
    delete row.skipStudy
    row.rawAnswer=el.value
    row.dismissed=false
    row.suggestion=row.confirmedModel=''
    box.querySelector('.candidate-answer')?.remove()
    box.querySelector('.accepted-model')?.remove()
    row.issue=answerIssue(row)
    const include=box.querySelector('[name=included]')
    include.disabled=!!row.issue
    include.checked=row.included=!row.issue
    showIssue(row,box,preview.keepCards)
  }
  if(el.name!=='topic')updateSummary(preview)
}
export function handleReview(preview,act) {
  if(act==='apply-key') {
    const list=preview.questions.filter(sectionMatches)
    const added=applyAnswerKey(list,$('#answer-sheet').value)
    for(const q of list)if(q.rawAnswer)q.suggestion=''
    $('#key-status').textContent=added?'已补齐 '+added+' 道题的参考答案。':'没有匹配到可补齐的题，请检查题号和答案。'
    showRows(preview)
  }
  if(act==='check-prev'||act==='check-next') {
    preview.page+=act==='check-prev'?-1:1
    showRows(preview)
    $('#review-filters').scrollIntoView({block:'start'})
  }
  if(act==='fill-topics') {
    const value=$('#fill-topic').value.trim()
    if(!value)return $('#fill-topic').focus()
    for(const q of preview.questions)if(!q.excluded&&!q.topic.trim()){q.topic=value;q.customTopic=true}
    showRows(preview)
  }
}
