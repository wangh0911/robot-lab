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
    if(view==='grip'){
  const {x,y}=h.job.zone
  cam.position.set(x+2.9,5.75,-y+3.4);cam.lookAt(x-.075,.21,-y)
 }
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
 const rows=[]
 const orders={cup:'授权把杯子送到书房',box:'授权把盒子送到书房',swap:'授权把杯子送到厨房',survey:'授权全屋建图',nav:'授权去厨房',missing:'授权把杯子送到客厅'}
 const hits=[]
 for(const [index,order] of ['授权把杯子送到书房','授权把盒子送到客厅','授权把杯子送到厨房'].entries()){
  h.command(order,true)
  let i=0
  for(let n=0;n<12000 && h.busy;n++){
   h.step()
   if(index>0 && (n%5===0||!h.busy)&&['park','down','open','raise','back',''].includes(j.step)){
    view.view('grip');view.render(h)
    await window.dump('chain'+index+'_'+i,canvas.toDataURL('image/jpeg',.94))
    i++
   }
  }
  hits.push([i,j.success,j.error]);console.log(order,i,j.success,j.error)
 }
 return hits
 },run)
 await writeFile(dir+'/chain.json',JSON.stringify(data))
 }
}finally{await b.close()}