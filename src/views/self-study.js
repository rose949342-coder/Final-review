import {state} from '../lib/store.js'
import {icon,panelTitle,selectOptions} from '../lib/ui.js'
import {practiceTypes} from '../lib/study.js'
import {needsModel,modelNotice} from '../lib/items.js'

// 自测与自由练习复用答题页和本地作答记录，筛选只决定本次纳入的原题。
export function selfStudyPanel() {
  const {index}=state
  const {cards}=index
  if(!cards.length)return ''
  const chapterIds=new Set(cards.map(q=>index.byTopic.get(q.topicId).chapterId))
  const chapters=index.chapters.filter(c=>chapterIds.has(c.id)).map(c=>[c.id,c.name])
  const kinds=[...new Set(cards.map(q=>q.type))].map(k=>[k,practiceTypes[k]])
  return `<section class="panel study-deck">
    ${panelTitle('原题自测','<small>'+cards.length+' 道原题</small>')}
    <p class="small">集中练习未附答案的题和主观题。可保存进度，查看参考思路。${cards.some(needsModel)?modelNotice:''}</p>
    <div class="study-picker">
      <select id="card-chapter" aria-label="自测章节">${selectOptions([['','全部章节'],...chapters],'')}</select>
      <select id="card-kind" aria-label="自测题型">${selectOptions([['','全部题型'],...kinds],'')}</select>
    </div>
    <button type="button" class="btn soft sm block" data-act="study-cards">开始自测（${cards.length}）${icon('ArrowRight',16)}</button>
  </section>`
}
export function updatePicker() {
  const chapter=document.querySelector('#card-chapter').value,kind=document.querySelector('#card-kind').value
  const n=selectCards(null,chapter,kind).length
  const button=document.querySelector('.study-deck button')
  button.disabled=!n
  button.innerHTML=n?'开始自测（'+n+'）'+icon('ArrowRight',16):'没有符合条件的自测题'
}
export function selectCards(topic,chapter,kind) {
  const {index}=state
  return index.cards.filter(q=>topic?q.topicId===topic:
    (!chapter||index.byTopic.get(q.topicId).chapterId===chapter)&&(!kind||q.type===kind))
}
