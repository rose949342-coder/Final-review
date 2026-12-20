// 先在全学科词表里取同一位置最长的词，避免“不定积分”又被记到“定积分”。
const clean = s=>s.normalize('NFKC').toLowerCase().replace(/[\s\u200b]+/g,'')
function isHeading(line,i) {
  if(line.length>56||/[。！？；，]/.test(line)) return false
  return /^(#{1,5}\s+|第[一二三四五六七八九十百\d]+[章节讲部分]|\d+(\.\d+)+|[一二三四五六七八九十]+[、.])/.test(line) ||
    (i===0 && line.length<=36)
}
const trees=new WeakMap()
function dictionary(index) {
  if(trees.has(index)) return trees.get(index)
  const root=new Map()
  for(const t of index.topics) {
    const words=new Set([t.name,...t.keywords].map(clean).filter(Boolean))
    for(const word of words) {
      let node=root
      for(let i=0;i<word.length;i++) {
        if(!node.has(word[i])) node.set(word[i],new Map())
        node=node.get(word[i])
      }
      if(!node.hits) node.hits=[]
      node.hits.push({id:t.id,word})
    }
  }
  trees.set(index,root)
  return root
}
function scan(line,root,accept) {
  const text=clean(line)
  for(let i=0;i<text.length;i++) {
    let node=root,match,last=i
    for(let j=i;j<text.length;j++) {
      node=node.get(text[j])
      if(!node) break
      if(node.hits) { match=node.hits;last=j }
    }
    if(match) {
      for(const token of match) accept(token,i)
      i=last
    }
  }
}
function excerpt(line,idx,term) {
  if(line.length<=118) return line
  let position=line.toLowerCase().indexOf(term)
  if(position===-1) position=idx
  const start=Math.max(0,position-28)
  return (start?'…':'')+line.slice(start,start+118)+(line.length>start+118?'…':'')
}
export function analyze(index,pages) {
  const root=dictionary(index)
  const found=new Map()
  for(const [n,page] of pages.entries()) {
    const records=new Map()
    const lines=page.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    for(const [i,line] of lines.entries()) {
      const heading=isHeading(line,i)
      scan(line,root,({id,word},pos)=>{
        if(!records.has(id)) records.set(id,{n,count:0,inTitle:0})
        const ref=records.get(id)
        ref.count++
        if(heading) ref.inTitle++
        if(!found.has(id)) found.set(id,{topicId:id,count:0,titles:0,terms:new Set(),refs:[],best:0,quote:''})
        const item=found.get(id)
        if (item.terms.size<12) item.terms.add(word)
        const rank=(heading?1:3)+(word.length*.25)+Math.min(3,ref.count*.15)
        if(rank>item.best) {
          item.quote=excerpt(line,pos,word)
          item.best=rank
        }
      })
    }
    for(const [id,ref] of records) {
      const item=found.get(id)
      item.count+=ref.count
      item.titles+=ref.inTitle
      item.refs.push(ref)
    }
  }
  return [...found.values()].map(({best,terms,...item})=>{
    const {weight}=index.byTopic.get(item.topicId)
    const score=Math.round(10*weight*(Math.log2(1+item.count)*3+Math.min(8,item.titles)*2+Math.sqrt(item.refs.length)*2))/10
    return {...item,terms:[...terms],score}
  }).sort((a,b)=>b.score-a.score||b.count-a.count)
}

export function asParagraphs(text,kind) {
  if(kind==='exercise') {
    // 保留题干、选项和答案之间的真实换行，不能在固定字数处把一个词拆成两段。
    return text.replace(/\r\n?/g,'\n').split(/\n[ \t　]*\n|\f/).filter(s=>s.trim())
  }
  return text.replace(/\r\n?/g,'\n').split(/\n\s*\n|\f/).map(s=>s.trim()).filter(Boolean)
    .flatMap(t=>t.length>2200?t.match(/[\s\S]{1,1800}/gu):[t])
}
