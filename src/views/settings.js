import {state,local,snapshot,callsToday,replaceData,personalSubject,getSession} from '../lib/store.js'
import {settings,configure,suggest,clearCredential,normalizeEndpoint,modelProfiles,activeProfile,addProfile,selectProfile,removeProfile,ready} from '../lib/model.js'
import {readPackage} from '../lib/validate.js'
import {dateKey} from '../lib/study.js'
import {h,heading,panelTitle,icon,badge,download,toast,confirmAction,go,modal,selectOptions,back,subjectButton} from '../lib/ui.js'

function dataPanel() {
  const {index,materials,sessions,cache}=state
  const c=index.content
  const empty=state.active==='start'
  return `<div class="cols"><div class="stack">
    <section class="panel setting-group">
      ${panelTitle('本地数据',badge(state.readyOffline?'可离线使用':'本机保存','green'))}
      <div class="setting-row"><div><h3>导出学习备份</h3><p>仅包含当前学科的题库、答题记录、计划、资料原文和已保存的辅助解读。不含 Key 及模型配置。请只分享可公开的内容。</p></div>
        <button class="btn primary sm" data-act="export" ${empty?'disabled':''}>${icon('Download',16)}导出学习备份</button></div>
      <div class="setting-row"><div><h3>导入数据</h3><p>载入学习备份，或切换教研内容包。通过校验后可预览内容，再确认是否替换。</p></div>
        <button class="btn plain sm" data-act="import">${icon('Upload',16)}导入 JSON</button></div>
      <div class="setting-row"><div><h3>清空当前学科</h3><p>清除当前学科的题库、记录、资料和解读。保留其他学科和模型配置。</p></div>
        <button class="btn plain sm text-red" data-act="reset-data" ${state.active==='start'?'disabled':''}>${icon('RotateCcw',16)}清空本学科</button></div>
    </section>
    <section class="panel setting-group">
      ${panelTitle('教研内容',badge(empty?'待导入':'已载入','blue'))}
      <div class="setting-row"><div><h3>${h(state.active==='start'?'尚未导入学科':c.subject)}</h3><p>${index.chapters.length} 章，${index.topics.length} 个知识点，${index.q.size} 道原题，${c.papers.length} 套诊断卷。</p></div>
        <button class="btn plain sm" data-act="export-content" ${empty?'disabled':''}>${icon('FileJson',16)}导出内容包</button></div>
      <p class="small">内容包只包含学科内容，适合整理题库。导入同名学科的内容包会替换该学科的学习进度，请先导出备份。</p>
    </section>
    </div>
    <aside class="stack"><section class="panel summary">
      ${panelTitle('当前学科',badge(state.subjects.length+' 个学科'))}
      ${[['练习与测评',sessions.length+' 次'],['待复习错题',state.stats.wrong.length+' 道'],['个人资料',materials.length+' 份'],['已保存解读',cache.length+' 条']].map(([key,val])=>`<div class="row"><span>${key}</span><strong>${val}</strong></div>`).join('')}
    </section>
    <section class="panel rules"><h3>${icon('ShieldCheck',18)} 数据保留在本机</h3>
      <p>直接分享应用链接不会同步进度。更换浏览器、网址或使用隐私窗口时，请通过学习备份迁移。</p>
      <p>清理站点数据可能导致记录丢失，请定期导出备份。</p></section>
    </aside></div>`
}

function modelPanel() {
  if(import.meta.env.DEV&&location.pathname==='/tests/trial.html')return '<section class="panel">临时试用中，个人模型设置只读。请从顶部退出后再编辑配置。</section>'
  const c=settings()
  return `<div class="cols"><form class="panel model-form" id="model-form" data-profile="${h(c.profile)}" autocomplete="off">
    <div class="profile-row"><label class="field"><span>个人配置</span><select id="profile-choice">${selectOptions(modelProfiles().map(p=>[p.id,p.name]),c.profile)}</select></label>
    <button type="button" class="btn plain sm" data-act="new-profile">新增配置</button>
    ${c.profile!=='default'?'<button type="button" class="icon-btn text-red" data-act="remove-profile" aria-label="删除这份配置">'+icon('Trash2',17)+'</button>':''}</div>
    <label class="field"><span>配置名称</span><input name="profileName" required value="${h(activeProfile().name)}" maxlength="32"></label>
    <div class="row"><h2>模型辅助</h2><label class="switch"><input type="checkbox" name="enabled" role="switch" aria-label="开启模型辅助" ${c.enabled?'checked':''}><i></i></label></div>
    <p class="small">开启后可识别资料、梳理知识点、评阅主观题和缺答案的题、讲解错题。有答案的客观题在本机比对。</p>
    ${c.model&&!ready({...c,enabled:true})?`<p class="warning-text">已保存模型名称，当前标签页没有可用 Key。请填写 Key${c.enabled?'':'、打开上方开关'}并保存。</p>`:c.model&&!c.enabled?'<p class="warning-text">已保存模型，当前辅助功能关闭。打开上方开关并保存后生效。</p>':''}
    <label class="field"><span>接口地址</span>
      <input type="url" required name="endpoint" placeholder="https://example.com/v1" value="${h(c.endpoint)}" maxlength="700" spellcheck="false">
      <small>填写兼容 OpenAI 的服务地址，自动补齐 /chat/completions。仅使用你信任的服务。</small>
    </label>
    <label class="field"><span>模型名称</span><input name="model" list="model-list" placeholder="选择或输入服务商提供的模型 ID" value="${h(c.model)}" maxlength="120" spellcheck="false"></label>
    <datalist id="model-list"><option value="gpt-4o-mini"></option><option value="deepseek-chat"></option><option value="qwen-plus"></option></datalist>
    <label class="field"><span>资料识别模型 <small>选填</small></span><input name="reader" placeholder="留空沿用上面的模型" value="${h(c.reader)}" maxlength="120" spellcheck="false"><small>用于识别学科并标注知识点，使用同一接口和 Key。</small></label>
    <label class="field"><span>API Key</span>
      <input type="password" name="apiKey" placeholder="${c.key?'已填写，留空保留原 Key':'输入自己的 Key，本机服务可留空'}" autocomplete="new-password" maxlength="1024" spellcheck="false"></label>
    <div class="row"><label class="check"><input type="checkbox" name="remember" ${c.remember?'checked':''}>在这台设备上记住 Key</label>
    ${c.key?'<button type="button" class="link text-red" data-act="forget">清除 Key</button>':''}</div>
    <p class="small">默认仅在当前标签页保存。勾选后 Key 将以明文留在本机浏览器，请勿在公共设备上开启。</p>
    <div class="fields two">
      <label class="field"><span>每日请求上限（次）</span><input name="limit" type="number" min="1" max="100" value="${c.limit}" required></label>
      <label class="field"><span>单次发送上限（字）</span><input name="maxChars" type="number" min="500" max="60000" value="${c.maxChars}" required></label>
    </div>
    <div aria-live="polite" hidden id="model-status"></div>
    <div class="actions"><button class="btn primary" type="submit">保存设置</button>
      <button type="button" class="btn plain" data-act="test-model">测试连接</button></div>
    </form>
    <aside class="stack">
      <section class="panel summary">${panelTitle('今日调用',badge(c.enabled?(ready(c)?'已开启':'待填写 Key'):'已关闭',ready(c)?'green':''))}
      <div class="stat-big"><b id="usage">—</b> / ${c.limit} 次</div>
      <p class="small">测试连接、失败请求和格式重试均计入次数。按本机日期重置，调用可能产生服务商费用。</p></section>
      <section class="panel rules">${panelTitle('发送哪些内容？')}
        <p>导入时可选择发送文字片段和题干来识别学科。点击知识点解析，会发送相关教案和考试重点。展开错题解题过程，还会发送原题、参考答案、上次作答和得分点。</p>
        <p>确认判分后，每次发送最多 5 道待评原题、相关学科、知识点和你的作答。主观题会一并发送已有的参考答案，评分由大模型根据语义和得分点决定。未附答案的题，答案和评分由大模型决定，结果仅供参考。</p>
        <p>报告和计划解读使用统计与周任务。重点归纳使用该份资料的文字。测试连接只发送测试提示。</p>
        <p>浏览器会直连指定地址。重复输入优先读取本地缓存。网络异常、格式不符或达到上限时保留本地结果。</p>
      </section>
      <section class="panel rules">${panelTitle('共用设备时')}<p>各配置单独保存接口、密钥和调用次数。同一浏览器内共用学习资料。需完全隔离时请使用不同浏览器用户。</p></section>
    </aside></div>`
}
export function settingsPage(tab='data',origin,key,...parts) {
  const previous=origin==='quiz'&&getSession(key)?back((getSession(key).selfStudy?'self/':'quiz/')+key,'返回作答'):
    origin==='filters'?back('practice','返回自由练习'):
    origin==='topic'&&state.index.byTopic.has(key)?back(['topic',key,...parts].join('/'),'返回知识点解析'):
    ['practice','exam'].includes(origin)?back(origin+'/import','返回资料导入'):''
  return previous+heading(tab==='model'?'模型设置':'设置',tab==='model'?'选择个人配置，接入你常用的模型服务。':'管理当前学科的本地数据和模型配置。',tab==='model'?'':subjectButton())+
    `<div class="tabs setting-tabs"><a href="#/settings/data" class="${tab==='data'?'active':''}">${icon('Database',17)}数据管理</a>
    <a href="#/settings/model" class="${tab==='model'?'active':''}">${icon('SlidersHorizontal',17)}模型设置</a></div>`+
    (tab==='model'?modelPanel():dataPanel())
}
export async function updateUsage() {
  const el=document.querySelector('#usage')
  if(el) el.textContent=await callsToday(activeProfile().id)
}
export function modelConfig(form) {
  const d=Object.fromEntries(new FormData(form))
  const old=settings()
  if(form.dataset.profile!==old.profile)throw Error('配置已切换，请重新打开设置。')
  const endpoint=normalizeEndpoint(d.endpoint)
  if(old.key&&!d.apiKey.trim()&&endpoint!==old.endpoint) throw Error('接口地址有变化，请重新填写 Key，或先清除旧 Key。')
  return {profile:old.profile,name:d.profileName,reader:d.reader,enabled:!!d.enabled,remember:!!d.remember,key:d.apiKey.trim()||old.key,model:d.model.trim(),endpoint,
    maxChars:Number(d.maxChars),limit:Number(d.limit)}
}
let testController
export function stopTest(){testController?.abort()}
export async function testModel(button) {
  const form=button.form
  if(!form.reportValidity()) return
  const el=form.querySelector('#model-status')
  el.hidden=false
  el.className='small'
  el.textContent='正在连接模型服务…'
  button.disabled=true
  testController=new AbortController()
  try {
    const cfg=modelConfig(form)
    await suggest('test',{test:'连接检查'},cfg,testController.signal)
    el.className='small text-green'
    el.textContent='连接成功，已收到格式正确的测试结果。'+(cfg.enabled?'请保存设置使更改生效。':'模型辅助尚未开启，请打开开关并保存。')
  } catch(e) {
    el.className='error-text'
    el.textContent=e.message
  } finally {
    button.disabled=false
    testController=null
    await updateUsage()
  }
}
export function changeProfile(id) {
  stopTest()
  selectProfile(id)
  state.notify('route')
}
export function newProfile() {
  const dialog=modal('新增模型配置','<form id="new-profile"><label class="field"><span>配置名称</span><input name="name" required maxlength="32" placeholder="例如，小林的模型" autofocus></label><p class="error-text" role="alert"></p></form>',
    '<button class="btn plain" data-act="close">取消</button><button class="btn primary" form="new-profile">新增配置</button>')
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    try {
      addProfile(new FormData(e.currentTarget).get('name'))
      state.notify('route')
    }catch(err){dialog.querySelector('.error-text').textContent=err.message}
  }
}
export function deleteProfile() {
  confirmAction('删除模型配置？','将清除「'+activeProfile().name+'」的配置和当前标签页中的密钥，学习记录会保留。',()=>{
    removeProfile()
    state.notify('route')
  },'确认删除',true)
}
export function saveConfig(form) {
  const cfg=modelConfig(form)
  configure(cfg)
  state.notify('route')
  toast(cfg.enabled?'模型设置已保存':'已保存设置，模型辅助仍为关闭状态')
}
export function forgetKey() {
  clearCredential()
  state.notify('route')
  toast('已清除 Key 并关闭模型辅助')
}
export function exportData(onlyContent=false) {
  const pkg=onlyContent?state.index.content:snapshot()
  const data=JSON.stringify(pkg,null,2)
  const subject=state.index.content.subject.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').trim()
  download('复习屿-'+subject+'-'+(onlyContent?'教研内容包':'学习备份')+'-'+dateKey()+'.json',data)
  toast('正在导出'+(onlyContent?'教研内容包':'学习备份'))
}
export function resetData() {
  confirmAction('清空当前学科？','将清空「'+state.index.content.subject+'」的题库、作答、计划、资料及辅助解读。其他学科会保留。此操作无法撤销，建议先导出备份。',async()=>{
    await replaceData()
    go('home')
    toast('已清空当前学科')
  },'确认清空',true)
}
export async function importData(file) {
  if(!file) return
  if(file.size>120*1024*1024) throw Error('单个学习备份不能超过 120 MB。')
  let parsed
  try {parsed=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}
  catch {throw Error('无法读取 JSON。请检查文件格式，原数据已保留。')}
  const {content,sessions,materials,plan}=readPackage(parsed)
  const contentOnly=parsed.kind==='review.content'
  const summary=`「${content.subject}」共 ${content.questions.length+(content.cards?.length||0)} 道原题、${content.papers.length} 套卷。`+
    (contentOnly?'这是教研内容包，不含个人数据。':`另有 ${sessions.length} 次答题记录、${materials.length} 份资料，${plan?'含':'不含'}学习计划。`)
  const replace=!!personalSubject(content.subject)
  const notice=replace?'将替换这门学科的题库和进度。其他学科和模型设置不变。':'将新增并打开这门学科。已有学科和模型设置不变。'
  confirmAction(contentOnly?'导入教研内容包？':'导入学习备份？',summary+'\n'+notice,async()=>{
    await replaceData(parsed)
    go('home')
    toast('已导入'+content.subject+'的'+(contentOnly?'内容包':'学习备份'))
  },replace?'确认替换':'确认导入',replace)
}
