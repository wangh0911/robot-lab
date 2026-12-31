import clouds from './cloud32.mjs'
import {proxy} from './objects31.mjs'
const $=id=>document.getElementById(id)
const fmt=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—'
function write(k,v){if($(k).textContent!==v)$(k).textContent=v}
export function dashboard(current,dirty,boot){
 const c=$('depth32'),ctx=c.getContext('2d')
 let last,grasp,rotation=-.6,drag,example=clouds.find(c=>c.family==='box'),rev='',previous=''
 const fallback=()=>clouds.find(c=>c.family===$('case32').value)||example
 function cloud(){
  ctx.clearRect(0,0,640,360)
  const pts=last?.cloud
  if(!pts?.length)return
  const u=Math.cos(rotation),v=Math.sin(rotation),scale=Math.min(3,225/(1000*Math.max(last.dx,last.dy,last.peak)))
  const project=([x,y,z])=>[320+scale*(x*u-y*v),260+scale*((x*v+y*u)*.46-z*.82)]
  const path=(a,b,color,k=1)=>{
   ctx.beginPath();ctx.moveTo(...project(a));ctx.lineTo(...project(b))
   ctx.strokeStyle=color;ctx.lineWidth=k;ctx.stroke()
  }
  for(let x=-90;x<=90;x+=15){
   path([x,-90,0],[x,90,0],'#6fbdaf42');path([-90,x,0],[90,x,0],'#6fbdaf42')
  }
  for(const p of pts){
   const [x,y]=project(p)
   ctx.beginPath();ctx.arc(x,y,2.55,0,Math.PI*2)
   ctx.fillStyle=p[2]>last.peak*910?'#ffe0a0':'#71e3c4';ctx.fill()
  }
  const angle=grasp??last.angle,s=Math.sin(angle),q=Math.cos(angle)
  const width=(Math.abs(Math.cos(grasp??0))>.5?last.dy:last.dx)*500
  for(const sign of [-1,1]){
   const d=(width+6)*sign
   const p=(x,z)=>[x*q-d*s,x*s+d*q,z]
   path(p(-28,0),p(28,0),'#ff995a',4)
   path(p(-28,last.peak*490),p(28,last.peak*490),'#ff9150',9)
  }
 }
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag=[e.clientX,rotation]}
 c.onpointermove=e=>{if(drag){rotation=drag[1]+(e.clientX-drag[0])*.018;cloud()}}
 c.onlostpointercapture=()=>drag=null
 function chart(m){
  const ctx=$('chart32').getContext('2d')
  ctx.clearRect(0,0,500,228);ctx.font='18px Microsoft YaHei'
  ctx.fillStyle='#1c5656';ctx.fillText('腕部净力 N   /   预加载位移 mm',12,25)
  for(const n of [0,.5,1,1.5]){
   const y=190-n*96;ctx.fillText(n,10,y+5)
   ctx.fillStyle='#d9e7da';ctx.fillRect(52,y,420,2);ctx.fillStyle='#1c5656'
  }
  for(let n=0;n<=3;n++)ctx.fillText(n,48+n*140,216)
  ctx.beginPath();ctx.moveTo(52,190)
  for(const [x,y] of m.scale.ramp)ctx.lineTo(52+x*140,190-y*96)
  ctx.strokeStyle='#087566';ctx.lineWidth=4;ctx.stroke()
 }
 function show(){
  const h=current(),m=h.pick32,j=h.job
  if(!m)return
  const live=j.key==='样'&&(h.busy||j.paused||j.finished!=null)
  const fit=live?m.fit:null,plot=live?(fit||m.samples.at(-1)||j.measure):fallback()
  const angle=live?j.pick?.pose?.a:0
  if(last!==plot||grasp!==angle){last=plot;grasp=angle;cloud()}
  write('source32',live?fit?'三帧融合 · '+fit.kind:plot?'相机深度 · 采样中':'搜索目标':'固定机位样例 · 非当前测量')
  write('points32',plot?.cloud?plot.cloud.length+' 点 · 拖动旋转':'等待深度')
  write('dim32',fit?[fit.dx,fit.dy,fit.peak].map(x=>fmt(x*1000)).join(' × '):'—')
  write('dir32',live&&angle!=null?(j.arm?'右臂 ':'左臂 ')+fmt(180*angle/Math.PI,0)+'°':'—')
  write('gap32',live&&(m.contact||m.gap)?fmt(m.contact||m.gap,2)+' mm':'—')
  write('weight32',live&&m.scale.estimate?fmt(m.scale.estimate)+' g':'—')
  write('rise32',live&&m.delta!=null?fmt(1000*m.delta,2)+' mm':'—')
  write('tries32',live?m.tries+' / 2':'—')
  write('mode32',live&&h.cloudOrder?'联网复核 · '+h.calls+' 帧':'离线 · 仅仿真')
  if(live){
   const reason=h.blocked||m.stop||j.phase
   const info=[reason]
   if(fit)info.push('三帧极差 '+fmt(1000*fit.spread,2)+' mm')
   if(m.scale.upper)info.push('质量上界 '+fmt(m.scale.upper)+' g')
   if(j.finished&&h.test32)info.push('仿真真值 '+h.test32.grams+' g')
   write('report32',info.join('　/　'))
  }else if(previous)write('report32','先放入样品或授权取物。点云样例来自固定机位测试。')
  previous=live
  const key=String(live)+m.poses.length+':'+m.samples.length+':'+m.scale.ramp.length+':'+angle+':'+j.arm
  if(rev!==key){
   rev=key;chart(m)
   $('poses32').replaceChildren()
   if(!live||!m.poses.length)write('poses32','等待候选位姿')
   else for(const s of m.poses){
    const badge=document.createElement('span')
    badge.textContent=(s.arm?'右 ':'左 ')+s.a+'° · '+(s.reason||fmt(s.space*100,0)+' cm')
    if(!s.reason)badge.className='good'
    $('poses32').append(badge)
   }
  }
  for(const k of ['launch32','case32','stage32'])$(k).disabled=h.busy||j.busy||h.r.lock
  $('clear32').disabled=h.busy||h.r.lock
  $('log32').disabled=!live
 }
 function stage(run){
  const h=current(),j=h.job
  if(h.busy||j.busy||h.r.lock)return
  const scene=$('case32').value,random=scene==='random'
  const staged=run&&h.test32?.scene===scene&&j.items.some(t=>t.shape===h.test32.shape)&&j.finished==null
  if(!staged){
   const family=random?['box','cup','bottle','ball'][Math.floor(Math.random()*4)]:['ball','bottle'].includes(scene)?scene:'box'
   const grams=random?50+Math.floor(Math.random()*41):scene==='heavy'?350:scene==='rot'?68:scene==='ball'?65:scene==='bottle'?80:75
   const size=random?78+Math.floor(Math.random()*17):scene==='rot'?92:84
   const shape=proxy('琥珀色物品',family,size,74,grams)
   const msg=h.placeSample(shape,{x:6.91,y:1.38})
   const obj=j.items.find(t=>t.shape===shape)
   if(!obj){write('report32',msg+'，请先重置场景');return}
   if(scene==='rot'){const a=7*Math.PI/360;obj.body.setRotation({x:0,y:Math.sin(a),z:0,w:Math.cos(a)},true)}
   h.test32={grams,size,family,scene,shape}
   h.fault32=['cell','miss','double'].includes(scene)?scene:''
  }
  $('query').value='琥珀色物品';$('destination').value='书房';$('room').value='书房'
  h.r.vision()
  if(run){
   $('speed').value='16'
   write('report32',h.dispatch31('授权把琥珀色物品送到书房',$('walker').checked,false))
  }else write('report32','已在厨房放置样品。可打开下方联网面板确认目标和收货房间。')
  dirty()
 }
 $('launch32').onclick=()=>stage(true)
 $('stage32').onclick=()=>stage(false)
 $('case32').onchange=()=>{show();dirty()}
 $('clear32').onclick=()=>{boot();write('report32','已重置。可以重新授权取物。');dirty()}
 $('log32').onclick=()=>{
  const h=current(),m=h.pick32
  const payload={version:32,step:h.job.phase,fit:m.fit,poses:m.poses,contact_mm:m.contact,visual_mm:m.width,attempts:m.tries,weigh:m.scale,lift_m:m.delta,stop:h.blocked||m.stop,success:h.job.success}
  const a=document.createElement('a');a.download='SIM32-grasp.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
 }
 return show
}
