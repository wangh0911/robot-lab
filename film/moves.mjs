// Run in robot-lab while the local lab server is running. No user browser profile or map writes.
import {chromium} from 'playwright-core'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
const dir='tmp/film'
await mkdir(dir,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
try{
 const p=await b.newPage({viewport:{width:1200,height:840}})
 await p.route('**/film-stage',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas id="house" style="width:1080px;height:816px"></canvas><canvas id="map" width="960" height="648"></canvas><canvas id="eye" width="640" height="400"></canvas>'}))
 await p.route('**/scene13.mjs',async route=>{
 const src=(await readFile('web/scene13.mjs','utf8')).replace('910 / width','1180 / width').replace('const span = detail','const span = view==="hero"?1.18:detail').replace('    cam.updateProjectionMatrix()',`
    if(view==="hero"){
      const angle=h.arc
      cam.position.set(p.x+Math.cos(angle)*4,2.3+.7*Math.cos(2*angle),-p.y+Math.sin(angle)*4)
      cam.lookAt(p.x,.29,-p.y)
    }
    cam.updateProjectionMatrix()`)
 await route.fulfill({contentType:'text/javascript',body:src})
 })
 await p.exposeFunction('dump',async(name,data)=>writeFile(dir+'/'+name+'.jpg',Buffer.from(data.split(',')[1],'base64')))
 p.on('console',m=>console.log(m.text()))
 await p.goto('http://127.0.0.1:8765/film-stage')
 for(const run of process.argv.slice(2)){
 const data=await p.evaluate(async run=>{
 const {House}=await import('/house13.mjs'), {Courier}=await import('/courier14.mjs'),{scene13}=await import('/scene13.mjs'),{mapView}=await import('/home-controls.mjs'),{syncLoads}=await import('/eye14.mjs'),T=await import('/vendor/three.module.min.js')
 const sample=(await import('/example13.mjs')).default
 const eye=document.querySelector('#eye'),map=document.querySelector('#map'),draw=mapView()
 const survey=run==='survey',hero=run==='hero',nav=run==='nav'
 const h=survey?new House():nav||hero?new House(sample):new Courier(sample,({box:'卧室',missing:'缺货',swap:'换位'})[run]||'日常',eye)
 const r=h.r,j=h.job
 const view=scene13(document.querySelector('#house'),()=>{},true,s=>{
  const sync=syncLoads(s,true)
  const pad=new T.Mesh(new T.RingGeometry(.15,.19,48),new T.MeshBasicMaterial({color:0xf49926,side:T.DoubleSide}))
  pad.rotation.x=-Math.PI/2;s.add(pad)
  return h=>{
   pad.visible=!!j
   if(j){sync(j.items);const q=j.zone;pad.position.set(q.x,.015,-q.y)}
  }
 })
 const canvas=document.querySelector('#house')
 const positions=[]
 const {integrate}=await import('/sim.mjs')
 let ix=0
 for(const name of ['客厅','厨房','卧室','书房']){
   h.moveTo(name)
   for(let k=0;k<24;k++){
    h.step()
    if(k===1||k===23){
     draw(h);await window.dump('loc'+ix++,map.toDataURL('image/jpeg',.95))
     console.log(name,k,r.slam.lost,r.p)
    }
   }
 }
 let q={x:0,y:0,a:0}
 for(const [l,r] of [[.22,.22],[.06,.28],[-.185,.185]]){
  for(let i=0;i<75;i++){
   q=integrate(q,l,r,.04);positions.push({...q,l,r})
  }
 }
 return positions
 },run)
 await writeFile(dir+'/paths.json',JSON.stringify(data))
 }
}finally{await b.close()}