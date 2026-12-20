import {state} from '../lib/store.js'
import {h,icon,modal,panelTitle,selectOptions} from '../lib/ui.js'
import {ready,settings} from '../lib/model.js'
import {explainCard,stopTeaching} from './teaching.js'

const choices=labels=>labels.map(v=>[v,v])
const $=selector=>document.querySelector(selector)
export function selfStudyPanel() {
  const {cards}=state.index.content
  if(!cards?.length)return ''
  return `<section class="panel study-deck">
    ${panelTitle('自测题','<small>'+cards.length+' 道原题</small>')}
    <p class="small">包括未附答案的题与主观题。可先自己作答，再查看参考思路。自测不计分，题目不会进入诊断卷。</p>
    <button type="button" class="btn soft sm" data-act="study-cards">开始自测${icon('ArrowRight',16)}</button>
  </section>`
}

export function openCards(topicId) {
  const {index}=state
  const cards=index.content.cards||[]
  if(!cards.length)return
  const matching=cards.filter(c=>!topicId||topicId===c.topicId)
  const chapter=c=>index.byTopic.get(c.topicId).chapterName
  const unique=read=>[...new Set(matching.map(read))]
  const dialog=modal('原题自测',`<div class="study-picker">
    <select id="card-chapter" aria-label="自测章节">${selectOptions([['','全部章节'],...choices(unique(chapter))],'')}</select>
    <select id="card-kind" aria-label="自测题型">${selectOptions([['','全部题型'],...choices(unique(c=>c.type))],'')}</select></div>
    <div id="study-item" aria-live="polite"></div>`,
    `<button type="button" class="btn plain sm" id="card-prev">${icon('ChevronLeft',15)}上一题</button>
      <span class="small" id="card-position"></span><button type="button" class="btn primary sm" id="card-next">下一题${icon('ChevronRight',15)}</button>`,'lesson-dialog self-study')
  const section=$('#card-chapter'),kind=$('#card-kind')
  const prev=$('#card-prev'),next=$('#card-next'),item=$('#study-item')
  // 作答只是本次翻页的草稿，不参与判分，也不会随原题发送给讲解模型。
  const drafts=new Map()
  let list=matching,pos=0
  function draw() {
    stopTeaching(item)
    prev.disabled=pos===0
    next.disabled=pos>=list.length-1
    const row=list[pos]
    $('#card-position').textContent=list.length?`${pos+1} / ${list.length}${list.length<1000?' 题':''}`:'共 0 题'
    if(!row){item.innerHTML='<p class="small">该章节暂无此题型，请切换筛选条件。</p>';return}
    const topic=index.byTopic.get(row.topicId)
    const config=settings()
    item.innerHTML=`<div class="study-data"><small>${h(topic.chapterName)} · ${h(row.type)} · 原第 ${row.number} 题</small>
      <h3>${h(topic.name)}</h3></div>
      <p class="pre study-stem">${h(row.stem)}</p>
      ${row.options.length?`<ol type="A">${row.options.map(v=>`<li>${h(v)}</li>`).join('')}</ol>`:''}
      ${row.note?`<p class="warning-text">${h(row.note)}</p>`:''}
      <label class="field"><span>我的思路</span><textarea id="study-draft" maxlength="4000" rows="3" placeholder="只在本次自测中保留，关闭即清空。">${h(drafts.get(row.id))}</textarea></label>
      ${row.reference||row.explanation?`<details><summary>展开原文参考</summary><p class="pre">${h([row.reference,row.explanation].filter(Boolean).join('\n'))}</p></details>`:''}
      <div class="card-reading" data-key="${row.id}"><button type="button" id="card-explain" class="btn soft sm">${icon('BookOpen',16)}查看参考思路</button>
      <small>${ready(config)?'按需发送原题和匹配的资料片段，不发送草稿。':'需启用模型或已有本地解析。'}</small></div>`
    $('#study-draft').oninput=e=>drafts.set(row.id,e.target.value)
    $('#card-explain').onclick=()=>explainCard(item.querySelector('.card-reading'))
    dialog.querySelector('.dialog-content').scrollTop=0
  }
  section.onchange=kind.onchange=()=>{
    list=matching.filter(c=>(!section.value||chapter(c)===section.value)&&(!kind.value||c.type===kind.value))
    pos=0
    draw()
  }
  prev.onclick=()=>{if(pos>0){pos--;draw()}}
  next.onclick=()=>{if(pos<list.length-1){pos++;draw()}}
  draw()
}
