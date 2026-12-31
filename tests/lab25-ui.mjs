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
   await p.goto(root+'lab25.html')
   await p.waitForSelector('#tabs button',{timeout:9000})
   for(let [i,n] of [6,24,6,8,9,9,10,67,12].entries()){
    await p.locator('#tabs button').nth(i).click()
    await p.waitForFunction(n=>document.querySelector('#records').rows.length===n+1,n,{timeout:6500})
    if(i===1){await p.selectOption('#step','35');await p.selectOption('#g','0');assert.match(await p.innerText('#stats'),/8 \/ 12/)}
    if(i===3){await p.selectOption('#mode','stress');assert.match(await p.innerText('#records'),/24.34/)}
    if(i===4){await p.selectOption('#baud','115200');assert.match(await p.innerText('#stats'),/拒绝/)}
    if(i===5){await p.selectOption('#load','高阻');assert.match(await p.innerText('#stats'),/62.8/)}
    if(i===8){
     assert.match(await p.innerText('#stats'),/205\.12/)
     await p.selectOption('#wall','0.6');assert.match(await p.innerText('#stats'),/-5\.11/)
     await p.selectOption('#moduleMass','55');assert.match(await p.innerText('#warn'),/超出头部组/)
     await p.selectOption('#moduleMass','46');await p.selectOption('#wall','0.65')
     await p.screenshot({path:'tmp/25plastics.png'})
    }
    if(i===0||i===3)await p.screenshot({path:'tmp/25ui'+i+'.png'})
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   await p.setViewportSize({width:390,height:844})
   await p.locator('#tabs button').first().click()
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.setViewportSize({width:1380,height:940})
  }
  await p.goto(root+'dispatch25.html'+(cpu?'?cpu=1':''))
  await p.waitForFunction(()=>document.getElementById('state')?.textContent.includes('等待授权'),null,{timeout:24000})
  await p.click('#go')
  await p.waitForFunction(()=>!document.getElementById('state').textContent.includes('等待授权'))
  await p.click('#stop')
  await p.waitForFunction(()=>document.getElementById('state').textContent.includes('已暂停'))
  console.log(cpu?'CPU':'GL',await p.innerText('#state'),await p.innerText('#backend'))
  await p.screenshot({path:'tmp/25dispatch'+Number(cpu)+'.png'})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}