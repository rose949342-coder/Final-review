import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {validateContent,readPackage} from '../src/lib/validate.js'
import {emptyCourse} from '../src/lib/courses.js'
import {indexContent} from '../src/lib/study.js'

import {needsModel} from '../src/lib/items.js'

const file=process.argv[2]
const pack=file?readPackage(JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''))).content:
  validateContent(emptyCourse('选择学科'))
const {q,topics}=indexContent(pack)
if(!file) {
  assert.equal(pack.example,false)
  for(const key of ['chapters','questions','cards','samples','papers'])assert.equal(pack[key]?.length||0,0)
}
console.log(`${file?pack.subject:'初始工作区'} · ${pack.chapters.length} 章 / ${topics.length} 个知识点 / ${q.size} 道原题 / 其中 ${[...q.values()].filter(needsModel).length} 道需模型判分 / ${pack.papers.length} 套卷`)
