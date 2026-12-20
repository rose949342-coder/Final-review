import {framing,printCoast,seeded,palettes,tau} from './coast.js'

const {sin,cos,abs,exp,sqrt,min,max}=Math
const clamp=n=>max(0,min(1,n))
const motion=()=>window.matchMedia('(prefers-reduced-motion: reduce)')

// Project rows of sea particles from the horizon into the foreground.
// Fixed phase offsets keep the pattern coherent when the browser drops a frame.
function waterField(f) {
  const {w,h,y,strip}=f
  const rand=seeded(72367)
  const rows=strip?27:Math.round(min(89,max(42,h*.094)))
  // Bound the number of columns even on ultrawide and 4K displays.
  const spacing=strip?3.3:max(3.4,w*rows/39100)
  const lines=[]
  for(let row=0;row<rows;row++){
    const z=(row+.5)/rows
    const size=strip?.64:clamp(w/1240)*.35+.77
    const pitch=spacing*(.69+z*.85)
    const n=Math.ceil((w+52)/pitch)
    const points=new Float32Array(n*4)
    for(let j=0;j<points.length;j+=4) {
      points[j]=-26+pitch*(j/4+rand()*.41)
      points[j+1]=(rand()-.5)*(.68+z*2.6)
      points[j+2]=size*(.54+z*.97)*(.47+rand())
      points[j+3]=rand()
    }
    lines.push({z,points,deep:y+(h-y)*z**1.35*(strip?1.3:.902),seed:rand()})
  }
  return lines
}
// Quantize a shared wave phase rather than evaluating six trig functions per grain.
// The maximum angular error is below .0004 radians (less than a tenth of a pixel).
const waveScale=16384/tau
const sinTable=Float32Array.from({length:16384},(_,i)=>sin(i/waveScale))
const swellSin=angle=>sinTable[(angle*waveScale)&16383]
function sea(c,f,p,field,t,mouse,rings) {
  const {w,h,y:horizon,slim,sunX,strip}=f
  const range=h-horizon
  const amp=strip?range*.093:min(w*.054,range*.154)
  const distance=slim?92:137
  const glow=p.stars?p.sun:p.shine
  for(const {z,points,deep,seed} of field) {
    const intensity=(.31+seed*.66)*(strip?.74:1.18)*(1-.155*z)
    const swell=amp*Math.pow(z,1.52)
    const depth=clamp((1-z)*5.6)
    const tint=seed<.42?p.sea:seed<.62?p.light:p.stars?p.paper:p.mid
    const A=3.8*z+t*.24
    const B=8*z-t*.36+tau/4
    const D=18*z+t*.82
    c.fillStyle=tint
    for(let i=0;i<points.length;i+=4){
      let x=points[i]
      const u=x/w
      const phase=(x/(slim?83:159))
      const short=swellSin(phase*3.13+D+swellSin(z*8+phase*1.3+t*.48))
      const wave=swellSin(phase*1.71+A)+.55*swellSin(phase*2.34+B)+.33*short
      let y=deep+swell*(wave*.63+.20*swellSin(u*13.4-z*4.2+t*.21)) + points[i+1]+ z*swellSin(z*18.7+phase*6.5+t)
      const reflection=Math.abs(x-sunX+short*z*33)<(13+(z*85))*points[i+3] && seed>.38
      const guide=clamp((y-horizon)/(strip?10:26))
      const fade=strip?1:clamp((h-y-h*.062)/(range*.20))
      const size=points[i+2]
      const a=intensity*(.69+short*.21+.29*wave)*depth*fade*guide
      if(a<.04)continue
      if(x>f.x-f.s*310&&x<f.x+f.s*325&&y<horizon+f.s*15)continue
      x+=swellSin(phase+t*.56+z*15)*4*z
      let active=0
      if(mouse.power>.001) {
        const dx=x-mouse.x,dy=y-mouse.y
        const q=dx*dx+dy*dy*1.4
        if(q<distance*distance) {
          const k=(1-sqrt(q)/distance)**2*mouse.power
          x+=dx*k*1.36
          y+=dy*k*1.6-k*14
          active=k
        }
      }
      for(let j=0;j<rings.length;j++) {
        const ripple=rings[j]
        const dx=x-ripple.x,dy=y-ripple.y
        if(abs(dx)>ripple.radius+46||abs(dy)*1.59>ripple.radius+46)continue
        const r=sqrt(dx*dx+dy*dy*2.55)
        const wavelet=r-ripple.radius
        if(abs(wavelet)<46) {
          const v=cos(wavelet*.113)*exp(-wavelet*wavelet/570)*ripple.power
          y+=v*14
          x+=v*8*dx/(r+1)
          active+=Math.abs(v)*.86
        }
      }
      c.globalAlpha=clamp(a*(1+active*1.4)+(reflection?.22:0))
      const golden=(reflection||active>.57)
      if(golden)c.fillStyle=glow
      const thick=size*(1+active*.7)
      c.fillRect(x,y,max(.8,thick*(reflection?3.3:1.42)),max(.77,thick))
      if(golden)c.fillStyle=tint
    }
  }
  c.globalAlpha=1
}

function birds(c,f,p,t,hover) {
  const flock=[[-284,-245,11],[-234,-221,8.3],[-194,-239,6.5],[-142,-180,4.2],[219,-161,5],[247,-175,6.7]]
  c.save()
  c.translate(f.x,f.y)
  c.scale(f.s,f.s)
  c.lineCap='round'
  for(const [j,[u,v,r]] of flock.entries()){
    const a=t*.26+j*.88
    let x=u+20*sin(a)+7*cos(t*.34+j*1.1)
    let y=v+8*cos(a)-4*sin(t*.49+j)
    const dx=x-(hover.x-f.x)/f.s,dy=y-(hover.y-f.y)/f.s
    const k=hover.power*clamp(1-sqrt(dx*dx+dy*dy)/160)
    x+=dx*k*.5;y-=k*36
    const beat=sin(t*3.42+j*1.6)
    const span=r*(1+.12*beat)
    c.save();c.translate(x,y);c.rotate(.12*sin(j*3+t*.37)-.14)
    c.beginPath();c.moveTo(-span,-span*(.44+beat*.32))
    c.quadraticCurveTo(-span*.46,-span*.59,0,0)
    c.quadraticCurveTo(span*.33,-span*.72,span,-span*(.53+beat*.36))
    c.quadraticCurveTo(span*.38,-span*.45,0,span*.19)
    c.quadraticCurveTo(-span*.54,-span*.4,-span,-span*(.44+beat*.32))
    c.fillStyle=p.stars?p.paper:p.ink;c.fill();c.restore()
  }
  c.restore()
}

function lighthouseLight(c,f,p,t,mouse) {
  const x=f.x,y=f.y-258*f.s,r=f.s*8
  const d=Math.hypot(mouse.x-x,mouse.y-y)
  const k=clamp(1-d/172)*mouse.power
  const luminance=(p.stars?.9:.13)+k*.68
  const pulse=1+sin(t*2.08)*.16
  const angle=(k>.52?Math.atan2(mouse.y-y,mouse.x-x):-.03+.084*sin(.61*t))
  const length=f.w*.33
  c.save();c.translate(x,y);c.rotate(angle)
  const cone=c.createLinearGradient(0,0,length,0)
  cone.addColorStop(0,'#ffdb81');cone.addColorStop(1,'#ffdb8100')
  c.globalAlpha=clamp(luminance*.5*pulse)
  c.beginPath();c.moveTo(0,-r*.5);c.lineTo(length,-length*.14)
  c.lineTo(length,length*.14);c.lineTo(0,r*.5);c.fillStyle=cone;c.fill()
  c.globalAlpha=clamp(luminance)
  const radius=r*(4+pulse*2)
  const a=c.createRadialGradient(0,0,0,0,0,radius)
  a.addColorStop(0,'#fff9c8');a.addColorStop(.25,'#ffd27fa3');a.addColorStop(1,'#ffb04d00')
  c.fillStyle=a;c.fillRect(-radius,-radius,2*radius,2*radius)
  c.restore()
}

function dustField(f) {
  const list=[],rnd=seeded(443)
  const count=f.strip?175:f.slim?480:1150
  for(let i=0;i<count;i++) {
    const d=rnd()*.96+.04
    const island=i<count*.68
    const u=(island?(rnd()-.5)*644:(rnd()-.38)*1070)
    const height=f.s*(island?(8+132*(1-Math.abs(u)/340)):217)
    const v=island?(-height+(rnd()-.44)*138*f.s):(-height-88*f.s*sin(u*.012+1.74)+(.5-rnd())*93*f.s)
    list.push({u:u*f.s,v,light:rnd(),rate:d,angle:rnd()*tau})
  }
  return list
}
function drift(c,f,p,dust,t,mouse,rings) {
  for(const {u,v,light,rate,angle} of dust) {
    let x=f.x+u+15*sin(t*rate*.45+angle)
    let y=f.y+v-12*cos(t*.31+angle)-8*sin(t*.66+u*.011)
    let q=0
    if(mouse.power>0) {
      const dx=x-mouse.x,dy=y-mouse.y
      q=clamp(1-(dx*dx+dy*dy)/17500)**2*mouse.power
      x+=(dx+18*sin(angle))*q
      y+=(dy-28)*q
    }
    const gold=light<.36
    c.globalAlpha=min(.95,(.22+.38*rate)*(.75+.25*sin(t*1.5+angle))+q)
    c.fillStyle=gold?p.sun:p.stars?p.paper:p.mid
    const size=(.39+rate*1.03+q*1.45)*(f.slim?.77:1)
    c.fillRect(x,y,size,size)
  }
  // On touch as well as click a ring of distinct grains travels across the field.
  for(const ring of rings) {
    const flat=ring.y>f.y-20?.55:.94
    for(let i=0;i<112;i++) {
      const theta=i*2.39996
      const k=ring.radius*(1+.045*sin(theta*22+t*.8))
      const x=ring.x+cos(theta)*k, y=ring.y+flat*k*sin(theta)
      const size=(.5+sin(i*49)*.45)*2+.32
      c.fillStyle=i%4===0?p.sun:p.sea
      c.globalAlpha=ring.power*.78
      c.fillRect(x,y,size,size)
    }
  }
  c.globalAlpha=1
}

export function mountCoast(host,{strip=false,initial='day',paused=false}={}) {
  const still=host.querySelector('[data-shore]'),water=host.querySelector('[data-tide]')
  if(!still||!water||!still.getContext('2d',{alpha:false})||!water.getContext('2d'))return null
  const c=water.getContext('2d')
  const mouse={x:-200,y:-200,targetX:-200,targetY:-200,power:0,active:false}
  let f,p,mode=initial,field,dust
  let closed=false,offscreen=false,frame=0,refit=0,elapsed=0,then=0
  let rings=[],intro=true
  const preference=motion()
  function stopped(){return strip||paused||preference.matches||offscreen||document.hidden||closed}
  function draw(){
    if(!f)return
    c.clearRect(0,0,f.w,f.h)
    sea(c,f,p,field,elapsed,mouse,rings)
    drift(c,f,p,dust,elapsed,mouse,rings)
    birds(c,f,p,elapsed,mouse)
    lighthouseLight(c,f,p,elapsed,mouse)
  }
  function fit() {
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||closed)return
    const dpr=min(devicePixelRatio||1,2.25,Math.sqrt(4350000/(w*h)))
    f=framing(w,h,strip)
    p=palettes[mode]
    printCoast(still,f,mode,dpr)
    water.width=still.width;water.height=still.height
    c.setTransform(dpr,0,0,dpr,0,0)
    field=waterField(f)
    dust=dustField(f)
    draw()
  }
  function tick(now) {
    if(stopped()){frame=0;return}
    frame=requestAnimationFrame(tick)
    // Use the higher refresh rate only for active gestures and ripples.
    const fps=rings.length||mouse.active||mouse.power>.05?60:30
    if(now-then<1000/fps-1.1)return
    const delta=min(.067,(now-then)*.001)
    elapsed+=delta;then=now
    // A single quiet wave shows that the water responds to touch.
    if(intro&&elapsed>.96&&f){
      intro=false
      if(f.slim)rings.push({x:f.w*.38,y:f.h*.853,power:1,age:0,radius:0})
    }
    const k=1-exp(-11*delta)
    mouse.x+=(mouse.targetX-mouse.x)*k
    mouse.y+=(mouse.targetY-mouse.y)*k
    mouse.power+=((mouse.active?1:0)-mouse.power)*k
    for(const r of rings) {
      r.age+=delta
      r.radius=3+230*(1-exp(-r.age*1.35))
      r.power=clamp(1-r.age/1.83)**1.4
    }
    rings=rings.filter(r=>r.power>0)
    draw()
  }
  function sync(){
    cancelAnimationFrame(frame)
    if(stopped()){
      mouse.active=false;mouse.power=0;rings=[];intro=false
      if(!offscreen&&!document.hidden&&!closed)draw()
    } else {
      then=performance.now()
      frame=requestAnimationFrame(tick)
    }
  }
  const pointer=e=>{
    if(stopped())return
    const b=host.getBoundingClientRect()
    mouse.targetX=e.clientX-b.left;mouse.targetY=e.clientY-b.top
    if(mouse.power<.06){mouse.x=mouse.targetX;mouse.y=mouse.targetY}
    mouse.active=true
  }
  const ripple=e=>{
    if(stopped()||e.button>0)return
    intro=false
    pointer(e)
    if(rings.length>=4)rings.shift()
    rings.push({age:0,power:1,radius:0,x:mouse.targetX,y:mouse.targetY})
  }
  const leave=()=>{mouse.active=false}
  const end=e=>{if(e.pointerType!=='mouse')leave()}
  const events=new AbortController()
  const visibility=!strip&&new IntersectionObserver(entries=>{
    const hidden=entries[entries.length-1].intersectionRatio<.001
    if(closed||offscreen===hidden)return
    offscreen=hidden
    sync()
  },{threshold:.001})
  if(visibility)visibility.observe(host)
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:events.signal,passive:true})
  if(!strip){
    on(document,'visibilitychange',sync)
    on(preference,'change',sync)
    on(host,'pointermove',pointer)
    on(host,'pointerleave',leave)
    on(host,'pointerdown',ripple)
    on(host,'pointerup',end)
    on(host,'pointercancel',leave)
  }
  const observer=new ResizeObserver(()=>{
    if(f?.w===host.clientWidth&&f?.h===host.clientHeight)return
    cancelAnimationFrame(refit)
    refit=requestAnimationFrame(fit)
  })
  observer.observe(host)
  fit()
  if(!stopped())sync()
  return {
    pause(value){paused=value;sync()},
    colour(value){
      if(!palettes[value]||value===mode)return
      mode=value
      fit()
    },
    destroy(){
      closed=true
      observer.disconnect()
      if(visibility)visibility.disconnect()
      events.abort()
      cancelAnimationFrame(refit)
      cancelAnimationFrame(frame)
      // Release the backing store promptly on memory-constrained WebKit.
      still.width=water.width=1
    }
  }
}
