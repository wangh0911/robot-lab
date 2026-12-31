import * as T from './vendor/three.module.min.js'
import runs from './sim24/loom20.mjs'
import options from './sim24/loom.mjs'
import rear from './sim24/gland.mjs'

// The rendered tubes follow samples at 1/24 of each circular bend. Clearance calculations
// use the original arcs and swept volumes in tools/sim24, not these display triangles.
function jacket(p,d){
 const points=p.map(a=>new T.Vector3(...a))
 const path=[],index=[],q=14
 const v=k=>points[k+1].clone().sub(points[k]).normalize()
 let u=new T.Vector3(0,1,0)
 if(Math.abs(u.dot(v(0)))>.8)u.set(0,0,1)
 for(let i=0;i<p.length;i++){
  const t=i===0?v(i):i===p.length-1?v(i-1):v(i-1).add(v(i)).normalize()
  const b=new T.Vector3().crossVectors(t,u).normalize()
  u.crossVectors(b,t).normalize()
  for(let j=0;j<q;j++){
   const a=2*Math.PI*j/q
   path.push(...points[i].clone().addScaledVector(b,d/2*Math.sin(a)).addScaledVector(u,d/2*Math.cos(a)).toArray())
   if(i){const A=i*q+j,B=i*q+(j+1)%q;index.push(A-q,B-q,A,A,B-q,B)}
  }
 }
 const m=(p.length-1)*q
 for(let j=1;j<q-1;j++)index.push(0,j+1,j,m,m+j,m+j+1)
 return {pos:path,idx:index}
}
function solid({pos,idx},color){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals()
 return new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.7}))
}
const p7=['J11','J12']
export function makeLoom(scene){
 const root=new T.Group(),view=new Map()
 root.scale.setScalar(.001);scene.add(root)
 const panel=solid(rear.panel,0xa5b4b8),ring=solid(rear.gland,0xf6ad24)
 root.add(panel,ring)
 const add=(key,pts,d,col)=>{
  const mesh=solid(jacket(pts,d),col)
  view.set(key,mesh);root.add(mesh)
 }
 for(const [id,d,pts]of runs){
  const i=+id.slice(1)
  add(id,pts,d,p7.includes(id)?0xa153a5:[2,13,14,15,16,17,19,20].includes(i)?0x2265b4:0xe67614)
  if(p7.includes(id)){
   add(id+'-old',options.find(v=>v[0]===id&&!v[1])[3],d,0xba3828)
   add(id+'-imp',pts,5.3,0x028279)
  }
 }
 return {root,show(mode,focus){
  for(const [key,m]of view){
   const id=key.slice(0,3)
   const pair=p7.includes(id)
   m.visible=mode===2?key.endsWith('-old'):mode===3?key===id&&pair:mode===4?key.endsWith('-imp'):key===id
   if(m.visible&&mode<2&&focus!=='all'&&focus!=='port')m.visible=focus===key
   if(m.visible&&focus==='port')m.visible=key==='J13'
  }
  panel.visible=mode===0&&['port','J13'].includes(focus)
  ring.visible=mode===0&&['port','J13','all'].includes(focus)
 }}
}
export function loomView(mode,focus){
 if(mode>=2)return [0,.308,-.054,.132,-2.96,.64]
 if(focus==='port')return [-.096,.365,-.1565,.052,-2.45,.25]
 if(focus==='all')return [0,.342,-.066,.331,-2.65,.39]
 const pts=runs.find(l=>l[0]===focus)[2].map(x=>new T.Vector3(...x))
 const bb=new T.Box3().setFromPoints(pts),r=bb.getBoundingSphere(new T.Sphere())
 return [...r.center.multiplyScalar(.001).toArray(),Math.max(.063,r.radius*.00132),-2.67,.55]
}
