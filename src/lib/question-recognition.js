// 只看原文的格式与作答要求。题型、选择项和答案不由资料标注模型生成。
const shortLabels=/^(?:简答|问答|简述|简要回答(?:下列问题)?|回答下列问题|简答类|简述题)$/
export function standardKind(label) {
  if(shortLabels.test(label))return '简答题'
  if(/^(?:单选|多选|单项选择|多项选择|判断|填空|是非|选择)$/.test(label))return label+'题'
  return label
}

const writing=/^(?:(?:请你|请用自己的话|请|试)\s*)?(?:简述|简答|简要(?:回答|说明|分析|概括|比较|阐述|描述|解释)|论述|阐述|简析|试述|辨析|阐明|试分析|试比较|列举|举例说明|分别(?:说明|分析|解释)|分析并|谈谈|如何理解|证明|回答(?:下列|以下)|根据.{0,50}(?:回答|说明|分析))/
const ordinary=/^(?:请|试)?(?:比较|解释|说明|为什么)/
const selectCue=/(?:请(?:选择|选出)|单选|多选|可选|正确的是|错误的是|何者正确|何者错误|以下哪|下列哪|哪一项|哪些选项)/
export function writingPrompt(text) {
  const lead=text.trimStart().slice(0,256).split('\n',1)[0]
  if(selectCue.test(lead)||/[_＿]{2,}/.test(lead))return false
  if(ordinary.test(lead)&&/(?:区别|联系|异同|下列|以下|分别)[^。？?]{0,50}[：:]?$/.test(lead)&&!/[（(]\s*[）)]/.test(lead))return true
  if(writing.test(lead)||/^(?:请|试)(?:回答|描述|分析|写出|概括|给出)/.test(lead))return true
  if(/(?:有何区别|有什么区别|有何异同|有何不同|有什么联系|的含义是什么|说明理由|举例说明)[。？?]?$/.test(lead))return true
  // “为什么…”也可能是选择题，仅在没有明显选择框或选项时推断为文字作答。
  return ordinary.test(lead)&&!/[（(]\s*[）)]|[AＡ][.．、:：)）]\s*\S+[\s\S]*[BＢ][.．、:：)）]/.test(text.slice(0,512))
}
// 单题明示的题型优先。上一个选择题分节遗漏结束标记时，明确的文字作答要求可单独生效。
export function promptKind(text,section='') {
  if(section&&!/选|choice|multiple|single/i.test(section))return section
  const lead=text.slice(0,256)
  if(section&&ordinary.test(lead.trimStart())&&!/^(?:请|试)/.test(lead.trimStart()))return section
  return writingPrompt(lead)?'简答题':section
}

// 仅匹配整行的版头、考生栏或页码。明确的题型标签、设问和答案优先保留。
const paperEnd=/(?:试卷(?:标题|名称)?|(?<!测)试题(?:册|纸)?|考试卷|测试卷|模拟卷|模拟题|考卷|真题|期[中末]考试|^[A-F]卷)(?:[（(【\[]?(?:[A-F]|[一二三四五六七八九十]+|第[一二三四五六七八九十\d]+套)卷?[)）】\]]?)?(?:\((?:闭卷|开卷|笔试)\))?$/i
const student=/^(?:学校|院系|学院|专业|年级|班级|姓名|学号|考号|座位号|准考证号|考生姓名|考生号)(?:[:_＿]|.{0,16}(?:姓名|班级|考号|学号|座位号)[:_])/
const timing=/^(?:考试时间|考试时长|答题时间|考试科目|试卷满分|满分|总分)[:：]?(?:\d|_).*(?:分|分钟|小时|分值|分数|时|年|日|点|_|\d)$/
export function paperLine(value) {
  if(!value||value.length>180)return false
  const text=value.normalize('NFKC').trim().replace(/^(?:\d{1,5}[.、)）:](?!\d)|第\s*\d{1,5}\s*题[.、:]?)\s*/,'')
  if(!text||/^(?:请|如何|下列|以下|指出|列出|设计|写出|完成|分析|阅读|判断|填写|编制|给出|讨论)|[?？!！。]|答案|解析|题干:|(?:^|\s)[AB][.、]/i.test(text)||writingPrompt(text))return false
  const compact=text.replace(/\s/g,'').replace(/^[【\[]([^】\]]+)[】\]]$/,'$1')
  if(/^[【\[]|^\((?:简答|选择|判断|填空|多选|单选|主观|解答)/.test(compact))return false
  if(/^(?:试卷名称|试卷标题|试卷名|考试科目|课程名称):[^:]{1,70}$/.test(compact))return true
  if(/^(?:第\d+页(?:[,，·/]*共\d+页)?|共\d+页(?:第\d+页)?|[-—]{1,3}\d+[-—]{1,3})$/.test(compact))return true
  if(student.test(compact)||timing.test(compact))return true
  const title=compact.replace(/(?:姓名|班级|学号|考号|考试时间|满分)[:_].*$/,'')
  return !/[:：,，;；]/.test(title)&&paperEnd.test(title.replace(/\((?:满分|共)?\d+分\)$/,''))
}

// 复制 PDF 时，卷头、考生栏和第一题有时挤在同一行。只略过已确认的前缀。
const inlineNumber=/(?:\s|(?<=[)）】_＿]))(?=(?:第\s*[0-9０-９]{1,5}\s*题|[0-9０-９]{1,5}(?:[、)）]|[.．](?![0-9０-９]))))/g
export function stripPaperHeader(line,omitted) {
  const head=line.slice(0,200)
  if(/试|卷|真题|模拟|姓名|学号|考号|班级|满分|总分|答题时间|课程名称|页/.test(head)) {
    for(const token of head.matchAll(inlineNumber)) {
      const prefix=head.slice(0,token.index).trim()
      if(prefix&&paperLine(prefix)) {
        omitted.push(prefix)
        return line.slice(token.index+token[0].length)
      }
    }
  }
  if(!paperLine(line))return line
  omitted.push(line.trim())
  return ''
}
