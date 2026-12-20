import symbol from '../assets/isle.svg?inline'
import {h,icon,shortDate} from '../lib/ui.js'
import {pad,dateKey,addDays} from '../lib/study.js'
import {completion} from '../lib/planner.js'
import {nightBay} from './bay.js'

// 介绍页不读取题库，也不把交互写成学习记录。
const stops=[
  {key:'practice',label:'自由练习',short:'练习',title:'手头的题，<br>按自己的节奏练。',copy:'客观题有答案就能本机计分。主观题由大模型参照原文按得分点评分。未附答案时，答案和评分由大模型决定，结果仅供参考。',action:'去选题练习',panel:practicePanel},
  {key:'exam',label:'诊断测评',short:'诊断',title:'分数之外，<br>哪一章最该补？',copy:'优先做历年试卷，也可以从已导入的零散题组卷。交卷后对照各章表现，把做错的题留到错题本里复习。',action:'去诊断测评',panel:examPanel},
  {key:'plan',label:'学习计划',short:'计划',title:'考前这几周，<br>每天练什么？',copy:'填入考试日期和目标分数，优先复习测评中暴露的薄弱点。先调一调每周时长，看看每天能留出多少时间。',action:'制定学习计划',panel:planPanel},
  {key:'library',label:'资料导入',short:'资料',title:'课件里的重点，<br>翻回原文看。',copy:'按学科收好教案、练习和考试重点。连接自己的模型后，知识点解析会参考相关讲义，讲解错题时也能逐步回看解题过程。',action:'导入我的资料',panel:sourcePanel},
]

export const shortcuts=()=>`<div class="tour-shortcuts" role="navigation" aria-label="了解复习屿">
  ${stops.map(s=>`<button data-jump="${s.key}">${s.label}</button>`).join('')}</div>`
const homeLink=`<a class="tour-enter" href="#/home">进入学习${icon('ArrowRight',17)}</a>`
const topArrow=`<svg width="17" height="20" viewBox="0 0 17 20" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><path d="M8.5 19V2M2 9l6.5-7L15 9"/></svg>`
export function tourMarkup() {
  return `<div class="tour">
    <div class="tour-bar" role="navigation" aria-label="产品介绍">
      <div class="tour-nav">
        <button data-jump="top" class="tour-logo" aria-label="复习屿，返回顶部"><img src="${symbol}" alt="" width="36" height="33"><span>复习屿</span></button>
        <div class="tour-tabs">${stops.map(s=>`<button data-jump="${s.key}" aria-label="${s.label}"><span>${s.label}</span><b>${s.short}</b></button>`).join('')}</div>
        ${homeLink}
      </div>
      <div class="tour-distance" aria-hidden="true"><i></i><svg viewBox="0 0 34 24"><path d="M1 19l31-1-5 5H7Z" fill="currentColor"/><path d="M17 1v15H5Z" fill="currentColor"/><path d="M19 5v11h10Z" fill="#ca522f"/></svg></div>
    </div>
    ${stops.map((s,i)=>`<section class="stop stop-${s.key}" data-stop="${s.key}" aria-labelledby="about-${s.key}">
      <div class="tour-inner">
        <div class="tour-copy">
          <div class="tour-kicker"><span aria-hidden="true">${pad(i+1)}</span>${s.label}</div>
          <h2 id="about-${s.key}" tabindex="-1">${s.title}</h2>
          <p>${s.copy}</p>
          <a class="tour-link" href="#/${s.key==='library'?'practice/import':s.key}">${s.action}${icon('ArrowRight',18)}</a>
        </div>
        <div class="exhibit" role="group" aria-label="${s.label}功能预览">${s.panel()}</div>
      </div>
    </section>`).join('')}
    <footer class="tour-end">
      ${nightBay()}<span class="bay-spark" aria-hidden="true"></span>
      <div class="bay-invite">
        <h2>今天，从一道题开始。</h2>
        <p>无需注册，学习记录保存在当前浏览器。</p>
        ${homeLink}
      </div>
      <div class="bay-foot"><span><img src="${symbol}" alt="" width="31" height="28">复习屿</span>
        <a href="#/settings">数据与备份</a>
        <button data-jump="top">返回顶部${topArrow}</button>
      </div>
    </footer>
  </div>`
}

const routes=[
  ['BookOpen','按章节','从刚学完的章节选题，逐个展开知识点，看看还有哪些题没练过。'],
  ['Target','按知识点','选中一个考点，就能打开知识点解析。导入教案和考试重点后，解析会参考这些资料。'],
  ['LayoutGrid','按题型','集中练单选、多选、判断或填空，也能按年份和难度缩小范围。'],
  ['CircleCheck','只练未做','跳过已经做过的原题。想复习答错的题，可以在错题本里按知识点回顾。']
]
function practicePanel() {
  return `<div class="trial-sheet">
    <div class="ex-head"><span>${icon('SlidersHorizontal',18)}自选练习</span><small>原题筛选</small></div>
    <p class="trial-stem" tabindex="-1">想从哪里开始练？</p>
    <div class="trial-choices">${routes.map(([glyph,label],i)=>`<button data-tour="route" data-i="${i}" aria-pressed="${!i}">${icon(glyph,18)}${label}</button>`).join('')}</div>
    <div class="trial-tail"><div class="trial-answer" role="status">${routes[0][2]}</div></div>
  </div>`
}
const modes=[
  ['历年真题','按原卷顺序作答','按导入的原卷顺序作答。主观题按得分点评分，可得部分分。没有答案的题也可交给个人模型判分。'],
  ['零散练习','从已有原题组卷','没有历年真题时选择「跳过」，从自由练习导入的原题中按知识点轮换选取，最多 20 题。'],
  ['交卷复盘','先看做错的题','按章节和知识点查看结果，未答题单列。打开错题本可以查看每道错题的解题过程。']
]
function compass() {
  const ticks=Array.from({length:48},(_,i)=>`<path d="M100 14v${i%6===0?10:i%3===0?6:3}" transform="rotate(${i*7.5} 100 100)"/>`).join('')
  return `<svg class="trial-compass" viewBox="0 0 200 200" fill="none" aria-hidden="true">
    <circle cx="100" cy="100" r="93" fill="#f6f7ef" stroke="#90a99b"/><circle cx="100" cy="100" r="89" stroke="#c9d5ca"/>
    <g stroke="#78968b" stroke-width="1.2">${ticks}</g>
    <circle cx="100" cy="100" r="51" stroke="#bdcec2" stroke-dasharray="2 4"/>
    <path stroke="#c3d5ca" d="M100 44V156M44 100H156M60 60l80 80m0-80-80 80"/>
    <g fill="#41655d" font-size="13" text-anchor="middle" font-family="Georgia,serif"><text x="100" y="40">N</text><text x="100" y="169">S</text><text x="35" y="105">W</text><text x="165" y="105">E</text></g>
    <g class="needle"><path d="M100 35L113 100H87Z" fill="#c74e28"/><path d="M100 165L113 100H87Z" fill="#15574e"/>
    <path d="M100 35L87 100L100 165Z" fill="#fff" opacity=".27"/><circle cx="100" cy="100" r="7" stroke="#10463f" stroke-width="2" fill="#fcf7e9"/></g>
  </svg>`
}
const detail=i=>`<b>${modes[i][1]}</b><span>${modes[i][2]}</span>`
function examPanel() {
  return `<div class="diagnosis-sheet">
    <div class="ex-head"><span>${icon('Radar',19)}测评指南</span><small>从组卷到复盘</small></div>
    <div class="trial-results">${compass()}<div class="paper-choices">${modes.map(([name],i)=>`<button data-tour="mode" data-i="${i}" aria-pressed="${!i}"><small>${pad(i+1)}</small>${name}${icon('ChevronRight',16)}</button>`).join('')}</div></div>
    <div class="trial-detail" aria-live="polite">${detail(0)}</div>
  </div>`
}

function planPanel() {
  return `<div class="agenda-sheet">
    <div class="agenda-clip" aria-hidden="true"></div>
    <div class="ex-head"><span>${icon('CalendarCheck',18)}未来七天</span><small>时长预览 · 不保存</small></div>
    <div class="trial-hours" role="group" aria-label="每周学习时长"><span>每周可用</span>${[2,4,6].map(hours=>`<button data-tour="hours" data-i="${hours}" aria-pressed="${hours===4}">${hours} 小时</button>`).join('')}</div>
    <div class="trial-week">${weekPreview(4)}</div>
  </div>`
}
function weekPreview(hours) {
  const start=dateKey()
  const count=Math.ceil(hours*60/55)
  const tasks=Array.from({length:count},(_,i)=>({
    day:addDays(start,Math.floor(i*7/count)),minutes:Math.floor(hours*60/count)+Number(i<hours*60%count),
    title:i===count-1?'复盘本周错题':['梳理知识点','原题练习','整理错因'][i%3]
  }))
  return `<div class="trial-tasks">${tasks.map(task=>`<label><input type="checkbox"><span>${icon('Check',14)}</span>
    <time datetime="${task.day}">${shortDate(task.day)}</time><strong>${task.title}</strong><small>${task.minutes} 分钟</small></label>`).join('')}</div>
    <div class="trial-count"><span role="status">已完成 0 / ${tasks.length} 项</span><i></i></div>`
}
const sources=[
  ['教案','从课件里找考点','上传课程讲义、课堂笔记或幻灯片，核对学科与知识点。打开知识点解析时，可以对照教案原文复习。','建议保留章节标题和正文'],
  ['练习','保留原题，先核对答案','题库、习题集和试卷都可以导入。主观题可附参考答案，由大模型按语义和得分点评分。未附答案时，答案和评分由大模型决定，结果仅供参考。','试卷可以标记为历年真题'],
  ['考试重点','让复习更有侧重','把老师划出的重点或考试范围单独导入。解析优先参考这些内容，再结合教案。选题时优先安排匹配的原题。','同一门课的资料请归入同一学科']
]
function sourcePanel() {
  return `<div class="excerpt-sheet">
    <div class="ex-head"><span>${icon('FileSearch',19)}资料整理</span><small>导入前准备</small></div>
    <div class="excerpt-tags" role="group" aria-label="选择资料类别">${sources.map(([name],i)=>`<button data-tour="source" data-i="${i}" aria-pressed="${!i}">${name}</button>`).join('')}</div>
    <div class="excerpt-page" aria-live="polite">${excerpt(0)}</div>
  </div>`
}
function excerpt(i) {
  const [name,title,body,note]=sources[i]
  return `<p>${name}<span>${pad(i+1)} / 03</span></p><h3>${h(title)}</h3><div>${h(body)}</div><small>${note}</small>`
}

export function attachTour(cover) {
  const tour=cover.nextElementSibling
  const events=new AbortController()
  const opts={signal:events.signal}
  const tabs=[...tour.querySelectorAll('.tour-tabs button')]
  const stops=[...tour.querySelectorAll('[data-stop]')]
  const dock=tour.querySelector('.tour-distance')
  const bay=tour.querySelector('.tour-end')
  const entrances=stops.flatMap((section,i)=>[...section.querySelectorAll('.tour-copy,.exhibit')].map(node=>({i,node})))
  let frame=0,active=-1,lastDistance=-1
  function onClick(event) {
    const btn=event.target.closest('button[data-jump],button[data-tour]')
    if(!btn)return
    const {jump,tour:action}=btn.dataset
    if(jump) {
      const target=jump==='top'?cover:stops.find(s=>s.dataset.stop===jump)
      const behavior=cover.classList.contains('calm')?'instant':'smooth'
      const sheet=btn.classList.contains('tour-try')&&target.querySelector('.trial-sheet')
      const available=innerHeight-tour.querySelector('.tour-bar').offsetHeight
      if(sheet&&sheet.getBoundingClientRect().bottom-target.getBoundingClientRect().top>available) {
        sheet.querySelector('.trial-stem').focus({preventScroll:true})
        sheet.scrollIntoView({behavior,block:sheet.offsetHeight>available?'start':'center'})
      }else {
        target.querySelector('h1,h2').focus({preventScroll:true})
        target.scrollIntoView({behavior,block:'start'})
      }
      return
    }
    const i=+btn.dataset.i
    if(btn.getAttribute('aria-pressed')==='true')return
    for(const other of btn.parentNode.querySelectorAll('button'))other.setAttribute('aria-pressed',String(other===btn))
    switch(action) {
      case 'route':
        tour.querySelector('.trial-answer').textContent=routes[i][2]
        break
      case 'mode':
        tour.querySelector('.trial-detail').innerHTML=detail(i)
        tour.querySelector('.needle').style.transform='rotate('+[35,115,220][i]+'deg)'
        break
      case 'hours':
        tour.querySelector('.trial-week').innerHTML=weekPreview(i)
        break
      case 'source':
        tour.querySelector('.excerpt-page').innerHTML=excerpt(i)
        break
    }
  }
  // Track only horizontal movement at the waterline. Never consume touch scrolling.
  const vessel=bay.querySelector('.bay-vessel')
  const spark=bay.querySelector('.bay-spark')
  bay.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||cover.classList.contains('calm'))return
    const rect=bay.getBoundingClientRect()
    if(e.clientY-rect.top<rect.height*.56)return
    vessel.style.setProperty('--steer',((e.clientX-rect.left)/rect.width-.5)*Math.min(rect.width*.56,670)+'px')
  },opts)
  bay.addEventListener('pointerleave',()=>vessel.style.removeProperty('--steer'),opts)
  bay.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('a,button')||cover.classList.contains('calm'))return
    const rect=bay.getBoundingClientRect()
    const x=e.clientX-rect.left,y=e.clientY-rect.top
    spark.style.left=x+'px'
    spark.style.top=y+'px'
    for(const a of spark.getAnimations())a.cancel()
    spark.animate([{opacity:.98,transform:'scale(.15)'},{opacity:0,transform:'scale(1)'}],{duration:1050,easing:'ease-out'})
  },opts)
  cover.parentNode.addEventListener('click',onClick,opts)
  tour.addEventListener('change',e=>{
    if(!e.target.matches('.trial-tasks input'))return
    const tasks=[...tour.querySelectorAll('.trial-tasks input')].map(input=>({done:input.checked}))
    const {done,count,percent}=completion(tasks)
    const bar=tour.querySelector('.trial-count')
    bar.querySelector('span').textContent=done===count?'这周的任务都完成了！':`已完成 ${done} / ${count} 项`
    bar.style.setProperty('--done',percent+'%')
  },opts)

  // Use the native page scroller for touch, keyboard, trackpad and browser navigation.
  const bound=n=>Math.min(1,Math.max(0,n))
  // 离散滚轮一格可跨过整条导航。仅缓动首屏的视觉位置，不拦截输入或改写滚动坐标。
  let wheelAt=-Infinity,lastY=scrollY,offset=0,lastFrame=0
  window.addEventListener('wheel',e=>{
    if(e.deltaY>0&&!e.ctrlKey)wheelAt=performance.now()
  },{...opts,passive:true})
  function update(now=performance.now()) {
    frame=0
    const introHeight=cover.offsetHeight
    const {height}=tour.getBoundingClientRect()
    const top=introHeight-scrollY
    const step=scrollY-lastY
    const previous=offset
    if(top<=0||scrollY<=0||step<0||cover.classList.contains('calm'))offset=0
    else if(step>24&&now-wheelAt<120)offset=Math.min(120,top*.6,offset+step*.82)
    else if(offset)offset*=Math.exp(-Math.min(32,now-lastFrame)/60)
    if(offset<.35)offset=0
    lastY=scrollY
    lastFrame=now
    const distance=Math.max(0,Math.min(introHeight,scrollY-offset))
    const lift=distance/introHeight
    const inView=innerHeight
    const line=Math.max(90,Math.min(360,inView*.44))
    const positions=stops.map(section=>section.getBoundingClientRect().top+offset-previous)
    const next=Math.max(0,positions.filter(y=>y<=line).length-1)
    const end=bay.getBoundingClientRect()
    // 以区块内的布局位置为准。浮入时的位移不参与下一帧的触发判断。
    const edges=entrances.map(({i,node})=>positions[i]+node.offsetTop)
    if(active!==next) {
      active=next
      tabs.forEach((t,i)=>i===active?t.setAttribute('aria-current','location'):t.removeAttribute('aria-current'))
    }
    const progress=bound(-top/(height-inView))
    dock.style.setProperty('--read',progress.toFixed(4))
    if(end.top<inView)bay.style.setProperty('--arrival',bound((inView-end.top)/end.height).toFixed(4))
    if(previous!==offset)cover.style.transform=tour.style.transform=offset?'translate3d(0,'+offset.toFixed(2)+'px,0)':''
    if(offset)schedule()
    if(distance!==lastDistance) {
      lastDistance=distance
      cover.style.setProperty('--coast-shift',(distance*.68).toFixed(2)+'px')
      cover.style.setProperty('--title-shift',(distance*.2).toFixed(2)+'px')
      cover.style.setProperty('--shade',(lift*.22).toFixed(3))
      // 导航在浮起时带一圈纸边，贴顶前自然收平。
      const edge=bound(Math.min(lift/.14,(1-lift)/.28))
      tour.style.setProperty('--edge',(edge*edge*(3-2*edge)).toFixed(3))
    }
    for(const [j,{node}] of entrances.entries()) {
      const y=edges[j]
      node.classList.toggle('below',y>=inView)
      if(y>=inView)node.classList.remove('surfaced')
      else if(y>0)node.classList.add('surfaced')
    }
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)}
  window.addEventListener('scroll',schedule,{...opts,passive:true})
  window.addEventListener('resize',schedule,opts)
  const observer=new ResizeObserver(schedule)
  observer.observe(cover)
  observer.observe(tour)
  for(const section of stops)observer.observe(section)
  update()
  return ()=>{
    observer.disconnect()
    events.abort()
    cancelAnimationFrame(frame)
  }
}
