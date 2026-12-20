import {asParagraphs} from './analyze.js'
import {validatePages} from './validate.js'

export const formats=['pdf','doc','docx','pptx','csv','txt']
const MAX_FILE=30*1024*1024
async function unzip(data) {
  const {default:JSZip}=await import('jszip')
  let archive
  try {archive=await JSZip.loadAsync(data)} catch {throw Error('Office 文件已损坏或受密码保护，请另存为新版格式。')}
  const files=Object.values(archive.files)
  const size=files.reduce((s,f)=>s+(f._data?.uncompressedSize||0),0)
  if(files.length>5000||size>180*1024*1024) throw Error('文件解压后过大，请拆分或移除图片后重试。')
  return archive
}

function xml(text) {
  if (/<!DOCTYPE/i.test(text)) throw Error('文件含有不支持的 XML 声明。')
  const doc=new DOMParser().parseFromString(text,'application/xml')
  if(doc.querySelector('parsererror')) throw Error('幻灯片格式无效，请重新另存为 PPTX。')
  return doc
}
const tags=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
async function slideOrder(zip) {
  const doc=zip.file('ppt/presentation.xml')
  const links=zip.file('ppt/_rels/presentation.xml.rels')
  if(doc&&links) {
    const rels=tags(xml(await links.async('string')),'Relationship')
    const targets=new Map(rels.map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]))
    const ids=tags(xml(await doc.async('string')),'sldId')
    const list=ids.map(s=>{
      const rel=s.getAttribute('r:id')||s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')
      const path=targets.get(rel)?.replace(/^\/ppt\//,'')
      return path && /^slides\/slide\d+\.xml$/.test(path) ? zip.file('ppt/'+path) : null
    })
    if (list.length&&list.every(Boolean)) return list
  }
  return zip.file(/^ppt\/slides\/slide\d+\.xml$/i).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
}

async function slides(zip,step,signal) {
  const list=await slideOrder(zip)
  if(!list.length||list.length>600) throw Error('请选择 1 至 600 页的有效 PPTX 文件。')
  const pages=[]
  for(const [i,item] of list.entries()) {
    signal.throwIfAborted()
    const tree=xml(await item.async('string'))
    const paragraphs=tags(tree,'p')
    const read=p=>tags(p,'t').map(t=>t.textContent).join('')
    pages.push((paragraphs.length?paragraphs.map(read).join('\n'):read(tree)).trim())
    step(14+Math.round(70*(i+1)/list.length),`正在读取第 ${i+1} / ${list.length} 张幻灯片`)
    if(i%8===0) await new Promise(r=>setTimeout(r,0))
  }
  return {pages,unit:'页'}
}
function decode(data) {
  const bytes=new Uint8Array(data)
  if (bytes.includes(0)&&!(bytes[0]===255&&bytes[1]===254)) throw Error('文件不像文字资料，请检查格式或粘贴文字。')
  if (bytes[0]===255&&bytes[1]===254) return new TextDecoder('utf-16le').decode(bytes)
  try {return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch {return new TextDecoder('gb18030').decode(bytes)}
}

export async function parseFile(file,step,signal,kind) {
  const ext=file.name.split('.').pop().toLowerCase()
  if(!formats.includes(ext)) throw Error('暂不支持此格式。请选择 PDF、DOC、DOCX、PPTX、TXT 或 CSV。')
  if(!file.size || file.size>MAX_FILE) throw Error('请选择非空且不超过 30 MB 的资料。')
  step(4,'正在读取文件')
  const data=await file.arrayBuffer()
  signal.throwIfAborted()
  let result
  if(ext==='pdf') {
    const {parsePDF}=await import('./pdf.js')
    signal.throwIfAborted()
    result=await parsePDF(data,step,signal)
  } else if(ext==='doc'&&new Uint8Array(data)[0]!==0x50) {
    step(32,'正在读取旧版 Word 正文')
    const {wordText}=await import('./word97.js')
    signal.throwIfAborted()
    const text=wordText(data)
    const lines=text.split(/\n/).map(s=>s.trimEnd()).filter(Boolean)
    result={unit:'段',pages:lines.length<=(kind==='exercise'?10001:600)?lines:asParagraphs(text,kind)}
  } else if(ext==='docx'||ext==='doc'||ext==='pptx') {
    step(12,'正在展开文档')
    const zip=await unzip(data)
    signal.throwIfAborted()
    if(ext==='pptx') result=await slides(zip,step,signal)
    else {
      if(!zip.file('word/document.xml')) throw Error('未找到 Word 文档正文，请检查文件格式。')
      const {default:mammoth}=await import('mammoth/mammoth.browser.min.js')
      step(46,'正在提取正文段落')
      try {
        const {value}=await mammoth.extractRawText({arrayBuffer:data})
        result={unit:'段',pages:asParagraphs(value,kind)}
      } catch {throw Error('无法提取正文，请将文档另存为 DOCX 或粘贴文字。')}
    }
  } else {
    const text=decode(data)
    if(ext==='csv') {
      const {default:Papa}=await import('papaparse')
      const parsed=Papa.parse(text,{skipEmptyLines:false})
      if(parsed.errors.some(e=>e.type==='Quotes')) throw Error('CSV 引号未闭合，请检查表格格式。')
      result={unit:'行',pages:parsed.data.map(row=>row.join('　').trim()),rows:parsed.data}
      if(result.pages.at(-1)==='') result.pages.pop()
    } else result={unit:'段',pages:asParagraphs(text,kind)}
  }
  signal.throwIfAborted()
  if(!result.pages.some(t=>t.trim())) throw Error('没有提取到可复制文字。暂不支持图片或扫描件，请改用粘贴文字。')
  step(92,'正在匹配知识点')
  return {...validatePages({name:file.name,kind,...result}),rows:result.rows}
}
