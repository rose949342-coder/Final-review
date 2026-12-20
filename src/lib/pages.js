import {icon} from './ui.js'

// Render one window of a long collection. The selected set (for scoring or bulk practice)
// always contains every matching record, independent of the visible page.
export function pages(key,items,page,size,render) {
  const count=Math.ceil(items.length/size)
  if(count<=1)return render(items,0)
  const current=Math.min(count-1,Math.max(0,Number.isInteger(page)?page:0))
  const start=current*size,end=Math.min(items.length,start+size)
  const content=render(items.slice(start,end),start)
  const prev=`<button type="button" data-act="turn" data-n="${current-1}" aria-label="上一页" ${!current?'disabled':''}>${icon('ChevronLeft',17)}</button>`
  const next=`<button type="button" data-act="turn" data-n="${current+1}" aria-label="下一页" ${current===count-1?'disabled':''}>${icon('ChevronRight',17)}</button>`
  return `<div data-collection="${key}" tabindex="-1">
    <form class="page-controls" aria-label="跳页">
      <span role="status">${start+1}–${end} / ${items.length}</span>
      <div>${prev}<label><input aria-label="页码" type="number" name="sheet" required min="1" max="${count}" value="${current+1}" inputmode="numeric"> / ${count}</label><button class="turn-to" type="submit">跳转</button>${next}</div>
    </form>
    ${content}
    ${key==='answers'?'':`<div class="page-controls page-foot">${prev}<span>第 ${current+1} / ${count} 页</span>${next}</div>`}
  </div>`
}
