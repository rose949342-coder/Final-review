import { getDocument, PDFWorker } from 'pdfjs-dist/legacy/build/pdf.mjs'
import PdfThread from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline'

const maps=import.meta.glob('/node_modules/pdfjs-dist/cmaps/*.bcmap',{eager:true,import:'default',query:'?url&inline'})
class LocalCMaps {
  async fetch({name}) {
    const src=maps[`/node_modules/pdfjs-dist/cmaps/${name}.bcmap`]
    if (!src) throw Error('缺少对应字符映射')
    const bytes=src.startsWith('data:') ?
      Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0)) :
      new Uint8Array(await (await fetch(src)).arrayBuffer())
    return {cMapData:bytes,isCompressed:true}
  }
}

export async function parsePDF(data,step,signal) {
  let port,worker,task,timer,rejectPending
  const stop=()=>rejectPending?.(signal.reason)
  try {
    // Vite 在生产包中将模块编译成内联经典 worker，兼容 file:// 的不透明来源。
    port=new PdfThread()
    const failure=new Promise((_,reject)=>{
      rejectPending=reject
      port.onerror=()=>reject(Error('资料解析线程启动失败。请换用新版浏览器，或改用粘贴文字。'))
    })
    const guard=promise=>{
      clearTimeout(timer)
      timer=setTimeout(()=>rejectPending(Error('资料读取超时，请拆分 PDF 或粘贴文字。')),30000)
      return Promise.race([promise,failure])
    }
    worker=new PDFWorker({port})
    task=getDocument({data,worker,CMapReaderFactory:LocalCMaps,useWorkerFetch:false,
      isEvalSupported:false,disableFontFace:true,useSystemFonts:true,verbosity:0})
    signal.addEventListener('abort',stop,{once:true})
    const doc=await guard(task.promise)
    if(doc.numPages>600) throw Error('资料超过 600 页，请拆分后再试。')
    const pages=[]
    let size=0
    for(let i=1;i<=doc.numPages;i++) {
      signal.throwIfAborted()
      const page=await guard(doc.getPage(i))
      const {items}=await guard(page.getTextContent())
      const text=items.map(v=>(v.str??'')+(v.hasEOL?'\n':' ')).join('')
        .replace(/([\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g,'$1').trim()
      size+=text.length
      if(size>1500000) throw Error('资料文字超过 150 万字，请分段导入。')
      pages.push(text)
      page.cleanup()
      step(10+Math.round(i/doc.numPages*78),`正在读取第 ${i} / ${doc.numPages} 页`)
      if(i%8===0) await new Promise(resolve=>setTimeout(resolve,0))
    }
    return {pages,unit:'页'}
  } catch(e) {
    if(signal.aborted) throw signal.reason
    if(e.name==='PasswordException') throw Error('PDF 已加密，请先解除密码保护，或使用粘贴文字。')
    if (e.message?.startsWith('资料')) throw e
    throw Error('无法读取 PDF，请检查文件是否损坏，或改用粘贴文字。')
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',stop)
    task?.destroy().catch(()=>{})
    worker?.destroy()
    port?.terminate()
  }
}
