import {printSketch} from './illustrations.js'
import {state,importMaterial,getMaterial,removeMaterial,personalSubject,subjectIndex,callsToday} from '../lib/store.js'
import {icon,h,panelTitle,empty,badge,back,modal,toast,confirmAction,go,selectOptions,timeText,closeModal} from '../lib/ui.js'
import {asParagraphs,analyze} from '../lib/analyze.js'
import {parseFile} from '../lib/files.js'
import {validatePages} from '../lib/validate.js'
import {insight} from './insight.js'
import {cacheInfo,settings,ready} from '../lib/model.js'
import {materialInput} from '../lib/insight-data.js'
import {localReading,parseTopics} from '../lib/questions.js'
import {reviewControls,answerIssue,showRows,attachReview,updateReview,handleReview} from './review-questions.js'
import {readingBatches,recognize} from '../lib/tutor.js'
import {materialKinds} from '../lib/courses.js'

let parseController,preview,origin='practice'
const $=selector=>document.querySelector(selector)
export function cancelParse() {
  preview?.sending?.abort()
  parseController?.abort()
  parseController=null
}
export function releaseImport(){
  cancelParse()
  preview=null
}
function materialLink(m,sample) {
  const type=m.past?'历年真题':materialKinds[m.kind]||'讲义'
  return `<div class="material-row"><a href="#/material/${m.id}/${origin}">
    <span class="mini-icon ${sample?'sample':''}">${icon(m.unit==='行'?'FileSpreadsheet':'FileText',20)}</span>
    <div><strong>${h(m.name)}</strong><small>${type}　${m.questionIds?.length?m.questionIds.length+' 道原题':m.pages.length+' '+m.unit}　${sample?'随内容包导入':timeText(m.createdAt)}</small></div>${icon('ChevronRight',17)}</a>
    ${sample?'':`<button class="icon-btn delete-doc" data-act="delete-doc" data-key="${m.id}" aria-label="删除${h(m.name)}">${icon('Trash2',16)}</button>`}
  </div>`
}
function importList() {
  const {index,materials}=state
  const samples=index.content.samples.map(d=>getMaterial('sample-'+d.id))
  return `<div id="import-list" hidden>
    <section>${panelTitle(state.active==='start'?'我的资料':h(index.content.subject),badge(materials.length+' 份'))}
      ${materials.length?materials.map(m=>materialLink(m,false)).join(''):`<div class="mini-empty">${icon('FolderOpen',22)}这门课还没有导入资料。</div>`}
    </section>
    ${samples.length?`<section class="samples">${panelTitle('配套资料')}${samples.map(m=>materialLink(m,true)).join('')}</section>`:''}
    </div>`
}
const hints={lesson:'讲义、课件或课堂笔记，作为知识点解析的依据。',exercise:'题库或试卷，答案可留空。只收录你确认的原题。',focus:'考纲、划重点或复习范围，用来确定复习顺序。'}
function formatHint() {
  return `<details class="format-help"><summary>查看习题格式</summary>
    <p>保留章节和题型标题，建议每题另起一行。同一行有多道题时，系统会结合题号、判断题括号和选项拆分，请在导入前核对。选项从 A 起连续编号，答案放在题后或卷末。已有答案的客观题在本机比对。主观题可附参考答案，提交时与作答一起发送，由大模型根据语义和得分点评分。未附答案的题，答案和评分由大模型决定，结果仅供参考。</p>
    <pre>题号. 【知识点：名称】原题题干
A. 原文选项  B. 原文选项
答案：原文答案（可留空）
解析：原文解析（选填）</pre>
    <p>多选答案可写 AC，判断写正确或错误，填空写原答案。大题请标注【简答题】、【计算题】或【论述题】等题型。CSV 可用「题干、A、B、C、D、答案、知识点、题型、解析」等列。</p></details>`
}
export function openImport(from='practice',pane='file',previous) {
  cancelParse()
  origin=from==='exam'?'exam':'practice'
  const exam=origin==='exam',kind=previous?.kind||(exam?'exercise':'lesson')
  const config=settings(),active=ready(config)
  const past=previous?.past??exam
  preview=null
  const dialog=modal('资料导入',`<div class="import-doc">
    ${exam?`<div class="past-note">${icon('ClipboardCheck',18)}<strong>此处导入历年试卷</strong><span>每份文件对应一套真题。</span></div>`:''}
    <div class="tabs import-tabs">
      <button data-act="file-mode" data-key="file">${icon('Upload',16)}导入文件</button>
      <button data-act="file-mode" data-key="text">${icon('PenLine',16)}粘贴文字</button>
      <button data-act="file-mode" data-key="list">${icon('FolderOpen',16)}已导入</button>
    </div>
    <div id="new-doc">
      <fieldset class="import-kinds"><legend class="sr-only">资料类型</legend>
        ${Object.entries(materialKinds).map(([k,title])=>`<label><input type="radio" name="kind" value="${k}" ${kind===k?'checked':''}><span>${icon(k==='lesson'?'BookOpen':k==='focus'?'Target':'PenLine',17)}<b>${title}</b><small>${hints[k]}</small></span></label>`).join('')}
      </fieldset>
      <div id="exercise-type" ${kind==='exercise'?'':'hidden'}>
        <div class="actions"><label class="check"><input type="radio" name="paper" value="loose" ${past?'':'checked'}>题库 / 零散题</label>
        <label class="check"><input type="radio" name="paper" value="past" ${past?'checked':''}>历年真题</label></div>
        ${formatHint()}
        ${active&&state.materials.some(m=>m.kind!=='exercise')?`<label class="check share-outline"><input type="checkbox" id="use-outline" checked>识别时参考「${h(state.index.content.subject)}」的教案与考试重点中的知识点名称</label>`:''}
      </div>
      <div id="file-area">
        <input id="document-file" type="file" accept=".pptx,.pdf,.doc,.docx,.txt,.csv" hidden>
        <button id="dropzone" data-act="select-file" class="dropzone">${printSketch('folder')}
          <strong>拖入一份资料，或<span class="text-blue">选择文件</span></strong>
          <small>PDF、Word（DOC / DOCX）、PPTX、TXT、CSV · 每份上限 30 MB</small>
        </button>
        <p class="small space">需含可复制文字。图片和扫描件请先提取文字，或<button class="link" data-act="file-mode" data-key="text">粘贴文字</button>。</p>
      </div>
      <form id="text-area" hidden>
        <label class="field"><span>资料名称</span><input name="name" placeholder="例如，大学物理期末复习" maxlength="150"></label>
        <label class="field"><span>资料正文</span><textarea rows="6" name="text" placeholder="可在开头注明学科和知识点，练习请保留题号和选项，答案可留空。" required maxlength="1500000"></textarea></label>
      </form>
      <div class="reader-consent">${active?`<label class="check"><input type="checkbox" id="use-reader" checked>使用 ${h(config.reader||config.model)} 识别学科和知识点</label><small>会将资料文字片段和题干发送至 ${h(new URL(config.endpoint).host)}。取消勾选可手动填写。</small>`:
        `${icon('ShieldCheck',17)}<p>${config.model&&!ready({...config,enabled:true})?'当前标签页没有可用 Key，仅在本机读取。':config.model?'已保存模型，模型辅助尚未开启。':'当前仅在本机读取，可手动填写学科。'}<a class="link" href="#/settings/model/${origin}">${config.model&&!ready({...config,enabled:true})?'补充配置':config.model?'去开启':'配置模型自动识别'}${icon('ChevronRight',14)}</a></p>`}</div>
      <div id="parse-result" aria-live="polite" hidden></div>
      <div id="paste-actions" class="actions" hidden><button class="btn primary" type="submit" form="text-area">下一步，核对资料${icon('ArrowRight',17)}</button></div>
    </div>${importList()}
  </div>`,'','import-dialog')
  dialog.dataset.readerConfig=JSON.stringify([config.profile,config.endpoint,config.reader||config.model,config.binding])
  dialog.querySelector('[name=kind]').closest('fieldset').onchange=()=>{
    $('#exercise-type').hidden=$('[name=kind]:checked').value!=='exercise'
  }
  if($('#use-reader')&&$('#use-outline'))$('#use-reader').onchange=()=>{
    $('.share-outline').hidden=!$('#use-reader').checked
  }
  if(previous?.data) {
    $('#text-area [name=name]').value=previous.data.name.slice(0,150)
    $('#text-area textarea').value=previous.data.pages.join('\n\n')
  }
  inputMode(pane)
}
export function inputMode(key) {
  for(const btn of document.querySelectorAll('[data-act="file-mode"]'))btn.classList.toggle('active',btn.dataset.key===key)
  $('#new-doc').hidden=key==='list'
  $('#import-list').hidden=key!=='list'
  $('#text-area').hidden=$('#paste-actions').hidden=key!=='text'
  $('#file-area').hidden=key!=='file'
  $('#parse-result').hidden=true
  if(key==='text')$('#text-area textarea').focus()
}


async function authorizeBatches(host,count,signal,config) {
  signal.throwIfAborted()
  if(count<=1)return true
  const remaining=Math.max(0,config.limit-await callsToday(config.profile))
  signal.throwIfAborted()
  if(!remaining)throw Error('已达到今日调用上限。')
  return new Promise(resolve=>{
    const panel=document.createElement('div')
    panel.className='batch-warning'
    panel.innerHTML=`<p>这份题库需要分 ${count} 次发送题干片段，今日还可调用 ${remaining} 次。${count>remaining?'只能识别前 '+remaining+' 批，其余题目可手动归类。':''}</p><div class="actions"><button class="btn plain sm" type="button">手动核对</button><button class="btn primary sm" type="button">${count>remaining?'识别前 '+remaining+' 批':'继续识别'}</button></div>`
    host.append(panel)
    panel.scrollIntoView({block:'nearest'})
    const finish=value=>{panel.remove();resolve(value)}
    signal.addEventListener('abort',()=>finish(false),{once:true})
    panel.querySelector('button').onclick=()=>finish(false)
    panel.querySelector('.primary').onclick=()=>finish(true)
  })
}

export async function loadDocument(file,paste) {
  if(parseController||!$('#parse-result')||!$('#dialog').open)return
  const controller=new AbortController()
  parseController=controller
  const {signal}=controller
  const kind=$('[name=kind]:checked').value,past=kind==='exercise'&&$('[name=paper]:checked').value==='past'
  const enabled=$('#use-reader')?.checked
  const status=$('#parse-result')
  const controls=[...document.querySelectorAll('.import-doc button,.import-doc input,.import-doc textarea')]
  controls.forEach(c=>c.disabled=true)
  status.innerHTML='<div class="row"><span></span><button class="link" data-act="cancel-parse">取消</button></div><progress aria-label="资料解析进度" value="0" max="100"></progress>'
  const message=status.querySelector('span')
  const meter=status.querySelector('progress')
  status.hidden=false
  status.scrollIntoView({block:'nearest'})
  function step(percent,label) {
    if(signal.aborted)return
    message.textContent=label+'　'+percent+'%'
    meter.value=percent
  }
  try {
    step(1,'正在读取资料')
    const data=file?await parseFile(file,step,signal,kind):validatePages({kind,name:paste.name.trim()||(past?'历年真题':materialKinds[kind])+' '+timeText(Date.now()),unit:'段',pages:asParagraphs(paste.text,kind)})
    signal.throwIfAborted()
    step(94,'正在整理原文')
    const reading=localReading(data,kind)
    let error=''
    if(enabled&&(kind!=='exercise'||reading.questions.length)) {
      try {
        const include=kind==='exercise'&&$('#use-outline')?.checked
        const config=settings()
        if($('#dialog').dataset.readerConfig!==JSON.stringify([config.profile,config.endpoint,config.reader||config.model,config.binding]))throw Error('配置已改变，未发送资料。请重新打开导入窗口。')
        reading.useOutline=!!include
        reading.readerBinding=config.binding
        const packets=readingBatches(data,kind,reading,config.maxChars,include)
        if(await authorizeBatches(status,packets.length,signal,config)) {
          await recognize(reading,packets,signal,(i,n)=>step(95+Math.floor((i-1)/n*4),'正在识别学科和知识点 '+i+' / '+n),config)
        }
      }catch(e) {
        signal.throwIfAborted()
        error=e.message+' 可以手动核对后继续。'
      }
    }
    signal.throwIfAborted()
    if(!reading.subject&&state.index.topics.length&&analyze(state.index,data.pages).length) {
      reading.subject=state.index.content.subject
    }
    for(const item of reading.questions) {
      item.originalTopic=item.topic
      item.issue=answerIssue(item)
      item.included=!item.issue
    }
    preview={...reading,error,data,kind,past,page:0}
    reviewImport()
  }catch(e) {
    if(signal.aborted) {status.hidden=true;return}
    status.innerHTML=`<div class="error-text" role="alert">${icon('CircleAlert',17)}${h(e.message||'资料读取失败，请重试。')} <button class="link" data-act="file-mode" data-key="text">改用粘贴文字</button></div>`
  }finally{
    controls.forEach(c=>c.disabled=false)
    if(parseController===controller)parseController=null
  }
}
function reviewImport() {
  const {kind,past,subject,topics,model,data,year,questions,error}=preview
  const exercise=kind==='exercise'
  const names=state.subjects
  const dialog=modal('资料导入',`<form id="import-review">
    <div class="review-meta">${badge(past?'历年真题':materialKinds[kind],'green')}<strong>${h(data.name)}</strong></div>
    <p class="small">${model?'由 '+h(model)+' 识别，请核对学科与知识点。':'请确认学科与知识点，学科同名会合并，新名称会单独建科。'}</p>
    ${error?`<p class="error-text" id="reading-error" role="status">${h(error)}</p>`:''}
    <div class="review-fields">
      <label class="field"><span>所属学科</span><input name="subject" list="subjects" placeholder="填写或选择学科" autocomplete="off" maxlength="50" value="${h(subject)}" required></label>
      ${exercise?`<label class="field"><span>年份（选填）</span><input name="year" type="number" inputmode="numeric" value="${year||''}" min="1900" max="2200"></label>`:''}
    </div>
    <datalist id="subjects">${names.map(s=>`<option value="${h(s.name)}"></option>`).join('')}</datalist>
    <small id="subject-action" aria-live="polite"></small>
    ${preview.omitted.length?`<details class="import-source skipped-lines"><summary>已略过 ${preview.omitted.length} 行卷名、考生信息或页码</summary>
      <p class="small">这些内容保留在原文中。若有误判，可点「编辑原文」，在题号后标注【简答题】等题型。</p>
      <div class="source-text pre">${h(preview.omitted.join('\n'))}</div></details>`:''}
    ${exercise?questions.length?reviewControls(preview):
      `<div class="parse-empty"><h3>没有识别出原题</h3><p>请检查题号、题干、选项和答案的格式，再编辑原文。模型不会补题。</p>${formatHint()}</div>`:
      `<label class="field"><span>知识点</span><textarea name="topics" rows="3" maxlength="10000" placeholder="用顿号或换行分隔，例如，动量守恒、动能定理" required>${h(topics.join('、'))}</textarea></label><div id="known-topics"></div>`}
    <datalist id="topic-suggestions"></datalist>
    <details class="import-source"><summary>核对原文 · ${data.pages.length} ${data.unit}</summary><div class="source-text pre">${h(data.pages.join('\n\n'))}</div></details>
    <p id="import-error" class="error-text" role="alert" hidden></p>
  </form>`,`<button class="btn plain" data-act="edit-doc">编辑原文</button><button id="save-doc" class="btn primary" type="submit" form="import-review" ${exercise&&!questions.length?'disabled':''}>确认导入</button>`,'import-dialog review-dialog')
  const form=dialog.querySelector('form')
  if(questions.length)attachReview(form,preview)
  updateBinding(form)
  form.oninput=e=>reviewInput(form,e.target)
  form.onsubmit=e=>{e.preventDefault();confirmImport(form)}
}


async function updateBinding(form) {
  const value=form.elements.subject.value.trim()
  const match=personalSubject(value)
  $('#subject-action').textContent=match?'将加入「'+match.name+'」，保留原有的 '+match.count+' 道原题和学习记录。':value?'将新建「'+value+'」，与其他学科分开保存。':'请填写学科名称。'
  const ref=preview
  if(preview.bindingKey!==match?.key) {
    // 等待另一个学科读取时也不能提交上一学科带入的答案。
    preview.bindingKey=match?.key
    preview.binding=null
    for(const item of preview.questions)if(item.reused) {
      delete item.reused
      item.rawAnswer=item.confirmedModel=''
      item.included=false
      item.issue=answerIssue(item)
    }
    if(preview.questions.length&&match&&match.key!==state.active)showRows(preview)
  }
  const index=match?match.key===state.active?state.index:await subjectIndex(match.key).catch(()=>null):null
  if(preview!==ref||!form.isConnected||form.elements.subject.value.trim()!==value)return
  const topics=index?.topics||[]
  preview.binding=index
  if(!preview.topics.length&&form.elements.topics&&!preview.customTopics) {
    const automatic=index?analyze(index,preview.data.pages).slice(0,30).map(f=>index.byTopic.get(f.topicId).name):[]
    form.elements.topics.value=automatic.join('、')
  }
  if(preview.questions.length) {
    for(const item of preview.questions) {
      if(item.originalTopic||item.customTopic)continue
      const hit=index&&analyze(index,[item.stem])[0]
      item.topic=hit?index.byTopic.get(hit.topicId).name:''
    }
    showRows(preview)
  }
  $('#topic-suggestions').innerHTML=topics.map(t=>`<option value="${h(t.name)}"></option>`).join('')
  if($('#known-topics'))$('#known-topics').innerHTML=topics.length?`<small>也可选用已有知识点</small><div>${topics.slice(0,25).map(t=>`<button type="button" data-act="use-topic" data-key="${t.id}">${h(t.name)}</button>`).join('')}</div>`:''
}
function reviewInput(form,el) {
  if(el.name==='subject')return updateBinding(form)
  if(el.name==='topics')preview.customTopics=true
  if(preview.questions.length)updateReview(preview,el)
}
export function reviewAction(act,key) {
  if(!preview)return
  if(preview.sending)return
  if(act==='edit-doc')return openImport(origin,'text',preview)
  handleReview(preview,act)
  if(act==='use-topic') {
    const field=$('#import-review [name=topics]')
    field.value=parseTopics(field.value+'、'+preview.binding.byTopic.get(key).name).join('、')
    preview.customTopics=true
  }

}
async function confirmImport(form) {
  const button=$('#save-doc'),err=$('#import-error')
  if(!preview||button.disabled||preview.sending)return
  button.disabled=true
  err.hidden=true
  const subject=form.elements.subject.value.trim()
  const year=Number(form.elements.year?.value)||null
  const topics=parseTopics(form.elements.topics?.value||'')
  const {kind,past}=preview
  const draft={...preview,subject,year,topics}
  try {
    const {material}=await importMaterial(draft)
    closeModal()
    go(origin)
    toast(subject+' · 已导入'+(material.past?'历年真题':materialKinds[kind])+(kind==='exercise'?'，收录 '+material.questionIds.length+' 道原题':'，已关联 '+topics.length+' 个知识点'))
  }catch(e) {
    button.disabled=false
    err.hidden=false
    err.textContent=e.message||'保存失败，原数据已保留。'
    err.scrollIntoView({block:'nearest'})
  }
}
export function deleteDocument(id) {
  const m=state.materials.find(d=>d.id===id)
  if(!m) return
  confirmAction('删除资料？',`将删除「${m.name}」的本地正文、分析结果和相同内容的辅助解读。原始文件、已入库的原题、诊断卷和学习记录会保留。`,async()=>{
    const {context}=await cacheInfo('material',materialInput(state.index,m)).catch(()=>({}))
    await removeMaterial(id,context)
    openImport(origin,'list')
    toast('资料已删除')
  },'删除资料',true)
}
export function materialPage(m,from) {
  origin=from==='exam'?'exam':'practice'
  const {findings}=m
  const blank=m.pages.filter(t=>!t.trim()).length
  return `${back(origin+'/materials','已导入资料')}
    <div class="page-head doc-heading"><div><h1>${h(m.name)}</h1>
    <p>${m.sample?'配套资料　':''}${m.pages.length} ${m.unit}　${m.pages.join('').replace(/\s/g,'').length.toLocaleString()} 字　${h(state.index.content.subject)}</p></div>
    <button data-act="source" data-n="0" class="btn plain">${icon('BookOpen',17)}浏览原文</button></div>
    ${blank?`<div class="notice">${icon('Info')}有 ${blank} ${m.unit}未提取到文字，已保留原位置。</div>`:''}
    <div class="cols"><section class="panel finding-list">${panelTitle('考察重点',badge(findings.length+' 个知识点','blue'))}
      ${findings.length?findings.map((f,i)=>{
        const t=state.index.byTopic.get(f.topicId)
        return `<article class="finding">
          <div class="row"><div class="flex"><span class="rank">${i+1}</span><h3>${h(t.name)}</h3></div>
          <div class="actions"><button class="link" data-act="explain-topic" data-key="${t.id}">知识点解析</button>
          ${state.index.groups.get(t.id).length?`<button class="mini-btn" data-act="topic" data-key="${t.id}">去练习${icon('ChevronRight',14)}</button>`:''}</div></div>
          <small>第 ${t.ci+1} 章　关键词 ${f.count} 次　标题命中 ${f.titles} 次　章节权重 × ${t.weight}</small>
          <p class="quote">${h(f.quote)}</p>
          <div class="source-links"><small>来源</small>
          ${f.refs.slice(0,5).map(r=>`<button data-act="source" data-key="${t.id}" data-n="${r.n}">第 ${r.n+1} ${m.unit}</button>`).join('')}
          ${f.refs.length>5?`<button data-act="source" data-key="${t.id}" data-n="${f.refs[0].n}">查看全部 ${f.refs.length} 处</button>`:''}
          </div>
        </article>`
      }).join(''):empty('Search','没有匹配到当前学科的知识点','已保留原文。可以检查课程是否一致，或手动选择要练习的知识点。','<a class="btn soft" href="#/practice">自选知识点</a>')}
    </section>
    <aside class="stack">
      ${m.topicIds?.length?`<section class="panel linked-topics">${panelTitle('关联知识点')}${m.topicIds.map(key=>`<button class="link" data-act="explain-topic" data-key="${key}">${h(state.index.byTopic.get(key).name)}${icon('ChevronRight',15)}</button>`).join('')}</section>`:''}
      <section class="panel rules">${panelTitle('阅读提示')}
      <p>排序依据是关键词频率、标题命中、出现位置数量与章节权重。点击来源可核对原文。</p>
      <p>“去练习”会打开题库中对应知识点的题目。</p>
      </section>
      ${findings.length?insight('material',materialInput(state.index,m)):''}
    </aside></div>`
}
export function highlight(text,terms) {
  const keys=terms.filter(Boolean).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))
  if(!keys.length) return h(text)
  const re=new RegExp('('+keys.join('|')+')','giu')
  return text.split(re).map((part,i)=>i%2?'<mark>'+h(part)+'</mark>':h(part)).join('')
}
export function sourceDialog(m,n,key) {
  const t=state.index.byTopic.get(key)
  const found=m.findings.find(f=>f.topicId===key)
  const pages=found?found.refs.map(v=>v.n):m.pages.map((_,i)=>i)
  const i=pages.indexOf(n)
  if(i===-1) return
  const opts=pages.map(j=>[j,`第 ${j+1} ${m.unit}`])
  modal(t?'来源 · '+t.name:'浏览原文',`<small>${h(m.name)}</small><div class="source-text pre">${highlight(m.pages[n]||'此处未提取到文字。',t?[t.name,...t.keywords]:[])}</div>`,
    `<button class="btn plain sm" data-act="source" data-key="${h(key)}" data-n="${pages[i-1]}" ${i===0?'disabled':''}>${icon('ChevronLeft',15)}上一处</button>
    <select aria-label="来源位置" id="source-select" data-key="${h(key)}">${selectOptions(opts,n)}</select>
    <button class="btn plain sm" data-act="source" data-key="${h(key)}" data-n="${pages[i+1]}" ${i===pages.length-1?'disabled':''}>下一处${icon('ChevronRight',15)}</button>`,'source-dialog')
}
