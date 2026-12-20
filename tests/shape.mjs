// 只在自动化测试进程里创建的编号和标记，供分组、分页、计分及备份断言使用。
// 不含学科题干，应用没有导入这个模块的路径。
import {templates} from '../src/lib/templates.js'

const indices=(count,fn)=>Array.from({length:count},(_,i)=>fn(i+1))
const tag=n=>'TAG_'+String(n).padStart(2,'0')
const chapters=indices(5,c=>({id:'c'+c,name:'GROUP_'+c,weight:1,
  topics:indices(3,i=>{const n=(c-1)*3+i;return {id:'t'+n,name:tag(n),keywords:[tag(n)]}})}))
const questions=indices(4,k=>indices(15,n=>{
  const id='q'+n+'-'+k
  const options=k===4?[]:['v0','v1','v2','v3']
  return {id,stem:'ID_'+id,topicId:'t'+n,options,year:null,difficulty:k===4?2:1,
    type:k===4?'blank':k===3?'multiple':'single',answer:k===4?['13']:k===3?[0,2]:[n%4],explanation:'META_'+id}
})).flat()
const papers=indices(2,p=>({id:'P'+p,name:'PAPER_'+p,
  questionIds:[...indices(15,n=>'q'+n+'-'+p),...indices(5,n=>'q'+n+'-'+(p+2))]}))
const samples=indices(3,n=>({id:'M'+n,name:'MATERIAL_'+n,unit:'段',pages:indices(3,i=>tag(n+i))}))
export default {kind:'review.content',version:1,id:'test-id',example:false,subject:'测试数据',previewSubject:'RESERVED',chapters,questions,papers,templates,samples}
