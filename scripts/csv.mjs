import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import Papa from 'papaparse'
import {types} from '../src/lib/study.js'
import {validateContent} from '../src/lib/validate.js'
const names=Object.fromEntries(Object.entries(types).map(([id,name])=>[name,id]))
const letters=[...'ABCDEFGHIJ']
const headings=['题目ID','知识点ID','年份','难度','题型','题干',...letters,'答案','解析']
export function toCSV(questions) {
  return '\uFEFF'+Papa.unparse([headings,...questions.map(q=>[
    q.id,q.topicId,q.year??'',q.difficulty,types[q.type],q.stem,
    ...letters.map((_,i)=>q.options[i]??''),
    q.type==='blank'?q.answer.join('|'):q.answer.map(n=>letters[n]).join(''),q.explanation
  ])])
}
export function fromCSV(text) {
  const csv=Papa.parse(text.replace(/^\uFEFF/,''),{delimiter:',',header:true,skipEmptyLines:'greedy',transformHeader:s=>s.trim()})
  if(csv.errors.length) throw Error('无法读取 CSV。'+csv.errors[0].message)
  for (const name of headings) if(!csv.meta.fields.includes(name)) throw Error('缺少列 '+name)
  return csv.data.map((row,k)=>{
    const type=names[row.题型.trim()]||row.题型.trim()
    const options=letters.map(l=>row[l].trim())
    while(options.length&&!options.at(-1)) options.pop()
    if (options.includes('')) throw Error('第 '+(k+1)+' 题有空缺选项，请从 A 开始连续排列。')
    const answer=type==='blank'?row.答案.split('|').map(a=>a.trim()):
      [...row.答案.toUpperCase().replace(/[\s,、，|]/g,'')].map(l=>letters.indexOf(l))
    return {id:row.题目ID.trim(),topicId:row.知识点ID.trim(),year:row.年份.trim()?Number(row.年份):null,
      difficulty:Number(row.难度),type,stem:row.题干,options,answer,explanation:row.解析}
  })
}
if (resolve(process.argv[1])===resolve(import.meta.dirname,'csv.mjs')) {
  const [structure,table,to]=process.argv.slice(2)
  if(!structure&&!table) {
    await mkdir('delivery/教研模板',{recursive:true})
    await writeFile('delivery/教研模板/题库空表.csv','\uFEFF'+Papa.unparse([['学科','章节','知识点','年份','难度','题型','题干',...letters,'答案','解析']])+'\r\n')
    console.log('已生成仅含列名的题库空表，可在资料导入中使用。')
  } else {
    if(!table||!to) throw Error('用法：npm run csv -- 结构.json 题库.csv 输出.json')
    const catalog=JSON.parse((await readFile(structure,'utf8')).replace(/^\uFEFF/,''))
    const questions=fromCSV(await readFile(table,'utf8'))
    const output=validateContent({...catalog,questions})
    await writeFile(to,JSON.stringify(output,null,2)+'\n',{flag:'wx'})
    console.log('校验完成，共 '+questions.length+' 题。已生成 '+to+'。')
  }
}
