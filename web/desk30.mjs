import {viewer} from './view30.mjs'
import {objects} from './hand30.mjs'
import {floors} from './road30.mjs'
import {simulate,configurations,scenes,faults,defaults} from './trial30.mjs'
import evidence from './table30.mjs'
const $=id=>document.getElementById(id),fmt=(x,p=2)=>Number(x).toFixed(p)
const lab=viewer($('world'))
$('engine').textContent=lab.backend
if(location.search.includes('cpu'))$('room').href+='?cpu=1'
const fields={mode:configurations,key:objects,second:objects,offset:[-5,-4,-2,0,2,4,5],floor:floors,kind:scenes,height:[5,8,12,20,25,30,35,40],speed:[.1,.12,.15,.18,.2,.24],fault:faults}
for(const [id,data] of Object.entries(fields)){
 for(const [k,o] of Object.entries(data))$(id).add(new Option(o.name||o,Array.isArray(data)?o:k))
}
let u,t=0,playing=false,last=0,stamp=0
const preset=p=>{
 const opt={...defaults,...p}
 for(const key in fields)$(key).value=opt[key]
 $('routeCheck').checked=true; $('active').value=+opt.active
}
function config(){
 const p={routeCheck:$('routeCheck').checked,active:$('active').value==='1'}
 for(const id in fields)p[id]=Array.isArray(fields[id])?+$(id).value:$(id).value
 $('second').disabled=p.mode!=='pair'
 $('height').disabled=['slope','flat'].includes(p.kind)
 return p
}
for(const b of document.querySelectorAll('[data-v]'))b.onclick=()=>{
 for(const btn of $('views').children)btn.setAttribute('aria-pressed',btn===b)
 lab.camera(+b.dataset.v)
}
function graph(){
 const W=472,T=u.time||1
 const path=cb=>u.trace.map((r,i)=>(i?'L':'M')+fmt(23+W*r.t/T,1)+' '+fmt(118-cb(r.hands[u.primary])*21,1)).join('')
 $('chart').innerHTML=[0,1,2,3,4,5].map(n=>'<path stroke="#dce7dd" d="M22 '+(118-n*21)+'h473"/><text fill="#56786e" font-size="11" x="4" y="'+(122-n*21)+'">'+n+'</text>').join('')+
 '<g fill="none" stroke-width="2"><path stroke="#db8a40" stroke-dasharray="5 3" d="'+path(a=>a.target)+'"/><path stroke="#0b8774" d="'+path(a=>Math.min(...a.forces))+'"/><path id="cursor" stroke="#24484a" d="M0 6v117"/></g>'
}
function draw(){
 const r=u.trace.find(s=>s.t>=t)||u.trace.at(-1),a=r.hands[u.primary]
 lab.paint(r)
 $('time').value=t
 $('sec').textContent=fmt(t,1)+' / '+fmt(u.time,1)+' s'
 $('phase').textContent=r.phase
 $('pose').textContent='前进 '+fmt(r.z)+' m　俯仰 '+fmt(r.pitch,1)+'°　腕部载荷 '+fmt(a.acc/9.81)+' g'
 $('cursor').setAttribute('transform','translate('+(23+472*t/(u.time||1))+' 0)')
 $('hands').innerHTML=r.hands.map((h,i)=>{
  const name=i?'右臂':'左臂'
  if(!h)return '<article>'+name+'<strong>待命</strong><p>本次无载荷</p></article>'
  const o=u.stuff[i]
  return '<article><small>'+(h.fault?'联锁':h.placed?'已放下':h.boost?'增力':h.held?'保压':'取物')+'</small>'+name+' · '+o.name+' '+o.g+' g<strong>'+h.forces.map(n=>fmt(n)).join(' / ')+' N</strong><p>目标 '+fmt(h.target)+' N　开度 '+fmt(h.gap,1)+' mm</p><div class="pads">'+h.zones.flat().map(f=>'<span style="background:'+(f>.001?f>1.9?'#ca5627':'#a9672a':'#316261')+'">'+fmt(f)+'</span>').join('')+'</div><p>滑移 '+fmt(h.slip,3)+' mm　接触 '+fmt(h.area,0)+' mm²</p></article>'
 }).join('')
 $('margin').textContent='当前防滑余量 '+(a.held?fmt(a.margin)+' N':'—')+'　全程最大滑移 '+fmt(u.maxSlip,3)+' mm'
}
function play(on){
 playing=on&&u.time>0
 $('run').textContent=playing?'Ⅱ 暂停':t>=u.time?'↻ 重播':'▶ 播放'
 last=performance.now()
}
function seek(x){t=Math.max(0,Math.min(u.time,x));play(false);draw()}
$('chart').onclick=e=>{const b=$('chart').getBoundingClientRect();seek(u.time*((e.clientX-b.left)/b.width*500-23)/472)}
$('time').oninput=()=>seek(+$('time').value)
$('run').onclick=()=>{if(t>=u.time)seek(0);play(!playing)}
function loop(now){
 if(playing&&now-stamp>32){
  t=Math.min(u.time,t+Math.max(0,Math.min(.18,(now-last)/1000))*+$('rate').value)
  last=stamp=now;draw();if(t>=u.time)play(false)
 }
 requestAnimationFrame(loop)
}
function compute(auto=false,preview=false){
 const p=config()
 playing=false
 try{
  u=simulate(p);lab.set(u)
  $('time').max=u.time;$('run').disabled=!u.time
  $('info').textContent='载荷 '+u.total+' / 150 g　'+(p.kind==='slope'?'坡度 8°':p.kind==='flat'?'平地':scenes[p.kind]+' '+p.height+' mm')+'　主爪限力 '+objects[p.key].max+' N'
  const flag=u.axisStress>180,veer=u.road?.maxDrift>.05
  $('summary').className=(!u.success||flag||veer)?'warn':''
  $('summary').innerHTML='<b>'+u.reason+'</b>'+(u.road?'<br>轴应力 '+fmt(u.axisStress,1)+' MPa'+(flag?' · 超筛选值':'')+'　横偏 '+fmt(u.road.maxDrift*1000,1)+' mm'+(veer?' · 建议绕行':''):'')
  const flow=$('chapters');flow.replaceChildren()
  const start=u.trace.find(r=>r.t>u.contactTime&&r.z>.005)?.t
  for(const [label,x] of [['取物',0],['夹紧',u.contactTime],['越障',start&&u.trace.find(r=>r.z>=.47)?.t],['峰值',u.trace.reduce((m,v)=>v.hands[u.primary].acc>m.hands[u.primary].acc?v:m,u.trace[0]).t],['结果',u.time]]){
   const b=document.createElement('button');b.textContent=label;b.disabled=x==null;b.onclick=()=>seek(x);flow.append(b)
  }
  graph();seek(preview?(u.trace.find(r=>r.z>.52)?.t||0):0);play(auto)
 }catch(e){$('summary').textContent=e.message;throw e}
}
$('form').onsubmit=e=>{e.preventDefault();compute(true)}
$('form').onchange=()=>compute()
for(const b of $('quick').children)b.onclick=()=>{
 const k=b.dataset.p
 preset(k==='pair'?{mode:'pair'}:k==='wet'?{key:'soft',fault:'wet'}:{fault:'pulse',key:'cup'})
 $('views').children[0].click();compute(true)
}
function download(name,csv){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}));a.download='SIM30-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('export').onclick=()=>download('grip',['t,phase,arm,item,active,terrain,mm,floor,mps,fault,z,pitch,gap_mm,F1_N,F2_N,target_N,slip_mm,margin_N,boost,held,placed,acc,area_mm2,f1a,f1b,f1c,f2a,f2b,f2c',
 ...u.trace.flatMap(r=>u.ids.map(i=>{const h=r.hands[i],p=u.p;return [r.t,r.phase,i,u.stuff[i].key,+p.active,p.kind,p.height,p.floor,p.speed,p.fault,r.z,r.pitch,h.gap,...h.forces,h.target,h.slip,h.margin,+h.boost,+h.held,+h.placed,h.acc,h.area,...h.zones.flat()].join(',')}))].join('\r\n'))
for(const [k,label]of Object.entries({bench:'台架',runs:'单臂对照',pair:'双臂',retest:'凸块复测',faults:'故障',delivery:'配送',ledger:'质量表',fit:'装配检查'})){
 const b=document.createElement('button');b.textContent=label+' ↓';b.onclick=()=>download(k,evidence[k]);$('files').append(b)
}
function rows(k){
 const [head,...body]=evidence[k].trim().split('\n').map(s=>s.split(','))
 return body.map(a=>Object.fromEntries(head.map((k,i)=>[k,a[i]])))
}
const runs=rows('runs')
$('results').innerHTML=[['稳力达标',rows('bench')],['单臂 · 固定目标力送达',runs.filter(r=>r.active==='0')],['单臂 · 主动增力送达',runs.filter(r=>r.active==='1')],['双臂 · 首轮送达',rows('pair')]].map(([s,rr])=>'<div>'+s+'<b>'+rr.filter(x=>x.ok==='1').length+' / '+rr.length+'</b></div>').join('')
preset({mode:'pair'});compute(false,true);requestAnimationFrame(loop)
