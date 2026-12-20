// 只读取 Word 97–2003 的正文。复合文档中的宏、元数据、嵌入对象和外部链接均不执行或访问。
const bad=()=>{throw Error('旧版 Word 结构不完整，或不是 Word 97–2003 文档。请另存为 DOCX，或粘贴正文。')}
const ensure=valid=>{if(!valid)bad()}
const u16=(v,n)=>{ensure(n>=0&&n+2<=v.length);return v[n]+v[n+1]*256}
const u32=(v,n)=>u16(v,n)+u16(v,n+2)*65536
const utf16=new TextDecoder('utf-16le')
const latin=new TextDecoder('windows-1252')
const END=0xfffffffe

function compound(bytes) {
  ensure(bytes.length>=512&&bytes.length<=30*1024*1024&&u32(bytes,0)===0xe011cfd0&&u32(bytes,4)===0xe11ab1a1)
  const shift=u16(bytes,30)
  ensure([9,12].includes(shift)&&u16(bytes,28)===65534&&u16(bytes,32)===6&&u32(bytes,56)===4096)
  const size=2**shift, count=Math.floor(bytes.length/size)-1
  function sector(id) {
    ensure(id<count)
    return bytes.subarray((id+1)*size,(id+2)*size)
  }
  const tables=[],total=u32(bytes,44)
  ensure(total>0&&total<=Math.ceil((count+1)*4/size)+1)
  let list=bytes.subarray(76,512),next=u32(bytes,68)
  const seen=new Set()
  while(tables.length<total) {
    for(let i=0;i<list.length&&tables.length<total;i+=4)tables.push(sector(u32(list,i)))
    if(tables.length===total)break
    ensure(!seen.has(next))
    seen.add(next)
    const block=sector(next)
    next=u32(block,size-4)
    list=block.subarray(0,size-4)
  }
  function follow(id,length,mini=false,limit=bytes.length) {
    const unit=mini?64:size
    ensure(length==null||length<=limit)
    const chain=new Set()
    while(id!==END&&(length==null||chain.size*unit<length)) {
      ensure(!chain.has(id)&&chain.size*unit<limit)
      chain.add(id)
      if(mini) {
        ensure((id+1)*unit<=small.length)
        id=u32(miniFat,id*4)
      }else {
        ensure(id<count&&Math.floor(id*4/size)<tables.length)
        id=u32(tables[Math.floor(id*4/size)],id*4%size)
      }
    }
    const data=new Uint8Array(length??chain.size*unit)
    let at=0
    for(const n of chain){
      const piece=mini?small.subarray(n*64,n*64+64):sector(n)
      data.set(piece.subarray(0,data.length-at),at)
      at+=unit
    }
    ensure(at>=data.length)
    return data
  }
  const dir=follow(u32(bytes,48),null,false,Math.min(bytes.length,4*1024*1024))
  const entries=new Map()
  // 只遍历根目录的同级树，嵌套附件中的同名 WordDocument 不能覆盖主文档。
  ensure(dir[66]===5)
  const stack=[u32(dir,76)],visited=new Set()
  while(stack.length) {
    const id=stack.pop()
    if(id===0xffffffff)continue
    const base=id*128
    ensure(id&&base+128<=dir.length&&!visited.has(id))
    visited.add(id)
    stack.push(u32(dir,base+68),u32(dir,base+72))
    if(dir[base+66]!==2)continue
    const width=u16(dir,base+64)
    ensure(width>=2&&width<=64&&width%2===0)
    const name=utf16.decode(dir.subarray(base,base+width-2))
    if(['WordDocument','0Table','1Table','EncryptedPackage'].includes(name))entries.set(name,base)
  }
  if(entries.has('EncryptedPackage'))throw Error('文件受密码保护，请先解除保护。')
  let small,miniFat
  return name=>{
    const pos=entries.get(name)
    ensure(pos)
    const n=u32(dir,pos+120)
    if(n<4096&&!small){
      small=follow(u32(dir,116),u32(dir,120))
      miniFat=follow(u32(bytes,60),u32(bytes,64)*size)
    }
    return follow(u32(dir,pos+116),n,n<4096)
  }
}

function visibleText(raw) {
  let hidden=0,chars=[]
  const fields=[]
  for(const c of raw) {
    if(c==='\x13'){fields.push(true);hidden++;continue}
    if(c==='\x14'){if(fields.at(-1)){fields[fields.length-1]=false;hidden--}continue}
    if(c==='\x15'){if(fields.pop())hidden--;continue}
    if(hidden)continue
    if(c==='\x01'||c==='\x08')chars.push('〔嵌入对象〕')
    else if(/[\r\v\f\x07]/.test(c))chars.push('\n')
    else if(c==='\t'||c>=' ')chars.push(c)
    else if(c==='\x1e')chars.push('-')
  }
  return chars.join('')
}

export function wordText(buffer) {
  const stream=compound(new Uint8Array(buffer))
  const doc=stream('WordDocument')
  ensure(u16(doc,0)===0xa5ec&&u16(doc,2)>=0xc1)
  const flags=u16(doc,10)
  if(flags&0x8100)throw Error('Word 文档受密码保护，请先解除保护再导入。')
  const table=stream(flags&512?'1Table':'0Table')
  const lw=34+u16(doc,32)*2
  const fields=lw+2+u16(doc,lw)*4
  ensure(u16(doc,lw)>=4&&u16(doc,fields)>33)
  const length=u32(doc,lw+14)
  if(length>1500000)throw Error('文档超过 150 万字，请拆分后导入。')
  const slot=fields+2+33*8
  let pos=u32(doc,slot)
  const end=pos+u32(doc,slot+4)
  ensure(end<=table.length)
  while(pos<end&&table[pos]===1)pos+=3+u16(table,pos+1)
  ensure(pos<end&&table[pos]===2)
  const block=u32(table,pos+1),pieces=(block-4)/12
  pos+=5
  ensure(pos+block<=end&&Number.isInteger(pieces)&&pieces>0&&pieces<=150000&&u32(table,pos)===0)
  // CLX 的逻辑字符区间可以对应不连续的字节。按 CP 顺序读到 ccpText 为止，不读批注或页眉。
  let cp=0
  const out=[]
  for(let i=0;i<pieces&&cp<length;i++) {
    const last=Math.min(length,u32(table,pos+(i+1)*4))
    const packed=u32(table,pos+(pieces+1)*4+i*8+2)
    const compressed=!!(packed&0x40000000)
    const start=(packed&0x3fffffff)/(compressed?2:1)
    const stop=start+(last-cp)*(compressed?1:2)
    ensure(last>=cp&&Number.isInteger(start)&&stop<=doc.length&&start>=u32(doc,24))
    out.push((compressed?latin:utf16).decode(doc.subarray(start,stop)))
    cp=last
  }
  ensure(cp===length)
  return visibleText(out.join(''))
}
