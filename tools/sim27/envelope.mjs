import parts from '../../web/parts27.mjs'
import q from '../../web/mass27.mjs'
import {writeFileSync} from 'node:fs'
const vertices=Object.entries(parts).filter(([k,p])=>p.family==='头部').flatMap(([k,p])=>Array.from({length:p.pos.length/3},(_,i)=>[...p.pos.slice(i*3,i*3+3),k]))
const rows=[]
for(let j=-90;j<=70;j++){
 const theta=-j*Math.PI/360,c=Math.cos(theta),s=Math.sin(theta)
 let top=-1e5,bottom=Infinity,r=0,k
 for(const [x,y,z,tag]of vertices){
  const v=535+c*(y-535)-s*z
  if(v>top){top=v;k=tag}
  r=Math.max(r,Math.hypot(x,s*(y-535)+c*z))
  bottom=Math.min(bottom,v)
 }
 rows.push([j/2,k,...[top,612.7-top,166-r,bottom-449].map(v=>v.toFixed(4))])
}
writeFileSync('docs/SIM27/sweep.csv','\ufeff俯仰度,最高部件,最高Ymm,上梁间距mm,后柱径向余量mm,距449基面mm\n'+rows.map(r=>r.join(',')).join('\n')+'\n')
const res=[]
for(const [name,extra] of [['名义',0],['电池增加20g',20],['线束增加50g',50],['所有零件同向增加2.5%',q.mass*25],['单手载荷',150]]){
 const g=q.mass*1000+extra
 res.push([name,extra.toFixed(2),g.toFixed(3),(12000-g).toFixed(3)])
}
writeFileSync('docs/SIM27/reserve.csv','\ufeff情景,增量g,总计g,距12kg余量g\n'+res.map(r=>r.join(',')).join('\n')+'\n')
console.log([3,4,5].map(i=>Math.min(...rows.map(r=>+r[i]))))
