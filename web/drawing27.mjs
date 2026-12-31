import {studio} from './view27.mjs'
const plate=document.querySelector('#plate'),ctx=plate.getContext('2d')
const view=document.createElement('canvas');view.width=1130;view.height=680
const paint=studio(view)
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
function text(s,x,y,size=27,c='#153741',bold=600){
 ctx.fillStyle=c;ctx.font=bold+' '+size+'px "Microsoft YaHei",sans-serif';ctx.fillText(s,x,y)
}
rect(0,0,2400,1770,'#f3f6f3');rect(0,0,2400,142,'#103940')
text('小砾   /   混合结构装配爆炸图',53,93,56,'#ffffff')
text('XL650     •     SIM 27     /     P6      +      01 — 04',1600,86,29,'#98efcd')
function cell(i,title,mode,a,b,s,notes){
 let x=46+i%2*1176,y=168+Math.floor(i/2)*775
 const project=paint(mode,s,a,b)
 ctx.drawImage(view,x,y+64)
 rect(x,y,1130,64,'#fff')
 text('0'+(i+1),x+18,y+44,33,'#008477');text(title,x+90,y+43,31)
 notes.forEach(([tag,pt,caption,right,top])=>{
  const [u,v]=project(tag,pt),px=x+u,py=y+64+v,tx=x+(right?1110:20),ty=y+64+top
  
  ctx.beginPath();ctx.strokeStyle='#1d5862';ctx.lineWidth=2
  ctx.moveTo(px,py);ctx.lineTo(tx+(right?-30:30),ty-5);ctx.stroke()
  ctx.fillStyle='#ffb147';ctx.beginPath();ctx.arc(px,py,7,0,Math.PI*2);ctx.fill();ctx.stroke()
  ctx.font='600 24px "Microsoft YaHei",sans-serif'
  const w=ctx.measureText(caption).width+22
  const lx=right?tx-w:tx
  rect(lx,ty-31,w,42,'#fff')
  text(caption,lx+11,ty,24)
 })
}
cell(0,'机架与外壳　/　先定位机架，再装检修盖',1,.77,.41,92,[
 ['C04-1',[-12,419,78],'C04 顶盖',0,54],['C02-1',[100,334,-156],'C02 排风盖',1,105],
 ['C03-B',[158,285,89],'C03 左前片',1,489],['C01-1',[-90,292,156],'C01 前盖',0,556],['P02-1',[79,43,143],'P02 电池托板',1,634]])
cell(1,'头壳　/　保留双光孔与俯仰轴座',2,.61,.38,93,[
 ['H05-F',[74,581,28],'M2.5 × 6',1,54],['H05-L',[-47,579,0],'H05-L 检修盖',0,90],
 ['H05-R',[112,551,-30],'H05-R 头壳',1,290],['H06-W',[-60,525,57],'H06-W 面窗',0,588],['H08-1',[29,535,65],'H08 深度模组',1,556]])
cell(2,'电气仓　/　先固定隔板，再装控制板与驱动板',4,.48,.46,95,[
 ['E27',[-22.5,202,-31],'E27 隔板',0,75],['E27-F',[-22.5,188,19],'M2.5 × 8',0,634],
 ['P05-1',[110,188,70],'P05 托板',1,586],['E09-1',[0,0,0],'E09 均热板',1,170]])
cell(3,'左检修盖　/　两片先用背桥连成整体，再与立柱连接',6,1.02,.41,96,[
 ['C03-A',[158,295,-85],'C03-A 后片',1,162],['C03-B',[158,275,85],'C03-B 前片',0,110],
 ['BC0349',[156,315,18],'铝背桥 × 2',0,457],['FC03-49',[160,217,12],'M2.5 × 8',1,569],['KC03-B-56',[160,210,135],'M3 防脱件',0,616]])
text('仅示意装配关系   /   分离距离不按比例　·　孔位以 STEP 为准　·　紧固件简绘　·　未放行制造',48,1740,26,'#405f63',500)
document.querySelector('#download').onclick=()=>{const a=document.createElement('a');a.download='XL650-P6.png';a.href=plate.toDataURL();a.click()}
plate.dataset.done='yes'
