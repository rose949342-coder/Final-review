import {h} from '../lib/ui.js'
import {writtenNotice,missingNotice} from '../lib/items.js'

export function referenceLabel(q,a) {
  if(a?.verdict)return a.verdict.fromReference?'原文参考答案':'模型参考答案'
  return q.answerSource==='model'?'已采用的模型参考答案':'参考答案'
}
export function scoreDetail(a,withNotice=true) {
  const v=a?.verdict
  if(!v)return ''
  const list=v.points?`<section class="rubric" aria-label="得分点明细">
    <div class="rubric-head"><b>得分点明细</b><span class="point-total"><strong>${v.earned}</strong> / ${v.max} 分</span></div>
    <ol>${v.points.map((point,i)=>{
      const tone=point.earned===point.max?'full':point.earned?'part':'missed'
      return `<li class="point-${tone}">
        <div class="point-line"><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span><b>${h(point.point)}</b>
          <span class="point-value">${point.earned} / ${point.max} 分</span></div>
        <p class="pre">${h(point.reason)}</p></li>`
    }).join('')}</ol>
  </section>`:''
  return `${list}<p class="pre"><b>评分依据　</b>${h(v.reason)}</p>
    ${withNotice?`<p class="grading-copy">${v.fromReference?writtenNotice:missingNotice}</p>`:''}`
}
