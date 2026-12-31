import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const root=process.env.LAB_URL||'http://127.0.0.1:8784/'
for(const cpu of [true,false]){
 const browser=await chromium.launch({channel:'chrome',args:cpu?['--disable-webgl']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const p=await browser.newPage({viewport:{width:1380,height:940}})
 let errors=[]
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 try{
  if(cpu){
   await p.goto(root+'lab26.html')
   await p.waitForSelector('#tabs button',{timeout:9000})
   for(let [i,n] of [4,7,100,9,18,24,4,4].entries()){
    await p.locator('#tabs button').nth(i).click()
    await p.waitForFunction(n=>document.querySelector('#records').rows.length===n+1,n,{timeout:5500})
    if(i===0){
     await p.screenshot({path:'tmp/26ui.png'})
     await p.locator('#split').fill('0')
     assert.equal(await p.innerText('#amount'),'0 mm')
     await p.locator('#split').fill('46')
    }
    if(i===1){
     await p.screenshot({path:'tmp/26inner.png'})
     await p.selectOption('#bed','180')
     assert.match(await p.innerText('#warn'),/不足/)
     await p.selectOption('#file','fit-40')
     const [f]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
     assert.equal(f.suggestedFilename(),'fit-40.stl')
     assert.equal(await f.failure(),null)
    }
    if(i===2){await p.selectOption('#seam','0.2');assert.match(await p.innerText('#stats'),/挤压/)}
    if(i===3){assert.match(await p.innerText('#stats'),/0.155/)}
    if(i===5){await p.selectOption('#step','35');assert.match(await p.innerText('#stats'),/20 \/ 24/)}
    if(i===6){assert.match(await p.innerText('#stats'),/9.26/);await p.selectOption('#mode','深度全失');assert.match(await p.innerText('#stats'),/2 \/ 2/)}
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   await p.setViewportSize({width:390,height:844})
   await p.locator('#tabs button').first().click()
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.setViewportSize({width:1380,height:940})
  }
  await p.goto(root+'dispatch26.html'+(cpu?'?cpu=1':''))
  await p.waitForFunction(()=>document.getElementById('state')?.textContent.includes('等待授权'),null,{timeout:24000})
  await p.click('#go')
  await p.waitForFunction(()=>!document.getElementById('state').textContent.includes('等待授权'))
  await p.click('#stop')
  await p.waitForFunction(()=>document.getElementById('state').textContent.includes('已暂停'))
  console.log(cpu?'CPU':'GL',await p.innerText('#state'),await p.innerText('#backend'))
  await p.screenshot({path:'tmp/26dispatch'+Number(cpu)+'.png'})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}