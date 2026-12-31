// PDF plates from the exact in-lab triangle sets. No external assets.
import { chromium } from 'playwright-core'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
const folder='tmp/pdfs/sim24/plates'
await mkdir(folder,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const page=await browser.newPage()
 const origin=process.env.LAB_URL||'http://127.0.0.1:8784/'
 await page.goto(new URL('lab24.html?cpu=1',origin).href)
 await page.evaluate(async()=>{
  const T=await import('./vendor/three.module.min.js')
  const {make24}=await import('./model24.mjs')
  const {buildCartridge}=await import('./cartridge24.mjs')
  const {default:cad}=await import('./sim24/cad.mjs')
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setClearColor(0,0)
  const world=new T.Scene(),robot=make24(world),cassette=buildCartridge(true)
  world.add(cassette.root);cassette.root.scale.setScalar(.001)
  const sun=new T.DirectionalLight(0xfff3e3,2.25);sun.position.set(-3,6,4)
  const rim=new T.DirectionalLight(0xd0f4fa,1.1);rim.position.set(2,2,-3)
  world.add(sun,rim,new T.HemisphereLight(0xf0faff,0xcadcea,1.94))
  const cache=new Map(),line=new T.LineBasicMaterial({color:'#112d3a',transparent:true,opacity:.36})
  const cam=new T.OrthographicCamera(-1,1,1,-1,.005,10)
  window.capture=({key,part=0,w=1600,h=1500,az=.68,el=.31,explode=0,cut=2,stroke=0,ang=0,pan=0,pitch=0,mask=''})=>{
   renderer.setSize(w,h);robot.root.visible=part!==10;cassette.root.visible=part===10
   if(part===10)cassette.pose(stroke,explode,cut)
   else{
    robot.isolate(part)
    const a={angle:ang,slide:0,gap:.55}
    robot.pose({truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[a,a],pan,tilt:pitch,explode})
    if(mask)robot.root.children.forEach((m,i)=>{m.visible=m.visible&&new RegExp(mask).test(cad.instances[i].id)})
   }
   world.updateMatrixWorld(true)
   cam.position.setFromSphericalCoords(3,Math.PI/2-el,az)
   cam.lookAt(0,0,0);cam.updateMatrixWorld(true)
   const box=new T.Box3(),q=new T.Vector3(),M=new T.Matrix4()
   const objs=[]
   world.traverseVisible(o=>{if(o.isMesh)objs.push(o)})
   for(const m of objs){
    const p=m.geometry.getAttribute('position')
    M.multiplyMatrices(cam.matrixWorldInverse,m.matrixWorld)
    for(let i=0;i<p.count;i++)box.expandByPoint(q.fromBufferAttribute(p,i).applyMatrix4(M))
    if(m.userData.edge?.userData.id!==m.geometry.id){
     if(m.userData.edge)m.remove(m.userData.edge)
     if(!cache.has(m.geometry.id))cache.set(m.geometry.id,new T.EdgesGeometry(m.geometry,34))
     const o=new T.LineSegments(cache.get(m.geometry.id),line)
     o.userData.id=m.geometry.id;m.userData.edge=o;m.add(o)
    }
   }
   const ctr=box.getCenter(new T.Vector3()),span=box.getSize(new T.Vector3())
   const dy=Math.max(span.y,span.x*h/w)*.525,dx=dy*w/h
   Object.assign(cam,{left:ctr.x-dx,right:ctr.x+dx,top:ctr.y+dy,bottom:ctr.y-dy})
   cam.updateProjectionMatrix()
   renderer.render(world,cam)
   return renderer.domElement.toDataURL('image/png').split(',')[1]
  }
  window.svgPng=async(svg)=>{
   const img=new Image()
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
   await img.decode()
   const c=document.createElement('canvas');c.width=1900;c.height=Math.round(1900*img.height/img.width)
   c.getContext('2d').drawImage(img,0,0,c.width,c.height)
   return c.toDataURL('image/png').split(',')[1]
  }
 })
 if(!process.argv.includes('--boards'))for(const spec of [
  {key:'hero',w:1720,h:1920,az:.62,el:.23,pan:-11,pitch:4},
  {key:'front',w:1390,h:1450,az:0,el:0},
  {key:'parts',w:1800,h:1540,az:-.8,el:.48,explode:.87},
  {key:'radar',w:1680,h:1340,part:11,pitch:-45,pan:-9,az:1.0,el:.26},
  {key:'shoulder',part:8,az:1.12,el:.42},
  {key:'brake',part:7,az:-.93,el:.55},
  {key:'catch',part:5,az:.84,el:.55},
  {key:'cut',part:10,az:1.30,el:.55,w:1680,h:1150},
  {key:'exploded',part:10,az:1.31,el:.49,explode:.88,cut:0,w:1960,h:970},
  {key:'tray',part:0,mask:'^(P05|P10|F06)$',az:.32,el:.92,w:1400,h:900},
  {key:'rollers',part:1,mask:'^(T0[1234569]|T1[0123]|K07)$',az:.94,el:.6,w:1400,h:820},
  {key:'grip',part:6,az:.86,el:.55,w:1550,h:1150}
 ]){
  const png=await page.evaluate(spec=>window.capture(spec),spec)
  await writeFile(folder+'/'+spec.key+'.png',Buffer.from(png,'base64'))
  console.log(spec.key,png.length)
 }
 for(const [folderId,prefix] of [['power','XR24'],['dist','XP24'],['control','XL22'],['stable','back'],['triple','back7']]){
  const svg=await readFile('docs/SIM24/'+folderId+'/'+(prefix==='back7'?'back':prefix)+'.svg','utf8')
  const data=await page.evaluate(s=>window.svgPng(s),svg)
  await writeFile(folder+'/'+prefix+'.png',Buffer.from(data,'base64'))
 }
}finally{await browser.close()}
