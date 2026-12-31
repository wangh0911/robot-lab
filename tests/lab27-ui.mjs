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
   await p.goto(root+'lab27.html')
   await p.waitForSelector('#tabs button',{timeout:9000})
   for(let [i,n] of [7,6,16,16,14,14,14,48,14,10,174].entries()){
    await p.locator('#tabs button').nth(i).click()
    await p.waitForFunction(i=>document.querySelectorAll('#tabs button')[i].classList.contains('on'),i)
    await p.waitForFunction(n=>document.querySelector('#records').rows.length===n+1,n,{timeout:9000})
    if(i===0){
     await p.screenshot({path:'tmp/27ui.png'})
     await p.locator('#split').fill('0')
     assert.equal(await p.innerText('#amount'),'0%')
     await p.locator('#split').fill('65')
    }
    if(i===1){
     await p.selectOption('#part','C08-A');await p.selectOption('#bed','180')
     assert.match(await p.innerText('#warn'),/放不下/)
     await p.selectOption('#part','E27')
     const [f]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
     assert.equal(f.suggestedFilename(),'E27.stl');assert.equal(await f.failure(),null)
    }
    if(i===2){await p.selectOption('#loss','85');assert.match(await p.innerText('#stats'),/滑移风险/)}
    if(i===3){await p.selectOption('#stage','first');assert.match(await p.innerText('#stats'),/1.299/)}
    if(i===4){await p.selectOption('#mode','高阻堵风');assert.match(await p.innerText('#stats'),/85.54/)}
    if(i===5){await p.selectOption('#mode','高阻堵风');assert.match(await p.innerText('#stats'),/需复核/)}
    if(i===6){await p.selectOption('#variant','pre_drop');assert.match(await p.innerText('#stats'),/19.28/)}
    if(i===7){await p.selectOption('#step','35');assert.match(await p.innerText('#stats'),/36 . 48/)}
    if(i===8)assert.match(await p.innerText('#stats'),/9.26/)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   await p.setViewportSize({width:390,height:844})
   await p.locator('#tabs button').first().click()
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.setViewportSize({width:1380,height:940})
  }
  if(cpu){await p.goto(root+'drawing27.html');await p.waitForSelector('#plate[data-done=yes]')}
  await p.goto(root+'dispatch27.html'+(cpu?'?cpu=1':''))
  await p.waitForFunction(()=>document.getElementById('state')?.textContent.includes('等待授权'),null,{timeout:24000})
  await p.click('#go')
  await p.waitForFunction(()=>!document.getElementById('state').textContent.includes('等待授权'))
  await p.click('#stop')
  await p.waitForFunction(()=>document.getElementById('state').textContent.includes('已暂停'))
  console.log(cpu?'CPU':'GL',await p.innerText('#state'),await p.innerText('#backend'))
  await p.screenshot({path:'tmp/27dispatch'+Number(cpu)+'.png'})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}