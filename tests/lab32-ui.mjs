import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const root=process.env.LAB_URL||'http://127.0.0.1:8793/'
mkdirSync('tmp',{recursive:true})
for(const cpu of [true,false]){
 const b=await chromium.launch({channel:'chrome',args:cpu?['--disable-webgl']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:1440,height:1160}})
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(35000)
  let requests=0
  await p.route('**/api/vision31',async route=>{
   if(route.request().method()==='POST')requests++
   await route.fulfill({json:{ready:false,workspaces:true,host:'test.invalid',model:'TEST'}})
  })
  await p.goto(root+'lab32.html')
  const wait=s=>p.waitForFunction(s=>document.getElementById('state').textContent.includes(s),s)
  await wait('等待授权')
  assert.match(await p.innerText('#backend'),cpu?/软件/:/WebGL/)
  await p.click('#cloudPanel>summary')
  await p.click('#inspect')
  assert.match(await p.innerText('#status31'),/请先配置/)
  await p.click('#cloudPanel>summary')
  await p.selectOption('#case32','miss')
  await p.click('#stage32')
  assert.match(await p.innerText('#report32'),/放置样品/)
  if(!cpu)await p.click('#clear32')
  await p.click('#launch32')
  await p.waitForFunction(()=>document.getElementById('tries32').textContent.includes('/ 2'))
  if(cpu&&process.env.SIM32_LONG){
   await p.waitForFunction(()=>document.getElementById('rise32').textContent.includes('mm'),null,{timeout:160000})
   await p.click('#blind32 summary')
   await p.screenshot({path:'tmp/32live.png'})
   assert.match(await p.innerText('#tries32'),/2 \/ 2/)
   const [down]=await Promise.all([p.waitForEvent('download'),p.click('#log32')])
   assert.equal(await down.failure(),null)
   await p.waitForFunction(()=>document.getElementById('state').textContent.includes('配送完成'),null,{timeout:240000})
   await p.click('#blind32 summary')
   await p.screenshot({path:'tmp/32done.png'})
   console.log(await p.innerText('#report32'))
  }else{
   await p.click('#estop')
   await wait('锁定')
   assert.ok(await p.isDisabled('#launch32'))
  }
  assert.equal(requests,0)
  await p.setViewportSize({width:390,height:844})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log(cpu?'CPU':'WebGL 2','OK')
 }finally{await b.close()}
}
