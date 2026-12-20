import './check.mjs'
import {build} from 'vite'
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import path from 'node:path'
import JSZip from 'jszip'
import {notices} from './notices.mjs'

await mkdir('delivery',{recursive:true})
await build()
// 单独的启动路径让仍由上一版离线缓存接管的浏览器也能打开新封面。
await writeFile('dist/start.html',await readFile('dist/index.html'))
const licenses=await notices()
await writeFile('dist/THIRD-PARTY-NOTICES.txt',licenses)
const files=(await readdir('dist',{recursive:true,withFileTypes:true})).filter(e=>e.isFile())
  .map(e=>path.relative('dist',path.join(e.parentPath,e.name)).replaceAll('\\','/')).sort()
const version=createHash('sha256')
const zip=new JSZip()
for (const f of files) {
  const bytes=await readFile('dist/'+f)
  version.update(f).update(bytes)
  zip.file(f,bytes)
}
const workerSource=await readFile('scripts/sw.js','utf8')
version.update(workerSource)
const sw=workerSource.replace('__VERSION__',version.digest('hex').slice(0,16)).replace('__FILES__',JSON.stringify(files))
await writeFile('dist/sw.js',sw)
zip.file('sw.js',sw)
await writeFile('delivery/复习屿-静态站点.zip',await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}))

// 用同一个入口再打一次自包含的 HTML。所有动态模块和 worker 随文件携带，file:// 下无需静态服务。
const built=await build({logLevel:'warn',build:{
  write:false,assetsInlineLimit:20_000_000,cssCodeSplit:false,modulePreload:false,
  chunkSizeWarningLimit:8000,rollupOptions:{output:{inlineDynamicImports:true}},
}})
const outputs=built.output
const js=outputs.find(file=>file.type==='chunk'&&file.isEntry)
const css=outputs.find(file=>file.fileName.endsWith('.css'))
let html=outputs.find(file=>file.fileName==='index.html').source
if(!js||!css||outputs.length!==3) throw Error('离线包有未内联资源：'+outputs.map(f=>f.fileName).join(', '))
html=html.replace(/<script[^>]*src="[^"]+\.js"[^>]*><\/script>/,'')
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/,()=>'<style>'+css.source+'</style>')
  .replace('</head>',()=>'<script type="text/plain" id="third-party-notices">'+licenses.replace(/<\/script/gi,'<\\/script')+'</script></head>')
  .replace('</body>',()=>'<script type="module">'+js.code.replace(/<\/script/gi,'<\\/script')+'</script></body>')
if(html.includes('href="./assets/')||html.includes('src="./assets/')) throw Error('仍有需要外部请求的离线资源。')
await writeFile('delivery/复习屿.html',html)
console.log('已打包静态站点和离线 HTML。大小',Math.round(Buffer.byteLength(html)/1024),'KiB。')
