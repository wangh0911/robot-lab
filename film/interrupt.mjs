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
 const rows=[]
 const orders={stop:'授权把杯子送到书房',cup:'授权把杯子送到书房',box:'授权把盒子送到书房',swap:'授权把杯子送到厨房',survey:'授权全屋建图',nav:'授权去厨房',missing:'授权把杯子送到客厅'}
 if(!hero)h.command(orders[run],true)
 let index=0,lastEye=-1
 const save=(file,c)=>window.dump(file,c.toDataURL('image/jpeg',.94))
 for(let n=0;n<14500;n++){
  const sec=n/50
  if(hero){
   if(n>=720)break
   r.time=sec;h.arc=-.72+sec*.39
   r.pan=28*Math.sin(sec*1.5);r.tilt=12*Math.cos(sec*1.5)
   for(let k=0;k<2;k++){r.arms[k].angle=23+22*Math.sin(sec*1.2+k*3);r.arms[k].gap=.57+.4*Math.cos(sec*2+k)}
  }
  if(n===2080)h.command('急停',true)
  if(n===2180)r.reset()
  if(n===2380)h.command('授权继续配送',true)
  const end=n>=2470
  const step=j?.step,detail=j?.detail
  const every=hero?2:survey?9:nav?5:run==='missing'?28:run==='swap'?10:run==='box'?4:detail?1:step==='carry'?3:4
  if(n>=1980&&(n%5===0||end)){
   let camera=hero?'hero':detail?'grip':survey||nav?'wide':step==='scan'||step==='check'||step==='dock'||step==='pick'||(step==='carry'&&sec>51&&sec<59)?'near':'wide'
   if(run==='cup'&&sec>9&&sec<18)camera='near'
   if(run==='cup'&&sec>41.8&&sec<50.5)camera='wide'
   if(end)camera='near'
   if(run==='missing')camera='wide'
   view.view(camera);view.render(h)
   const stem=run+index
   const pending=[save(stem,canvas)]
   if(!hero){draw(h);pending.push(save(stem+'m',map))}
   if(j&&j.frames&&lastEye!==j.frames){lastEye=j.frames;pending.push(save(run+'eye'+lastEye,eye))}
   await Promise.all(pending)
   if(n%20===0)console.log(n,j.paused,j.step,j.phase,r.logs[0].msg);rows.push({paused:j.paused,i:index,t:sec,step:step||'',stage:j?.phase||'',cam:camera,eye:lastEye,coverage:r.slam.percent,x:r.p.x,y:r.p.y,a:r.p.a,hold:+!!r.yielding,detours:h.tracker.detours,height:j?.target?.body.translation().y||0,contacts:j?.target?.contacts||0,score:j?.seen?.score||0,err:j?.error||0,goal:h.destination})
   if(++index%200===0)console.log(run,index,sec)
  }
  if(end)break
  if(!hero)h.step()
 }
 console.log(run,rows.length,r.logs[0].msg);h.dispose()
 return rows
 },run)
 await writeFile(dir+'/'+run+'.json',JSON.stringify(data))
 }
}finally{await b.close()}
