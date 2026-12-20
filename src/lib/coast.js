// A small coastal print. All distances on the island are measured from the waterline.
export const palettes={
  day:{sky:'#f8f7ef',air:'#f4f4eb',mist:'#f6f6ee',faint:'#c9d9d0',far:'#9ebeb7',sea:'#236567',light:'#6ea19a',mid:'#347879',shadow:'#1c5257',ink:'#0e393e',bright:'#faf6db',wall:'#fffae7',shade:'#c6d8ca',dusk:'#9abcb0',roof:'#bf4a30',sun:'#ed7049',shine:'#ffae62',paper:'#fffdf5',stars:false},
  dusk:{sky:'#e9dccb',air:'#ffe3be',mist:'#ffe6c1',faint:'#e3b89b',far:'#c39683',sea:'#705760',light:'#c28f76',mid:'#836264',shadow:'#543f4a',ink:'#352f41',bright:'#ffe6ad',wall:'#ffe9ca',shade:'#e0b398',dusk:'#aa8075',roof:'#a44034',sun:'#e35336',shine:'#ffae47',paper:'#ffedda',stars:false},
  night:{sky:'#0f2532',air:'#1c3e4d',mist:'#34596a',faint:'#3c6472',far:'#2b5162',sea:'#71b4bc',light:'#82c9bf',mid:'#315964',shadow:'#163a48',ink:'#081e29',bright:'#f9cb80',wall:'#d3e6d7',shade:'#82a6a4',dusk:'#587c79',roof:'#be613d',sun:'#ffdf9e',shine:'#ffd792',paper:'#a6e0d5',stars:true}
}
export const tau=Math.PI*2
export function seeded(key) {
  let k=key|0
  return ()=>((k=Math.imul(k,1664525)+1013904223|0)>>>0)/4294967296
}
export function framing(w,h,strip=false) {
  const slim=!strip&&matchMedia('(max-aspect-ratio:1/1)').matches
  const compact=strip&&w<680
  const s=strip?Math.min(w/(compact?1280:1120),h/(compact?490:476))
    :slim?Math.min(w/642,h/1300):Math.min(w/1310,h/800)
  const x=strip?w-s*(compact?314:373):slim?w*.598:w*.707
  const y=strip?h*.805:slim?h*.741:h*.655
  return {x,y,s,slim,w,h,strip,sunX:x+s*99,sunY:y-s*226,r:s*119}
}
function grain(ctx,w,h,p,rnd) {
  // Small repeating, transparent fibres keep texture independent of viewport resolution.
  const tile=document.createElement('canvas')
  tile.width=tile.height=206
  const t=tile.getContext('2d'), im=t.createImageData(tile.width,tile.height)
  for(let i=0;i<im.data.length;i+=4) {
    const tone=rnd()<.52?11:255
    im.data[i]=tone;im.data[i+1]=tone;im.data[i+2]=tone
    im.data[i+3]=rnd()*(p.stars?9:10)
  }
  t.putImageData(im,0,0)
  ctx.fillStyle=ctx.createPattern(tile,'repeat')
  ctx.fillRect(0,0,w,h)
}

function kit(c,rnd){
  const path=(d,fill,line,width=1)=>{
    const a=new Path2D(d)
    if(fill){c.fillStyle=fill;c.fill(a)}
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke(a)}
    return a
  }
  const stroke=(d,ink,width=1)=>path(d,null,ink,width)
  const dot=(x,y,r,color)=>{
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,tau)
    c.fill()
  }
  const box=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)}
  const line=(x,y,u,v,ink,width=1)=>{
    c.strokeStyle=ink;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  const layer=(alpha,f)=>{c.save();c.globalAlpha*=alpha;f();c.restore()}
  const mask=(shape,f)=>{c.save();c.clip(shape);f();c.restore()}
  function flecks(n,cx,cy,rx,ry,color,a=1,len=1,step=1) {
    c.fillStyle=color
    // Preserve the seeded composition while combining subpixel marks on distant trees.
    const width=a*Math.sqrt(step)
    for(let i=0;i<n;i++){
      const angle=rnd(),distance=rnd(),scale=rnd()
      if(i%step)continue
      const theta=angle*tau,k=Math.sqrt(distance)
      const t=(.18+scale)*width
      c.fillRect(cx+k*Math.cos(theta)*rx,cy+k*Math.sin(theta)*ry,t*len,t)
    }
  }
  return {path,stroke,dot,box,line,layer,mask,flecks}
}

function paintSky(c,f,p,draw,rnd) {
  const {x,y,w,h,s,sunX,sunY,r,strip}=f
  const {line,dot,layer,mask,flecks}=draw
  const sky=c.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,p.sky);sky.addColorStop(y/h,p.air);sky.addColorStop(1,p.sky)
  c.fillStyle=sky
  c.fillRect(0,0,w,h)
  if(p.stars) {
    for(let j=0;j<w*y/1650;j++){
      c.globalAlpha=rnd()*.63+.18
      dot(w*rnd(),y*rnd(),.24+rnd()*.66,p.paper)
    }
    c.globalAlpha=1
    const halo=c.createRadialGradient(sunX,sunY,r*.9,sunX,sunY,r*1.85)
    halo.addColorStop(0,'#ffdd9924');halo.addColorStop(1,'#ffdf9900')
    c.fillStyle=halo;c.fillRect(0,0,w,h)
  }
  // The sun is a screen of dots around the rim with fine dry-brush gaps at the base.
  c.save()
  c.translate(sunX,sunY)
  const circle=new Path2D();circle.arc(0,0,r,0,tau)
  c.fillStyle=p.sun;c.fill(circle)
  mask(circle,()=>{
    const glow=c.createLinearGradient(0,-r,0,r)
    glow.addColorStop(0,p.sun);glow.addColorStop(1,p.shine)
    c.fillStyle=glow;c.fillRect(-r,-r,r*2,r*2)
    layer(.48,()=>flecks(strip?4800:17800,0,0,r,r,p.sun,s*1.25,1.5))
    layer(.45,()=>flecks(strip?2000:9100,0,0,r,r,p.air,s*.94,1.3))
    for(let j=0;j<22;j++){
      const b=r*(.06+rnd()*.88)
      const a=(rnd()>.5?-1:1)*r
      line(a,b,a*(.2+rnd()*.88),b-.65*s,p.air,s*(.3+rnd()*1.9))
    }
  })
  layer(.78,()=>{
    for(let i=0;i<(strip?300:1750);i++){
      const ang=rnd()*tau,dist=r+Math.pow(rnd(),5)*r*.10
      dot(dist*Math.cos(ang),dist*Math.sin(ang),s*(.25+rnd()*.64),p.sun)
    }
  })
  c.restore()
  if(!strip) {
    // Long, nearly horizontal striations pick up the light above the headlands.
    for(let j=0;j<18;j++){
      const cx=x+(rnd()-.45)*w*.83,cy=y-(30+rnd()*185)*s
      if(cx<x-w*.25&&cy<y-70*s) continue
      layer(p.stars?.09:.45,()=>flecks(190,cx,cy,(35+110*rnd())*s,1+s*rnd()*4,p.paper,.7*s,11))
    }
  }
}

function headlands(c,f,p,draw,rnd) {
  const {x,y,w,s,slim}=f
  const {box,layer,mask,line,flecks,path}=draw
  function ridge(origin,length,height,depth,color,flip=false) {
    c.save()
    c.translate(origin,y-depth)
    if(flip)c.scale(-1,1)
    const count=Math.ceil(length/1.75),verts=[]
    let n=0
    c.beginPath();c.moveTo(-1,0)
    for(let i=0;i<=count;i++) {
      const u=i/count
      n=n*.9+(rnd()-.5)*height*.09
      const h=height*(.53+.2*Math.sin(8*u+.21)+.16*Math.cos(21*u-1.8)+.085*Math.cos(51*u+1.4)+.046*Math.sin(115*u))*(1-u**2.4)+n
      const v=Math.max(0,h*(1-u**7))
      verts.push(v); c.lineTo(u*length,-v)
    }
    c.lineTo(length,0);c.closePath()
    c.fillStyle=color;c.fill()
    layer(.65,()=>{
      for(let j=0;j<count*9;j++){
        const ix=~~(rnd()*count)
        box(ix*length/count,-verts[ix]+(rnd()-.5)*height*.12,rnd()*1.35,rnd()*1.2,color)
      }
    })
    layer(.45,()=>{
      for(let j=0;j<count*13;j++){
        const ix=~~(rnd()*count)
        box(ix*length/count,-verts[ix]*(rnd()**1.7),rnd()*3.8,.25+rnd()*.7,p.air)
      }
    })
    for(let j=1;j<10;j++) {
      const a=rnd()*.28*length
      line(a,j*.8,(.28+rnd()*.8)*length,j*.8,p.faint,rnd()*.7)
    }
    c.restore()
  }
  const a=Math.max(s,.54)
  layer(.69,()=>ridge(-2,w*(slim?.54:.32),a*42,a*9,p.faint))
  layer(.76,()=>ridge(w+1,w*.52,84*a,11*a,p.faint,true))
  layer(.82,()=>ridge(w+1,w*.29,78*a,6*a,p.far,true))
  layer(.86,()=>ridge(-1,w*(slim?.22:.15),58*a,2*a,p.far))
  layer(.36,()=>ridge(x-310*s,203*s,31*a,4*a,p.far,true))
  layer(.65,()=>line(0,y+.5,w,y+.5,p.far,.7))
  layer(.58,()=>flecks(Math.min(4600,w*4),w*.5,y+8,w*.68,9,p.far,.82,8))
  if(f.strip) return
  // A small two-sail boat gives the tower its scale.
  c.save()
  c.translate(slim?Math.min(w*.145,w*.598-s*329):w*.36,y+s*20)
  c.scale(a,a)
  path('M-20 0 Q-2 1 19 -2 L12 3 H-13Z',p.ink)
  line(-1,-46,-1,0,p.shadow,.84)
  path('M-3 -42 Q-21 -19 -17 -4 L-3 -3Z',p.shadow)
  path('M1 -36 14 -5 1 -5Z',p.light)
  path('M0 -46 8 -44 0 -42Z',p.roof)
  line(-16,-4,-3,-5,p.wall,.8)
  layer(.48,()=>flecks(120,-3,8,15,4,p.sea,1,3))
  c.restore()
}

function lighthouse(c,p,draw,rnd) {
  const {path,stroke,dot,box,line,layer,mask,flecks}=draw
  // Mortared foot, tapering cylinder, three inset lights.
  box(-27,-14,54,15,p.ink)
  const walls=path('M-23 -9 -14 -138 Q-1 -144 14 -138 L23 -9 Q0 -3 -23 -9Z',p.wall,p.ink,1.6)
  mask(walls,()=>{
    path('M-20 -144 -4 -144 -7 -7 -30 -7Z',p.dusk)
    path('M-4 -144 3 -144 6 -5 -7 -5Z',p.shade)
    for(const top of [-127,-69]){
      path('M-28 '+top+' q28 7 56 0 v22 q-28 7 -56 0Z',p.sun)
      path('M-24 '+top+' q9 3 19 3 v22 q-11 0 -20 -3Z',p.roof)
    }
    layer(.65,()=>flecks(1300,-16,-72,12,90,p.ink,1))
    layer(.50,()=>flecks(750,10,-66,15,78,p.wall,.9))
    for(let j=0;j<48;j++){
      const b=-rnd()*127-9
      line(-19,b,-19+rnd()*17,b+1,p.shadow,.34)
    }
  })
  path('M-24 -9q24 4 48 0v9h-48Z',p.shadow,p.ink)
  for(const [cx,cy] of [[6,-96],[-6,-71],[7,-39]]) {
    box(cx-3.6,cy-1,7.2,12,p.shade)
    box(cx-2.1,cy,4.2,9,p.ink)
    line(cx-3.8,cy+9,cx+2.8,cy+9,p.shadow,1.2)
  }
  path('M-4 -6v-14q6 -8 12 0v14Z',p.ink)
  line(-2,-18,-2,-7,p.wall,.7)
  // Corbelled balcony with individual balusters, lamp and copper roof.
  path('M-21 -149H21L14 -136H-14Z',p.shadow,p.ink,1.7)
  path('M-14 -138H14L19 -146H-12Z',p.shade)
  for(let i=-17;i<=17;i+=7)line(i,-146,i*.8,-137,p.ink,1.35)
  box(-23,-150,46,4,p.ink)
  box(-15,-151,30,1,p.bright)
  box(-12,-175,24,24,p.ink)
  box(-9.5,-172,19,17,p.bright)
  box(-8,-171,3,16,p.shine)
  box(-1,-171,6,16,p.paper)
  for(const i of [-5.5,4.5])line(i,-173,i,-155,p.ink,1.1)
  line(-12,-163,12,-163,p.ink,.95)
  for(let i=-22;i<=22;i+=5.5)line(i,-158,i,-148,p.ink,1)
  stroke('M-23 -158H23 M-22 -154H22',p.ink,1)
  path('M-17 -176Q-14 -185 -2 -190L2 -190Q12 -185 17 -176Z',p.roof,p.ink,1.6)
  path('M-5 -176Q-4 -185 1 -189Q11 -186 16 -176Z',p.sun)
  stroke('M-18 -175H18 M0 -189V-208',p.ink,2)
  dot(0,-190,2.6,p.ink)
  dot(0,-207,1.6,p.ink)
  path('M1 -206Q8 -210 17 -205L1 -202Z',p.roof)
}

function pine(c,p,draw,rnd,ox,oy,size,flip=1) {
  const {path,line,layer,flecks}=draw
  const detail=size*c.getTransform().a
  const step=detail<.23?6:detail<.49?3:1
  c.save();c.translate(ox,oy);c.scale(size*flip,size)
  path('M-8 0 Q4 -16 -3 -34 Q-18 -55 3 -76 L11 -85 Q-8 -57 3 -40 Q17 -14 4 1Z',p.ink)
  function leaf(x,y,r) {
    for(let j=0;j<18;j++){
      const dx=(rnd()-.5)*r*1.2,dy=(rnd()-.5)*r*.38
      c.fillStyle=j<12?p.ink:p.shadow
      c.beginPath()
      c.ellipse(x+dx,y+dy-j*.23,r*(.2+rnd()*.35),r*(.15+rnd()*.125),-.10,0,tau)
      c.fill()
    }
    flecks(385,x,y-2,r*1.2,r*.46,p.ink,1.6,1.5,step)
    flecks(120,x,y-r*.3,r,r*.29,p.mid,1.3,1.8,step)
    layer(.55,()=>flecks(90,x+2,y-r*.28,r,.31*r,p.shade,.85,1.2,step))
  }
  for (const [x,y,b,r] of [[-34,-45,-25,18],[29,-47,-28,22],[41,-70,-55,23],[-18,-73,-48,25],[4,-80,-54,19],[10,-94,-64,29]]){
    path('M-1 '+b+' Q'+x+' '+(b-8)+' '+x+' '+y+' Q'+(x*.85)+' '+(b-18)+' -2 '+(b-6)+'Z',p.ink)
    line(x*.56,b-12,x+9,y-7,p.ink,2.6)
    leaf(x,y,r)
  }
  c.restore()
}
function cottage(c,p,draw,rnd) {
  const {path,line,box,mask,flecks}=draw
  const walls=path('M-3 1V-32L15 -51 34 -32H68V1Z',p.wall,p.ink,1.6)
  path('M-2 0V-32L15 -50 33 -33V0Z',p.shade)
  mask(walls,()=>flecks(700,18,-7,48,40,p.dusk,.93))
  box(48,-62,7,15,p.shadow)
  box(46,-63,11,3,p.ink)
  path('M-9 -30 14 -55H53L76 -30H34L15 -50 -2 -30Z',p.roof,p.ink,1.6)
  path('M16 -53H51L70 -32H37Z',p.sun)
  for(let i=19;i<53;i+=4)line(i,-52,i+16,-32,p.roof,.9)
  for(const x of [4,22,43,58]) {
    box(x,-21,6,10,p.shadow)
    box(x+1,-19,3.5,6,p.bright)
    box(x-1,-12,8,1,p.ink)
  }
  box(12,-19,8,19,p.ink)
  box(13,-17,2,13,p.mid)
  box(12,-34,5,6,p.ink)
  line(-4,-1,70,-1,p.shadow,3)
}
function island(c,f,p,draw,rnd) {
  const {path,dot,line,stroke,mask,layer,box,flecks}=draw
  const {x,y,s}=f
  c.save()
  c.translate(x,y+9*s);c.scale(s,s)
  // Flat bands in the distance, trees behind the keeper's house.
  path('M-262 2L-247 -11 -211 -20 -192 -32 -128 -47 -87 -72 -47 -83 30 -91 91 -89 114 -80 153 -76 192 -54 234 -37 264 -12 293 -7 309 4Z',p.mid)
  for(let i=0;i<14;i++){
    const k=83+rnd()*125
    pine(c,p,draw,rnd,k,-88+(k-84)*.33,rnd()*.32+.17,rnd()>.5?1:-1)
  }
  pine(c,p,draw,rnd,130,-81,.91,-1)
  pine(c,p,draw,rnd,180,-62,.63)
  pine(c,p,draw,rnd,-135,-60,.45)
  pine(c,p,draw,rnd,-111,-78,.67,-1)
  pine(c,p,draw,rnd,-77,-99,.35)
  c.save();c.translate(39,-92);c.scale(.85,.85);cottage(c,p,draw,rnd);c.restore()
  c.save();c.translate(0,-104);lighthouse(c,p,draw,rnd);c.restore()
  const rock=path('M-278 4 -267 -9 -252 -11 -232 -28 -207 -31 -197 -52 -180 -54 -157 -68 -145 -65 -136 -81 -110 -82 -98 -94 -76 -101 -60 -99 -41 -110 -11 -108 10 -110 43 -104 61 -93 112 -89 146 -82 165 -69 181 -70 191 -58 226 -53 235 -42 247 -38 259 -26 279 -22 291 -10 315 -6 327 4Z',p.shadow,p.ink,.72)
  mask(rock,()=>{
    // Broken planes of rock alternate broad shadow and thin engraved highlights.
    for(let i=0;i<440;i++) {
      const a=-298+rnd()*608,b=-108+rnd()*110, w=3+rnd()*41,h=7+rnd()*47
      const lean=(a>0?.53:-.65)*h + (rnd()-.5)*26
      const v=a+lean
      const ink=[p.ink,p.shadow,p.shadow,p.mid,p.mid,p.light,p.ink,p.shadow][i%8]
      path('M'+a+' '+b+'l'+w+' -5 '+lean+' '+h+' -'+w+' '+(rnd()*12-5)+'Z',ink)
      for(let j=0;j<5;j++){
        const a0=a+rnd()*(w*.63)
        line(a0,b,a0+lean*.94,b+h*(rnd()*.64+.27),j===0?p.far:p.ink,rnd()*1.18+.19)
      }
    }
    const grass=path('M-251 -101L-180 -41Q-124 -63 -73 -65L-49 -53 -12 -47 30 -35 66 -42 117 -68 156 -53 187 -60 249 -27 318 -55 300 -166H-285Z',p.mid)
    mask(grass,()=>{
      path('M-200 -58 Q-50 -140 107 -92 L156 -85 64 -68 -15 -74 -92 -87Z',p.light)
      path('M70 -95Q78 -75 11 -73L53 -87 -4 -96Z',p.dusk)
      for(let i=0;i<9000;i++){
        const a=-230+rnd()*466,b=-120+rnd()*85
        box(a,b,rnd()*2,.36+rnd()*1.1,[p.dusk,p.ink,p.shadow,p.shade][i%4])
      }
    })
    path('M7 -106 Q-83 -88 3 -71 Q68 -53 26 -2H69 Q97 -56 19 -75 Q-48 -87 11 -105Z',p.shade)
    stroke('M7 -106 Q-83 -88 3 -71 Q68 -53 26 -2',p.ink,1.9)
    for(let j=0;j<13;j++) {
      const t=j/13
      const a=64-114*(t-.43)**2
      const b=-67+64*t
      line(a-19-12*t,b,a-1+15*t,b+2,p.ink,1.3)
    }
    layer(.68,()=>flecks(12000,3,-54,330,68,p.ink,1.3))
    layer(.6,()=>flecks(6800,3,-51,330,65,p.shade,.9))
  })
  for (let i=0;i<74;i++) {
    const a=-202+rnd()*436
    const b=-103+.00125*a*a+Math.sin(a*.068)*4
    if((a>-28&&a<98)||b>-35)continue
    const r=4+10*rnd()
    dot(a,b,r,p.shadow)
    flecks(110,a,b,r*1.6,r*1.36,p.ink,1.45)
    flecks(38,a,b-4,r,r*.9,p.mid,1.2,1.8)
  }
  for(const [k,h] of [[-117,-80],[23,-91],[82,-88]]) {
    const by=k===23?-7:5
    for(let j=0;j<7;j++)line(k+j*7,h+by*j/6,k+j*7,h+by*j/6-8,p.wall,1.6)
    line(k,h-5,k+42,h-5+by,p.wall,1.06)
  }
  for(let j=0;j<105;j++){
    const w=3+rnd()*27,b=rnd()*10-1,a=(rnd()-.46)*653
    const h=3+rnd()*14*(a>4?.8:1)
    path('M'+a+' '+b+' l'+w*.3+' -'+h+' '+w*.45+' '+h*.15+' '+w*.5+' '+h*.85+'Z',j%3?p.ink:p.mid)
    line(a+w*.35,b-h,a+w*.74,b-h*.88,p.far,.81)
  }
  for(let j=0;j<420;j++){
    const a=(rnd()-.47)*691,b=4+rnd()**2*28
    line(a,b,a+1+rnd()*37,b+(rnd()-.5),[p.shadow,p.air,p.light,p.sea,p.air][j%5],.32+1.18*rnd())
  }
  c.restore()
}

// Reuse only the latest small home-page illustration. Never pin the full screen artwork.
let lastStrip
export function printCoast(canvas,frame,mode='day',pixelRatio=1) {
  const {w,h}=frame
  const p=palettes[mode],rnd=seeded(51719)
  canvas.width=Math.max(1,Math.round(w*pixelRatio))
  canvas.height=Math.max(1,Math.round(h*pixelRatio))
  const c=canvas.getContext('2d',{alpha:false})
  const key=frame.strip&&canvas.width*canvas.height<=1200000?`${w}-${h}-${mode}-${pixelRatio}`:null
  if(key&&lastStrip?.key===key) {
    c.drawImage(lastStrip.image,0,0)
    return
  }
  c.scale(pixelRatio,pixelRatio)
  c.lineCap='round';c.lineJoin='round'
  const draw=kit(c,rnd)
  paintSky(c,frame,p,draw,rnd)
  headlands(c,frame,p,draw,rnd)
  island(c,frame,p,draw,rnd)
  grain(c,w,h,p,rnd)
  if(key) {
    const image=lastStrip?.image||document.createElement('canvas')
    image.width=canvas.width
    image.height=canvas.height
    image.getContext('2d',{alpha:false}).drawImage(canvas,0,0)
    lastStrip={key,image}
  }
}
