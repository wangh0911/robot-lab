export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const tags=(s)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 412" role="img">'+s+'</svg>'
const pal=['#006960','#c36b23','#4067a2','#8c5c89']
const num=v=>Number(v.toFixed(Math.abs(v)<1?3:Math.abs(v)<60?2:0)).toLocaleString('zh-CN')
export const txt=(x,y,v,size=14,clr='#36575a',anchor='start',weight=500)=>'<text fill="'+clr+'" font-size="'+size+'" x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-weight="'+weight+'">'+esc(v)+'</text>'
export const rect=(x,y,w,h,fill,rx=5)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>'
const line=(x,y,x2,y2,col='#ccdad7',dash='0')=>'<path d="M'+x+' '+y+' L'+x2+' '+y2+'" stroke="'+col+'" fill="none" stroke-dasharray="'+dash+'"/>'
export function chart(series,{xu='',yu='',level=undefined,base=0,top,mode='line',ticks=null,selected=null}={}){
 const pts=series.flatMap(s=>s[1])
 if(!pts.length)return tags(txt(360,205,'等待仿真数据',20,undefined,'middle'))
 const xs=pts.map(r=>Number(r[0])),ys=pts.map(r=>Number(r[1])).concat(level??[])
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys,base)
 const y1=top??Math.max(...ys,y0+.0001)+(Math.max(...ys)-y0)*.12
 const X=x=>76+(x-x0)*600/Math.max(.001,x1-x0),Y=y=>348-(y-y0)*267/(y1-y0)
 let s=txt(76,58,yu,13)+txt(679,399,xu,13,undefined,'end')
 for(let i=0;i<=5;i++){
  const y=y0+(y1-y0)*i/5,x=x0+(x1-x0)*i/5
  s+=line(76,Y(y),676,Y(y))+txt(66,Y(y)+5,num(y),13,undefined,'end')
  if(!ticks)s+=txt(X(x),372,num(x),13,undefined,'middle')
 }
 if(ticks)for(const x of ticks)s+=txt(X(x),372,num(x),13,undefined,'middle')
 if(selected!=null)s+=line(X(selected),81,X(selected),348,'#7b9491','2 4')
 if(level!=null)s+=line(76,Y(level),676,Y(level),'#b04217','7 4')+txt(674,54,'界值 '+num(level),13,'#a34519','end')
 for(const [i,[name,data]]of series.entries()){
  const color=pal[i%4],u=75+i*158
  s+=rect(u,17,18,4,color,2)+txt(u+25,24,name,14,color,'start',700)
  const d=data.map(([x,y])=>X(+x).toFixed(2)+','+Y(+y).toFixed(2)).join(' ')
  if(mode!=='dot')s+='<polyline points="'+d+'" fill="none" stroke="'+color+'" stroke-width="2.35" stroke-linejoin="round"/>'
  if(selected!=null)for(const [x,y]of data)if(+x===+selected)s+='<circle cx="'+X(+x)+'" cy="'+Y(+y)+'" r="8" fill="none" stroke="#e59138" stroke-width="3"/>'
  if(data.length<130||mode==='dot')for(const [x,y] of data)s+='<circle cx="'+X(+x)+'" cy="'+Y(+y)+'" r="'+(mode==='dot'?4.3:3.05)+'" fill="'+color+'"><title>'+esc(name)+'　'+num(+x)+' / '+num(+y)+'</title></circle>'
 }
 return tags(s)
}
export function bars(rows,unit='',cap=null){
 const M=Math.max(.00001,cap||0,...rows.map(r=>Number(r[1])))
 const gap=Math.min(68,340/rows.length)
 let s='',start=(412-gap*rows.length)/2
 for(const [i,r]of rows.entries()){
  const [k,v,hint]=r,y=start+i*gap
  s+=txt(24,y+18,k,14,'#22484b','start',650)+txt(694,y+18,(hint??num(+v))+' '+unit,14,'#254345','end',600)
  s+=rect(24,y+26,670,Math.min(14,gap*.27),'#d6e5e1')+rect(24,y+26,Math.max(1,670*v/M),Math.min(14,gap*.27),cap&&v>=cap?'#c66b24':'#0a8076')
 }
 if(cap)s+=line(24+670*cap/M,start,24+670*cap/M,412-start,'#b04326','5 3')
 return tags(s)
}
export function grid(rows){
 let s=txt(103,38,'门槛高度  /  mm',15,'#165752','start',650)
 const vals=[15,20,25,30,35,40]
 for(const [i,n] of vals.entries())s+=txt(157+i*91,81,n,18,'#2e5f61','middle',600)
 const sets=[...new Set(rows.map(r=>r[1]+' g · '+(+r[2]).toFixed(2)))]
 for(const [j,k]of sets.entries()){
  const y=98+j*44
  s+=txt(103,y+23,k,12,'#39565a','end')
  const cells=rows.filter(r=>r[1]+' g · '+(+r[2]).toFixed(2)===k)
  for(const [i,n]of vals.entries()){
   const a=cells.find(r=>+r[4]===n)
   const ok=a?.[5]==='通过'
   s+=rect(116+i*91,y,82,34,ok?'#d1eae1':'#f3e0c9')+txt(157+i*91,y+22,ok?'通过':a?.[5]??'缺测',13,ok?'#00604d':'#884710','middle',600)
  }
 }
 return tags(s+txt(103,388,'行标签为载荷与速度（m/s）　·　每格一次仿真',14))
}
