import {readFile,readdir,writeFile} from 'node:fs/promises'
import {relative,join} from 'node:path'
import {createHash} from 'node:crypto'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
// 只发布正式程序、空表、使用说明及不含用户数据的源码。
const template='教研模板/题库空表.csv'
const lines=(await readFile('delivery/'+template,'utf8')).trim().split(/\r?\n/)
assert.equal(lines.length,1,'教研空表只能含有表头。')
assert.ok(lines[0].startsWith('学科,章节,知识点,'))
const files=async dir=>(await readdir(dir,{recursive:true,withFileTypes:true})).filter(e=>e.isFile())
  .map(e=>relative('.',join(e.parentPath,e.name)).replaceAll('\\','/')).sort()
const source=['.gitignore','.gitattributes','.github/workflows/pages.yml','README.md','docs/cover.jpg','package.json','package-lock.json','index.html','vite.config.js','delivery/'+template]
for(const dir of ['src','scripts','tests']) source.push(...(await files(dir)).filter(f=>/\.(m?js|svg|woff|html|css|py)$/.test(f)||f==='src/assets/OFL.txt'||f==='src/assets/island.webp'))
const base='delivery/'
const list=['交付说明.html','复习屿.html','操作演示.mp4',template,'复习屿-静态站点.zip','复习屿-源码.zip']
for(const name of ['复习屿.html','交付说明.html']) {
  const html=await readFile(base+name,'utf8')
  assert.doesNotMatch(html,/体验高等数学|示例题库|演示进度包|示例内容包|先试一题|fake-indexeddb/)
}
const check=async(raw,entries,prefix)=>{
  const uploaded=await JSZip.loadAsync(raw,{checkCRC32:true})
  const names=Object.values(uploaded.files).filter(f=>!f.dir).map(f=>f.name)
  assert.deepEqual(names.sort(),[...entries].sort())
  for(const name of names) {
    const built=await uploaded.file(name).async('nodebuffer')
    assert.ok(built.equals(await readFile(prefix+name)),'解压文件不一致 '+name)
  }
}
async function bundle(name,entries,prefix) {
  const zip=new JSZip()
  for(const file of entries) {
    const compression=/\.(mp4|zip|webp|docx|pptx|pdf)$/.test(file)?'STORE':'DEFLATE'
    zip.file(file,await readFile(prefix+file),{compression})
  }
  const output=await zip.generateAsync({type:'nodebuffer',compressionOptions:{level:7}})
  await check(output,entries,prefix)
  await writeFile(base+name,output)
  console.log('✓ '+name+' · '+entries.length+' 项 · '+(output.length/1048576).toFixed(2)+' MiB · SHA-256 '+createHash('sha256').update(output).digest('hex'))
}
await check(await readFile(base+'复习屿-静态站点.zip'),(await files('dist')).map(s=>s.slice(5)),'dist/')
await bundle('复习屿-源码.zip',source,'')
await bundle('复习屿-完整交付包.zip',list,base)
