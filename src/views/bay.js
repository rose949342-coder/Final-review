// A second, quieter print at the end of the page. Fixed geometry keeps the sky and its reflection aligned.
let bay=''
export function nightBay() {
  if(bay)return bay
  let seed=731
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  const int=Math.round
  const strokes=(count,shine=false)=>seq(count,()=>{
    const distance=rnd()
    const y=401+int(228*distance)
    const x=shine?1162+(rnd()-.5)*(120+distance*320):rnd()*1630
    const w=(.1+rnd())*(shine?44:78)*(.4+distance)
    return `M${int(x-w/2)} ${y}h${int(w)}`
  })
  const coast=(points,colour,roughness)=>{
    let shape=''
    for(let i=1;i<points.length;i++){
      const [xa,ya]=points[i-1],[xb,yb]=points[i]
      for(let x=xa;x<xb;x+=4) {
        const y=ya+(yb-ya)*(x-xa)/(xb-xa)-rnd()*roughness
        shape+=` ${x} ${int(y)}`
      }
    }
    return `<path fill="${colour}" d="M0 403${shape} 1600 403Z"/>`
  }
  bay=`<svg class="bay-art" aria-hidden="true" viewBox="0 0 1600 630" preserveAspectRatio="none">
    <defs>
      <linearGradient id="bay-sky" x2="0" y2="1">
        <stop stop-color="#092b36"/><stop offset=".45" stop-color="#164650"/><stop offset=".65" stop-color="#48807d"/><stop offset="1" stop-color="#102f38"/>
      </linearGradient>
      <linearGradient id="bay-sea" x2="0" y2="1"><stop stop-color="#20545b"/><stop offset="1" stop-color="#092c35"/></linearGradient>
      <linearGradient id="bay-vignette" x2="0" y2="1"><stop stop-color="#092c35" stop-opacity="0"/><stop offset="1" stop-color="#092c35" stop-opacity=".89"/></linearGradient>
      <radialGradient id="bay-halo"><stop stop-color="#f9c77c" stop-opacity=".22"/><stop offset="1" stop-color="#f9c77c" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="630" fill="url(#bay-sky)"/>
    <g fill="#ffe9bc">${seq(96,()=>`<circle cx="${int(rnd()*1600)}" cy="${int(rnd()*332)}" r="${(.45+rnd()*1.1).toFixed(1)}" opacity="${(.25+rnd()*.7).toFixed(2)}"/>`)}</g>
    <g stroke="#9ec2b7" fill="none">
      <path d="m166 174 74-37 42 16 58-77 65 25 55-25 32 30" stroke-opacity=".28"/>
      <path stroke="#f6d29c" stroke-width="1.6" d="M161 174h10m-5-5v10m110-26h12m-6-6v12m52-77h12m-6-6v12m114-6h12m-6-6v12M1363 77h10m-5-5v10m38 133h7m-3-4v7"/>
    </g>
    <g class="bay-moon">
      <circle cx="1162" cy="209" r="197" fill="url(#bay-halo)"/>
      <circle cx="1162" cy="209" r="69" fill="#ffdf9b"/>
      <path stroke="#ffe7b2" d="M1032 232h78m-45 5h122m18-42h84m-100 6h82m-81 4h26M1099 126h20m148 10h66" stroke-opacity=".63"/>
    </g>
    ${coast([[0,228],[124,300],[193,284],[286,354],[418,331],[545,384],[645,365],[784,401],[950,401],[1080,368],[1126,395],[1323,340],[1388,355],[1536,278],[1600,300]],'#326362',7)}
    ${coast([[0,258],[95,277],[170,354],[240,325],[390,386],[490,379],[600,400],[975,402],[1020,390],[1080,401],[1208,396],[1388,336],[1450,361],[1600,267]],'#17454c',9)}
    ${coast([[0,310],[55,286],[107,318],[135,303],[260,380],[401,401],[1260,407],[1404,374],[1474,311],[1500,325],[1600,302]],'#0f343c',12)}
    <rect y="401" width="1600" height="230" fill="url(#bay-sea)"/>
    <path stroke="#9abfb5" opacity=".38" d="M0 402h1600"/>
    <path stroke="#8fbeb9" stroke-width="1.4" opacity=".28" d="${strokes(300)}"/>
    <path class="bay-shine" stroke="#ffda8d" stroke-width="1.4" opacity=".56" d="${strokes(145,true)}"/>
    <g class="bay-vessel"><g class="bay-sail">
      <path fill="#061f2b" d="M695 468q55 4 129-8l-19 19-94 1Z"/>
      <path stroke="#ffebb8" stroke-width="2.8" d="M760 347v121"/>
      <path fill="#f2e6c9" d="M752 357q-46 45-48 100l48 3Z"/>
      <path fill="#c9d8c7" d="M766 376q18 55 45 79l-45 4Z"/>
      <path fill="#ed704b" d="M762 347v12l30-6Z"/>
      <path stroke="#e2d9b5" stroke-opacity=".8" d="M649 480h168m-140 4h143m-88 6h71m14-14h20m-105 20h20m7 2h19m-44 5h37"/>
    </g></g>
    <path d="M0 550Q800 578 1600 550V630H0Z" fill="url(#bay-vignette)"/>
  </svg>`
  return bay
}
