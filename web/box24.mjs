// Minimum area rectangle around an RGB-D top surface. Geometry in map metres.
// No simulator poses are needed. Measurements are never resized to the nominal box.
const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
function side(points) {
  const h=[]
  for(const p of points) {
    while(h.length>=2 && cross(h.at(-2),h.at(-1),p)<=0)h.pop()
    h.push(p)
  }
  h.pop()
  return h
}
export function rectangle24(points) {
  if (points.length<140||points.some(p=>p.length!==2||!p.every(Number.isFinite))) return null
  const ordered=[...points].sort((p,q)=>p[0]-q[0]||p[1]-q[1])
  const h=side(ordered).concat(side(ordered.reverse()))
  if(h.length<3)return null
  let area=0, best=null
  for(let i=0;i<h.length;i++){
    const a=h[i],b=h[(i+1)%h.length]
    area+=a[0]*b[1]-a[1]*b[0]
    const theta=Math.atan2(b[1]-a[1],b[0]-a[0])
    const u=Math.cos(theta),v=Math.sin(theta)
    let l=Infinity,r=-Infinity,d=Infinity,t=-Infinity
    for(const [x,y] of h){
      const A=x*u+y*v,B=y*u-x*v
      l=Math.min(l,A);r=Math.max(r,A);d=Math.min(d,B);t=Math.max(t,B)
    }
    const w=r-l,f=t-d, S=w*f
    if(S<=1e-8||best&&S>=best.area) continue
    const long=theta+(f>w?Math.PI/2:0)
    const axis=Math.round(long/(Math.PI/2))
    best={x:((l+r)*u-(t+d)*v)/2, y:((l+r)*v+(t+d)*u)/2,
      major:Math.max(w,f),minor:Math.min(w,f),angle:long-axis*Math.PI/2,
      turned:Math.abs(axis)%2===1,area:S}
  }
  if(!best)return null
  best.fill=Math.abs(area)/(2*best.area)
  // Interior coverage rejects a hollow outline or an occluded centre with a good hull.
  let mask=0
  const a=best.angle+(best.turned?Math.PI/2:0)
  const c=Math.cos(a),s=Math.sin(a)
  for(const [x,y] of points){
    const i=Math.floor(((x-best.x)*c+(y-best.y)*s)/best.major*5+2.5)
    const j=Math.floor(((y-best.y)*c-(x-best.x)*s)/best.minor*4+2)
    if(i>=0&&i<5&&j>=0&&j<4)mask|=1<<(5*j+i)
  }
  best.filled=mask===0xfffff
  best.count=points.length
  return best
}
const deg=Math.PI/180
export function validBox24(hit,ref) {
  const b=hit?.measured
  if(!b||hit.key!=='盒'||hit.score<.92||!b.filled||b.fill<.93||b.fill>1.0001||b.count<140)return false
  if(![hit.score,hit.peak,hit.x,hit.y,hit.dx,hit.dy,b.angle,b.x,b.y,b.major,b.minor,b.fill,b.count].every(Number.isFinite))return false
  const c=Math.abs(Math.cos(b.angle)),s=Math.abs(Math.sin(b.angle))
  const w=b.major*c+b.minor*s, d=b.minor*c+b.major*s
  return Math.abs(b.angle)<=15*deg &&
    Math.abs(b.major-ref.w)<=.005 && Math.abs(b.minor-ref.d)<=.005 &&
    Math.abs(hit.peak-ref.h)<=.005 && Math.hypot(b.x-hit.x,b.y-hit.y)<.004 &&
    Math.abs(hit.dx-(b.turned?d:w))<=.005 && Math.abs(hit.dy-(b.turned?w:d))<=.005
}
export function agree24(a,b,ref){
  if(!validBox24(a,ref)||!validBox24(b,ref))return false
  const p=a.measured,q=b.measured
  return p.turned===q.turned && Math.abs(p.angle-q.angle)<=1.2*deg &&
    Math.hypot(p.x-q.x,p.y-q.y)<=.003 && Math.abs(p.major-q.major)<=.002 &&
    Math.abs(p.minor-q.minor)<=.002
}
