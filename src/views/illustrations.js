// One-colour pen drawings for the blank pages, with a small vermilion accent.
const hatch=(x,y,n,len,step=3)=>Array.from({length:n},(_,i)=>`M${x+i*step} ${y}l${len} -${len}`).join('')
const sun='<circle fill="var(--seal)" stroke="none" cx="142" cy="27" r="13"/>'
const water=`<g stroke-width="1" opacity=".64">
  <path d="M9 92h18m4 0h110m5 0h31m-27 5h11m-23 5h26M53 98H22m18 5h13m9 1h15m29-5h30M80 108h18"/>
  <path d="M26 50q4-1 7 3 2-5 8-6m-3-14q3 0 5 2 1-3 4-3M144 54q3 0 5 2 2-4 7-5"/>
</g>`
const designs={
  calendar:`${sun}${water}
    <path d="M67 27h62l12 63-70 1Z" fill="currentColor"/>
    <path d="m63 25 65 2-13 65H42Z" fill="#d9e4d9"/>
    <path d="m61 24 65 2-13 62H41Z" fill="var(--sheet)"/>
    <path d="m61 24 65 2-3 13-66-1Z" fill="#b4d1c5"/>
    <path d="m69 29 3-11q4-6 6 1l-2 10m29 0 4-11q4-6 6 1l-2 11M57 46l58 2M53 58l60 2M50 71l60 2M69 46l-9 36m26-35-9 35m25-34-8 35"/>
    <ellipse cx="90" cy="66" rx="10" ry="8" stroke="var(--seal)" stroke-width="2.6" transform="rotate(-21 90 66)"/>
    <path d="${hatch(121,87,6,3)}" stroke="var(--sheet)" stroke-width=".75"/>`,
  notebook:`${sun}${water}
    <path d="m26 83 17-54 57 10 48 8 4 46H22Z" fill="currentColor"/>
    <path d="M29 87q38-3 54 5 19-7 65-3l-3-39-46-10-55-9Z" fill="#c3dacf"/>
    <path d="M30 83q30-8 53 7 28-14 64-6l-4-46q-25-10-47 3-18-17-47-14Z" fill="var(--sheet)"/>
    <path d="M96 41 83 90M56 39q19 1 27 8M53 49q14 0 28 7M50 59q13-1 26 6M46 68q14-1 21 3M104 47q13-9 31-4m-32 14q13-9 32-4m-34 14q20-10 35-5" stroke-width="1.2"/>
    <path d="m112 33-4 24 6-4 5 3 1-26Z" fill="var(--seal)" stroke="none"/>
    <path d="m79 96 56-36 5 5-54 34-12 2Z" fill="#b6d0be"/>
    <path d="m79 96 7 3m46-37 5 5"/>`,
  folder:`${water}
    <path d="m48 87-6-62h25l7 9 59 1 6 51Z" fill="#a8c5bb"/>
    <path d="m61 79 11-65 54 9-10 63Z" fill="var(--sheet)"/>
    <path d="m79 26 35 6m-37 2 35 6m-36 3 20 3M105 21l6 1-2 12"/>
    <path d="m105 16 3-8q4-4 7 1l-4 19q-2 6-6 3l1-9" stroke="var(--seal)" stroke-width="2.5"/>
    <path d="m41 92 17-45h89l-10 45Z" fill="var(--sheet)"/>
    <path d="M57 53h89m-25 30h10m-9-5h10"/>
    <path d="${hatch(47,89,26,6)}" stroke-width=".9"/>
    <path d="m90 75 3-15-7 6m7-6 5 6" stroke="var(--seal)" stroke-width="2.8"/>`
}
export function printSketch(key) {
  return `<svg class="print-sketch" aria-hidden="true" viewBox="0 0 190 112" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.65">${designs[key]}</svg>`
}
