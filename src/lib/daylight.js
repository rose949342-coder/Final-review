// 按设备的本地时间计算。夜晚跨过午夜，仍属于前一天 19 点开始的同一时段。
export function lightPeriod(now=new Date()) {
  const hour=now.getHours()
  const start=hour>=6&&hour<17?6:hour>=17&&hour<19?17:19
  const since=new Date(now)
  if(hour<6)since.setDate(since.getDate()-1)
  since.setHours(start,0,0,0)
  return {mode:start===6?'day':start===17?'dusk':'night',since:since.getTime()}
}

// 整分校时，以便在设备休眠、调时或更换时区后及时恢复。后台标签页不轮询。
export function watchLocalClock(onTime) {
  let timer
  const events=new AbortController()
  const opts={signal:events.signal}
  function sync() {
    clearTimeout(timer)
    if(document.hidden)return
    const now=new Date()
    timer=setTimeout(sync,60_000-now.getTime()%60_000)
    onTime(now)
  }
  document.addEventListener('visibilitychange',sync,opts)
  window.addEventListener('focus',sync,opts)
  window.addEventListener('pageshow',sync,opts)
  sync()
  return ()=>{clearTimeout(timer);events.abort()}
}
