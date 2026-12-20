import {
  ArrowLeft, ArrowRight, Award, BookCheck, BookMarked, BookOpen, Bookmark, BookmarkCheck,
  CalendarCheck, CalendarDays, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, CircleAlert,
  CircleCheck, CircleX, ClipboardCheck, Database, Download, FileJson, FileSearch, FileSpreadsheet,
  FileText, FolderOpen, HardDrive, History, House, Info, LayoutGrid, LockKeyhole,
  NotebookPen, Pause, PenLine, Play, Radar, RefreshCw, RotateCcw, Search,
  Settings, ShieldCheck, SlidersHorizontal, Target, Timer, Trash2, Upload, X
} from 'lucide'
import {pad,types,difficulties} from './study.js'
import mark from '../assets/isle.svg?inline'
import {state} from './store.js'
import {printSketch} from '../views/illustrations.js'
const paths={
  ArrowLeft, ArrowRight, Award, BookCheck, BookMarked, BookOpen, Bookmark, BookmarkCheck,
  CalendarCheck, CalendarDays, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, CircleAlert,
  CircleCheck, CircleX, ClipboardCheck, Database, Download, FileJson, FileSearch, FileSpreadsheet,
  FileText, FolderOpen, HardDrive, History, House, Info, LayoutGrid, LockKeyhole,
  NotebookPen, Pause, PenLine, Play, Radar, RefreshCw, RotateCcw, Search,
  Settings, ShieldCheck, SlidersHorizontal, Target, Timer, Trash2, Upload, X
}
const markup=new Map()

export function h(value) {
  return String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
}
export function icon(name,size=18,extra='') {
  let inner=markup.get(name)
  if(!inner){
    inner=paths[name].map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([k,v])=>`${k}="${v}"`).join(' ')}/>`).join('')
    markup.set(name,inner)
  }
  return `<svg class="ico ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`
}
export function duration(ms) {
  const sec=Math.floor(ms/1000)
  return (sec>=3600?pad(Math.floor(sec/3600))+':':'')+pad(Math.floor(sec/60)%60)+':'+pad(sec%60)
}
export const shortDate=key=>key.slice(5).replace('-','/')
export function timeText(ms) {
  const d=new Date(ms)
  return `${d.getMonth()+1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const minutesText=m=>m>=60?Math.floor(m/60)+' 小时'+(m%60?' '+m%60+' 分钟':''):m+' 分钟'
export function bar(percent,tone='') {
  return `<div class="track ${tone}" role="progressbar" aria-label="进度" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i></div>`
}
export const badge=(label,tone='')=>`<span class="badge ${tone}">${h(label)}</span>`
export function qTags(q,t) {
  return `<div class="tags">${badge(types[q.type],'blue')}${badge(difficulties[q.difficulty])}<span>${h(t.name)}</span>${q.year?`<span>${q.year} 年</span>`:''}</div>`
}
export function empty(name,title,note,cta='') {
  const art=({CalendarCheck:'calendar',BookCheck:'notebook',Award:'notebook',History:'notebook'})[name]
  return `<div class="empty">${art?printSketch(art):`<span class="empty-icon">${icon(name,31)}</span>`}<h3>${h(title)}</h3><p>${h(note)}</p>${cta}</div>`
}
export const back=(href,label)=>`<a class="back" href="#/${href}">${icon('ChevronLeft',17)}${h(label)}</a>`
export function heading(title,subtitle='',right='') {
  return `<div class="page-head"><div><h1>${h(title)}</h1>${subtitle?`<p>${h(subtitle)}</p>`:''}</div>${right}</div>`
}
export const panelTitle=(title,more='')=>`<div class="panel-head"><h2>${h(title)}</h2>${more}</div>`
export const moreLink=(title,href)=>`<a href="#/${href}" class="more">${h(title)}${icon('ChevronRight',15)}</a>`
export const selectOptions=(pairs,selected)=>pairs.map(([v,label])=>`<option value="${h(v)}" ${String(v)===String(selected)?'selected':''}>${h(label)}</option>`).join('')
export function subjectButton(hero=false) {
  const c=state.index.content
  return `<button class="subject ${hero?'hero-subject':''}" data-act="subject" aria-haspopup="dialog">${icon('BookOpen',17)}<span>${h(c.subject)}</span>${icon('ChevronDown',15)}</button>`
}
export function studyTools() {
  return `<div class="study-tools"><button class="btn plain import-trigger" data-act="import-material" aria-haspopup="dialog">${icon('Upload',16)}资料导入</button>${subjectButton()}</div>`
}
export const nav=[
  ['home','学习首页','House'],['practice','自由练习','PenLine'],['exam','诊断测评','ClipboardCheck'],
  ['plan','学习计划','CalendarDays'],['mistakes','错题本','BookMarked'],['settings/model','模型设置','SlidersHorizontal']
]
export function header(active) {
  const navLinks=nav.map(([key,label,glyph])=>`<a href="#/${key}" ${key===active?'aria-current="page"':''}>${icon(glyph,20)}<span>${label}</span></a>`).join('')
  return `<div class="header-inner wrap"><a class="brand" href="#/cover" title="返回海岛封面" aria-label="复习屿，返回封面"><img width="40" height="38" alt="" src="${mark}">复习屿</a>
    <nav aria-label="学习导航">${navLinks}</nav>
    <a class="to-cover" href="#/cover" aria-label="返回海岛封面">
      <svg viewBox="0 0 190 84" fill="none" aria-hidden="true" stroke="currentColor" stroke-linecap="round">
        <path d="M127 8q4-1 7 3 2-5 7-5m-30 17q3-1 6 2 1-4 5-4M13 51l17-3 19 2 29-1m28 0 11-2 42 1 7-2m-6 5h20M53 54h24m31-2 20 2h19M7 56h14m16-2h6m93 7h33M25 61l26-1 26 2m34-3 8 1 9-1m-86 8h10m7 0 8-1m51 3h13m-62 6h12m3-5h11m-7-5h16m-17-4h14m-10-3 11-1" stroke-width="1.2"/>
        <path d="M92 12v40m-2-34Q78 30 77 47l13-1zm5 1 10 27-10 1Z" fill="currentColor"/>
        <path d="m74 51 34-1-4 4H79Z" fill="currentColor" stroke-width=".6"/>
        <path d="m92 13 9 1-9 3Z" fill="var(--seal)" stroke="none"/>
      </svg><span>返回封面</span></a>
    <div class="header-right">
      <a class="local-link" href="#/settings/data" aria-label="本地数据、导入与导出" title="本地数据、导入与导出">${icon('HardDrive',17)}<span id="storage-label">${state.offline?'离线使用中':'本地存储'}</span><i></i></a>
      <span class="separator"></span><a href="#/settings" aria-label="设置" title="设置" class="icon-btn ${active==='settings'?'current':''}">${icon('Settings',21)}</a>
    </div></div>`
}
let toastTimer
export function toast(text,error=false) {
  const root=document.querySelector('#messages')
  root.className=error?'visible error':'visible'
  root.innerHTML=icon(error?'CircleAlert':'CircleCheck',18)+`<span>${h(text)}</span>`
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>root.className='',error?5600:2700)
}
export function modal(title,body,footer='',className='') {
  const dialog=document.querySelector('#dialog')
  dialog.className=className
  dialog.innerHTML=`<div class="dialog-title"><h2 id="dialog-title">${h(title)}</h2>
    <button class="icon-btn" data-act="close" aria-label="关闭">${icon('X',20)}</button></div>
    <div class="dialog-content">${body}</div>${footer?`<div class="dialog-footer">${footer}</div>`:''}`
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  dialog.querySelector('.dialog-content').scrollTop=0
  return dialog
}
export const closeModal=()=>document.querySelector('#dialog').close()
export function confirmAction(title,note,action,label,destructive=false) {
  const dialog=modal(title,`<p class="explain">${h(note)}</p>`,
    `<button class="btn plain" data-act="close">取消</button><button class="btn ${destructive?'danger':'primary'}" id="accept">${h(label)}</button>`)
  dialog.querySelector('#accept').addEventListener('click',async e=>{
    const button=e.currentTarget
    button.disabled=true
    try { await action(); if(dialog.contains(button)) closeModal() }
    catch(err){closeModal();toast(err.message,true)}
  },{once:true})
}
export function download(name,data,type='application/json') {
  const url=URL.createObjectURL(new Blob([data],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export function go(path) {
  const hash='#/'+path
  if(location.hash===hash) state.notify('route')
  else location.hash=hash
}
