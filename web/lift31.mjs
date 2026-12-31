import {run} from './carrier31.mjs'
import {viewer} from './view31.mjs'
import data from './table31.mjs'
const $=id=>document.getElementById(id),v=viewer($('world'))
$('engine').textContent=v.backend
const counts=data.trim().split('\n').slice(1).map(s=>s.split(','))
const ok=counts.filter(r=>r[9]==='1').length,done=counts.filter(r=>r[8]==='1').length
$('results').innerHTML=[['提交试验',counts.length],['送达',done],['通过筛选',ok],['未送达',counts.length-done]].map(([n,k])=>'<div>'+n+'<b>'+k+'</b></div>').join('')
$('csv').onclick=()=>{
 const a=document.createElement('a')
 a.download='SIM31-cycles.csv';a.href=URL.createObjectURL(new Blob(['\ufeff',data],{type:'text/csv'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
for(const [k,values] of Object.entries({grams:[150,300,400,500,600,700,800],height:[5,12,20,25,30,35],speed:[.1,.12,.15,.18,.2],offset:[-60,-20,0,20,60]}))for(const s of values)$(k).add(new Option(s,s))
for(const [i,b]of [...$('views').children].entries())b.onclick=()=>{v.camera(i);for(const x of $('views').children)x.setAttribute('aria-pressed',b===x)}
$('views').children[0].click()
let play=false,t=0,last=0,a
function recalc(autoplay=true){
 const p={}
 for(const node of document.querySelectorAll('form select'))p[node.id]=['height','speed','offset','grams'].includes(node.id)?+node.value:node.value
 p.support=p.support==='1'
 $('offset').disabled=p.mode!=='both'
 for(const op of $('grams').options)op.disabled=p.mode!=='both'&&+op.value>500
 if(p.mode!=='both'&&p.grams>500)$('grams').value=p.grams=500
 $('height').disabled=p.kind==='flat'
 a=run(p)
 if(!a.trace.length)a.trace.push({time:0,lift:[0,0],force:0,phase:a.reason,supportMm:0})
 let base={x:0,y:0,z:0,qx:0,qy:0,qz:0,qw:1,sides:[{roll:0},{roll:0}]},j=0
 const trace=a.trace.map(row=>{
  if(row.z!=null)base=a.path.traces[j++]
  const hands=a.loads.map((g,i)=>g?{gap:82-Math.min(row.force/3.5,1)*7,slide:(42-row.lift[i])/1000,held:row.lift[i]>0,zones:[0,1].map(()=>Array(3).fill(row.force/3))}:null)
  return {...base,t:row.time,info:row,hands}
 })
 v.set({...a,trace,road:a.path,success:a.ok})
 a.frames=trace
 $('summary').className=a.ok?'':'warn'
 $('summary').innerHTML='<b>'+a.reason+'</b><br>双侧分载 '+a.loads.map(n=>n.toFixed(0)).join(' / ')+' g　横偏 '+(1000*a.drift).toFixed(1)+' mm'
 $('metrics').innerHTML=[['单侧最大反力',a.peak,'N'],['肩部估算峰值',a.torque,'N·m'],['两腕最大高差',a.heightDiff,'mm'],['托舌应力',a.stress,'MPa'],['轮轴应力',a.axis,'MPa']].map(([k,n,u])=>'<article>'+k+'<strong>'+n.toFixed(2)+' '+u+'</strong></article>').join('')
 $('time').max=a.time;$('run').disabled=!a.time
 t=autoplay?0:Math.min(a.time,13.7);toggle(autoplay);draw()
}
function draw(){
 const r=a.frames.find(x=>x.t>=t)||a.frames.at(-1),m=r.info
 v.paint(r)
 $('time').value=t;$('sec').textContent=t.toFixed(1)+' / '+a.time.toFixed(1)+' s'
 $('phase').textContent=t>=a.time?a.reason:m.phase
 $('pose').textContent='托舌 '+m.supportMm.toFixed(0)+' mm　夹力 '+m.force.toFixed(1)+' N　腕高 '+m.lift.map(x=>x.toFixed(1)).join(' / ')+' mm'
}
function toggle(b){play=b&&a.time>0;last=performance.now();$('run').textContent=play?'Ⅱ 暂停':'▶ 播放'}
$('run').onclick=()=>{if(t>=a.time)t=0;toggle(!play)}
$('time').oninput=()=>{t=+$('time').value;toggle(false);draw()}
$('form').onsubmit=e=>{e.preventDefault();recalc()}
$('form').onchange=()=>recalc(false)
function preset(mode,grams,fault='',on=true){
 for(const [k,n] of Object.entries({mode,grams,speed:.15,offset:20,fault,support:1,height:30,kind:'step',floor:'rug'}))$(k).value=n
 recalc(on)
}
$('both').onclick=()=>preset('both',600)
$('one').onclick=()=>preset('left',500)
$('jam').onclick=()=>preset('both',600,'lag')
preset('both',600,'',false)
function loop(now){
 if(play&&now-last>=33){
  t=Math.min(a.time,t+Math.min(180,now-last)*+$('rate').value/1000);last=now
  draw();if(t>=a.time)toggle(false)
 }
 requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
