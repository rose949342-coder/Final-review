import JSZip from 'jszip'

// 文档解析测试在内存中构造可定位的段落和页面编号。
export async function slides(lines) {
  const zip=new JSZip()
  const ids=lines.map((_,i)=>'<p:sldId r:id="r'+i+'"/>')
  zip.file('ppt/presentation.xml','<p:root xmlns:p="ppt" xmlns:r="urn:id">'+ids.join('')+'</p:root>')
  const refs=lines.map((t,i)=>{
    zip.file('ppt/slides/slide'+i+'.xml','<slide><p><t>'+t+'</t></p></slide>')
    return '<Relationship Id="r'+i+'" Target="slides/slide'+i+'.xml"/>'
  })
  zip.file('ppt/_rels/presentation.xml.rels','<Relationships>'+refs.join('')+'</Relationships>')
  return zip.generateAsync({type:'nodebuffer'})
}
export async function paragraphs(lines) {
  const zip=new JSZip()
  zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>')
  zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map(t=>'<w:p><w:r><w:t>'+t+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>')
  return zip.generateAsync({type:'nodebuffer'})
}
export function pdf(lines) {
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+lines.map((_,i)=>(4+i*2)+' 0 R').join(' ')+'] /Count '+lines.length+' >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  for(const line of lines){
    const code='BT /F 12 Tf 24 120 Td ('+line+') Tj ET\n'
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F 3 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>','<< /Length '+code.length+' >>\nstream\n'+code+'endstream')
  }
  let body='%PDF-1.4\n'
  let xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'
  for(const [i,obj] of objects.entries()){
    xref+=String(body.length).padStart(10,'0')+' 00000 n \n'
    body+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
  }
  return Buffer.from(body+xref+'trailer\n<< /Root 1 0 R /Size '+(objects.length+1)+' >>\nstartxref\n'+body.length+'\n%%EOF\n')
}
