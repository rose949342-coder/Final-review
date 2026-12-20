import {readdir,readFile} from 'node:fs/promises'

export async function notices() {
  const lock=JSON.parse(await readFile('package-lock.json','utf8'))
  const sections=[]
  sections.push(await readFile('src/assets/OFL.txt','utf8'))
  for (const [dir,info] of Object.entries(lock.packages)) {
    if(!dir||info.dev||dir.includes('@napi-rs/')) continue
    const files=(await readdir(dir)).filter(f=>/^(licen[cs]e|notice|copying)(\.|$)/i.test(f))
    if(dir.endsWith('/pdfjs-dist')) files.push('cmaps/LICENSE')
    const label=dir.replace('node_modules/','')+' '+info.version+'  ·  '+info.license
    const texts=await Promise.all(files.map(file=>readFile(dir+'/'+file,'utf8')))
    if(dir.endsWith('/isarray')) texts.push((await readFile(dir+'/README.md','utf8')).split('## License')[1])
    sections.push(label+'\n\n'+texts.join('\n').trim())
  }
  return '复习屿 / Third-party notices\n\n'+sections.join('\n\n'+'─'.repeat(64)+'\n\n')
}
