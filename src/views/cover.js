import {local,state} from '../lib/store.js'
import {icon} from '../lib/ui.js'
import {result} from '../lib/study.js'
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
function today() {
  const d=new Date()
  return `<time datetime="${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}">${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日<span>星期${'日一二三四五六'[d.getDay()]}</span></time>`
}
const preferred=()=>{
  const setting=local.get('light','day')
  return landscapes.some(([key])=>key===setting)?setting:'day'
}
export function coverPage() {
  const resume=state.sessions.find(s=>!s.finishedAt)
  const progress=resume&&result(state.index,resume)
  const light=preferred()
  return `<section class="cover" data-light="${light}" aria-labelledby="isle-title">
    ${coastMarkup()}
    <div class="cover-top">
      <div class="cover-date"><img src="${symbol}" alt="" width="52" height="48">${today()}</div>
      ${shortcuts()}
      <div class="skies" role="group" aria-label="切换海岛光线">
        ${landscapes.map(([key,label,d])=>`<button type="button" data-light-option="${key}" aria-label="${label}" aria-pressed="${light===key}" title="${label}">${symbolSvg(d)}<span>${label}</span></button>`).join('')}
      </div>
    </div>
    <div class="cover-copy">
      <h1 id="isle-title" tabindex="-1">复习屿${seal}</h1>
      <p>${resume?`上次的${resume.kind==='exam'?'测评':'练习'}已答 ${progress.answered} / ${progress.total} 题。`:'导入手头的资料，安排自己的复习进度。'}</p>
      <div class="enter-row">
        <a class="enter-link" href="#/home">进入学习<svg aria-hidden="true" width="36" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 36 16"><path d="M1 8h32m-7-6 7 6-7 6"/></svg></a>
        ${resume?`<a href="#/quiz/${resume.id}" class="continue-quiz">继续答题${icon('ChevronRight',14)}</a>`:`<button class="tour-try" data-jump="practice">了解功能${icon('ChevronDown',17)}</button>`}
      </div>
    </div>
    <div class="cover-foot">
      <div class="motion-info"><button type="button" id="motion"></button>
        <span class="touch-hint">${symbolSvg('<ellipse cx="12" cy="15" rx="10" ry="4"/><ellipse cx="12" cy="15" rx="5" ry="1.8"/><path d="M10 6.5c0-1 2-3 2-3s2 2 2 3a2 2 0 0 1-4 0Z"/>')}<span>轻点海面，泛起涟漪</span></span>
      </div>
      <button class="tour-down" data-jump="practice" aria-label="向下浏览产品介绍"><span>向下浏览</span><svg width="16" height="22" viewBox="0 0 16 22" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M8 1v18m-6-6 6 6 6-6"/></svg></button>
      <label class="cover-pref"><input id="skip-cover" type="checkbox" ${local.get('skip-cover')?'checked':''}><span>下次直接进入学习页</span></label>
    </div>
  </section>${tourMarkup()}`
}
export function attachCover() {
  const el=document.querySelector('.cover')
  if(!el)return
  let paused=!!local.get('calm')
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  if(!paused&&!reduced.matches)el.classList.add('arrive')
  const motion=el.querySelector('#motion')
  const view=mountCoast(el.querySelector('.coast'),{initial:preferred(),paused})
  const controls=el.querySelectorAll('button[data-light-option]')
  for(const button of controls) {
    button.onclick=()=>{
      const light=button.dataset.lightOption
      if(el.dataset.light===light)return
      const swap=()=>{
        view?.colour(light)
        el.dataset.light=light
        for(const option of controls)option.setAttribute('aria-pressed',String(button===option))
        local.set('light',light)
      }
      if(document.startViewTransition&&!reduced.matches&&!paused) document.startViewTransition(swap)
      else swap()
    }
  }
  function updateMotion(){
    if(paused||reduced.matches)el.classList.remove('arrive')
    motion.hidden=!!reduced.matches||!view
    motion.setAttribute('aria-label',paused?'播放动效':'暂停动效')
    motion.innerHTML=icon(paused?'Play':'Pause',15)+'<span>'+(paused?'播放动效':'暂停动效')+'</span>'
    el.classList.toggle('calm',paused||reduced.matches||!view)
  }
  motion.onclick=()=>{
    paused=!paused
    local.set('calm',paused)
    view?.pause(paused)
    updateMotion()
  }
  updateMotion()
  const closeTour=attachTour(el)
  reduced.addEventListener('change',updateMotion)
  el.querySelector('#skip-cover').onchange=e=>local.set('skip-cover',e.target.checked)
  return ()=>{closeTour();view?.destroy();reduced.removeEventListener('change',updateMotion)}
}
export function attachPrint() {
  const host=document.querySelector('.hero .coast')
  if(!host)return
  const light=preferred()
  host.closest('.hero').dataset.light=light
  const coast=mountCoast(host,{strip:true,initial:light})
  return ()=>coast?.destroy()
}
