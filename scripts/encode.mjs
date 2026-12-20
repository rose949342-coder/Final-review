import {readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const exe='.verify/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe'
const ffmpeg=process.env.FFMPEG_PATH||(existsSync(exe)?exe:'ffmpeg')
const root='.verify/recording'
const notes=JSON.parse(await readFile(root+'/cues.json','utf8'))
const toTime=n=>{
  const v=Math.floor(n/10)
  return '0:'+String(Math.floor(v/6000)).padStart(2,'0')+':'+String(Math.floor(v/100)%60).padStart(2,'0')+'.'+String(v%100).padStart(2,'0')
}
const script=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1440
PlayResY: 900
ScaledBorderAndShadow: yes
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Step,Microsoft YaHei,24,&H009FC6FF,&H00FFFFFF,&H0,&H0,-1,0,0,0,100,100,0,0,1,0,0,4,0,0,0,1
Style: Text,Microsoft YaHei,26,&H00FFFFFF,&H00FFFFFF,&H0,&H0,0,0,0,0,100,100,0,0,1,0,0,4,0,0,0,1
Style: Stamp,Microsoft YaHei,20,&H00D5DBBB,&H00FFFFFF,&H0,&H0,0,0,0,0,100,100,0,0,1,0,0,6,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
const lines=notes.flatMap(({label,chapter,at},i)=>{
  const start=toTime(i===0?0:at)
  const end=toTime(notes[i+1]?.at||at+5000)
  return [
    `Dialogue: 0,${start},${end},Step,,0,0,0,,{\\pos(46,862)}${chapter}`,
    `Dialogue: 0,${start},${end},Text,,0,0,0,,{\\pos(258,862)}${label}`,
    `Dialogue: 0,${start},${end},Stamp,,0,0,0,,{\\pos(1394,862)}复习屿   /   离线演示`,
  ]
})
await writeFile(root+'/notes.ass','\ufeff'+script+lines.join('\n')+'\n')
function run(args) {
  const r=spawnSync(ffmpeg,['-hide_banner','-nostdin','-loglevel','error','-y',...args],{encoding:'utf8'})
  if(r.error) throw r.error
  if(r.status) throw Error((r.stderr||'无法启动 FFmpeg').slice(-850))
}
const dest='delivery/操作演示.mp4'
const vf='fps=25,pad=1440:900:0:0:color=0x113a3a,drawbox=x=220:y=847:w=2:h=30:color=0x61918a:t=fill,ass='+root+'/notes.ass,format=yuv420p'
run(['-i',root+'/demo.webm','-vf',vf,'-an','-c:v','libx264','-preset','fast','-crf','17','-threads','4','-movflags','+faststart','-metadata','title=复习屿 · 首次使用',dest])
run(['-i',dest,'-vf','fps=1/5,scale=512:-2,tile=3x5','-frames:v','1','.verify/story.png'])
run(['-ss','9','-i',dest,'-frames:v','1','.verify/preview-caption.png'])
console.log('✓ 已生成带章节字幕的操作演示和检查图')
