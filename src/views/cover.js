import {local,state} from '../lib/store.js'
import {icon} from '../lib/ui.js'
import {result,dateKey,sessionPath} from '../lib/study.js'
import {lightPeriod,watchLocalClock} from '../lib/daylight.js'
import {mountCoast} from '../lib/tide.js'
import {attachTour,shortcuts,tourMarkup} from './tour.js'
import symbol from '../assets/isle.svg?inline'

export const coastMarkup=()=>'<div class="coast" aria-hidden="true"><canvas data-shore></canvas><canvas data-tide></canvas></div>'
const landscapes=[
  ['day','晴昼','<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'],
  ['dusk','夕照','<path d="M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M4 8l1.5 1.5M20 8l-1.5 1.5"/>'],
  ['night','星夜','<path d="M20.5 14A9 9 0 0 1 10.3 3.2 9 9 0 1 0 20.5 14ZM17.5 3v6M14.5 6h6"/>'],
]
const symbolSvg=(d,extra='')=>`<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55" ${extra}>${d}</svg>`
const seal=`<svg class="sea-seal" viewBox="0 0 34 47" fill="none" aria-hidden="true">
  <path d="M2.4 4.6 4.5 2l25-.5 2.2 2.8-.5 38.5-2.6 2-24 .5-2.8-2.5Z" fill="currentColor"/>
  <g stroke="var(--seal-paper)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="17" cy="12.4" r="4"/>
    <path d="M7 25q6-2 9-6 3 4 10 6M7 29q4-3 10 0t10 0M7 34q4-3 10 0t10 0M7 39q4-3 10 0t10 0"/>
  </g>
</svg>`
function today(d) {
  return `<time datetime="${dateKey(d)}">${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日<span>星期${'日一二三四五六'[d.getDay()]}</span></time>`
}
// 手动选择仅预览本次打开时的当前时段，下一时段或刷新时自动跟随设备。
let preview
function preferred(now=new Date()) {
  const {mode,since}=lightPeriod(now)
  if(preview&&preview.since!==since)preview=undefined
  return preview?.mode??mode
}
export function coverPage() {
  const resume=state.sessions.find(s=>!s.finishedAt)
  const progress=resume&&result(state.index,resume)
  const now=new Date()
  const light=preferred(now)
  return `<section class="cover" data-light="${light}" aria-labelledby="isle-title">
    ${coastMarkup()}
    <div class="cover-top">
      <div class="cover-date"><img src="${symbol}" alt="" width="52" height="48">${today(now)}</div>
      ${shortcuts()}
      <div class="skies" role="group" aria-label="光线随本地时间切换，点击可临时预览">
        ${landscapes.map(([key,label,d])=>`<button type="button" data-light-option="${key}" aria-label="${label}" aria-pressed="${light===key}" title="${label} · 预览至下个时段">${symbolSvg(d)}<span>${label}</span></button>`).join('')}
      </div>
    </div>
    <div class="cover-copy">
      <h1 id="isle-title" tabindex="-1">复习屿${seal}</h1>
      <p>${resume?`上次的${resume.kind==='exam'?'测评':resume.selfStudy?'自测':'练习'}已答 ${progress.answered} / ${progress.total} 题。`:'导入手头的资料，安排自己的复习进度。'}</p>
      <div class="enter-row">
        <a class="enter-link" href="#/home">进入学习<svg aria-hidden="true" width="36" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 36 16"><path d="M1 8h32m-7-6 7 6-7 6"/></svg></a>
        ${resume?`<a href="#/${sessionPath(resume)}" class="continue-quiz">继续答题${icon('ChevronRight',14)}</a>`:`<button class="tour-try" data-jump="practice">了解功能${icon('ChevronDown',17)}</button>`}
      </div>
    </div>
    <div class="cover-foot">
      <span class="touch-hint">${symbolSvg('<ellipse cx="12" cy="15" rx="10" ry="4"/><ellipse cx="12" cy="15" rx="5" ry="1.8"/><path d="M10 6.5c0-1 2-3 2-3s2 2 2 3a2 2 0 0 1-4 0Z"/>')}<span>轻点海面，泛起涟漪</span></span>
      <button class="tour-down" data-jump="practice" aria-label="向下浏览产品介绍"><span>向下浏览</span><svg width="16" height="22" viewBox="0 0 16 22" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M8 1v18m-6-6 6 6 6-6"/></svg></button>
      <label class="cover-pref"><input id="skip-cover" type="checkbox" ${local.get('skip-cover')?'checked':''}><span>下次直接进入学习页</span></label>
    </div>
  </section>${tourMarkup()}`
}
export function attachCover() {
  const el=document.querySelector('.cover')
  if(!el)return
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  const view=mountCoast(el.querySelector('.coast'),{initial:el.dataset.light})
  const controls=el.querySelectorAll('[data-light-option]')
  function paintSky(now) {
    const time=el.querySelector('.cover-date time')
    if(time.dateTime!==dateKey(now))time.outerHTML=today(now)
    const light=preferred(now)
    if(el.dataset.light===light)return
    const swap=()=>{
      if(!el.isConnected||light!==preferred())return
      view?.colour(light)
      el.dataset.light=light
      for(const option of controls)option.setAttribute('aria-pressed',String(option.dataset.lightOption===light))
    }
    if(document.startViewTransition&&!reduced.matches&&el.getBoundingClientRect().bottom>0)document.startViewTransition(swap)
    else swap()
  }
  for(const button of controls) {
    button.onclick=()=>{
      const now=new Date()
      const {mode,since}=lightPeriod(now)
      const chosen=button.dataset.lightOption
      preview=chosen===mode?undefined:{mode:chosen,since}
      paintSky(now)
    }
  }
  function updateMotion(){
    if(reduced.matches)el.classList.remove('arrive')
    el.classList.toggle('calm',reduced.matches||!view)
  }
  if(!reduced.matches)el.classList.add('arrive')
  updateMotion()
  reduced.addEventListener('change',updateMotion)
  const stopClock=watchLocalClock(paintSky)
  const closeTour=attachTour(el)
  el.querySelector('#skip-cover').onchange=e=>local.set('skip-cover',e.target.checked)
  return ()=>{stopClock();closeTour();view?.destroy();reduced.removeEventListener('change',updateMotion)}
}
export function attachPrint() {
  const host=document.querySelector('.hero .coast')
  if(!host)return
  const hero=host.closest('.hero')
  hero.dataset.light=preferred()
  const coast=mountCoast(host,{strip:true,initial:hero.dataset.light})
  const stopClock=watchLocalClock(now=>{
    const light=preferred(now)
    if(hero.dataset.light===light)return
    hero.dataset.light=light
    coast?.colour(light)
  })
  return ()=>{stopClock();coast?.destroy()}
}
