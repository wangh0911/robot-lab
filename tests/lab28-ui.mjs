import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('tmp',{recursive:true})
const root=process.env.LAB_URL||'http://127.0.0.1:8784/'
for(const cpu of [true,false]){
 const browser=await chromium.launch({channel:'chrome',args:cpu?['--disable-webgl']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const p=await browser.newPage({viewport:{width:1360,height:930},reducedMotion:'no-preference'})
 p.setDefaultTimeout(12000)
 let errors=[]
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 const press=(id,i)=>p.locator('#'+id+' button').nth(i).click()
 try{
  await p.goto(root+'lab28.html')
  await p.waitForSelector('#tiles button')
  assert.match(await p.innerText('#engine'),cpu?/CPU/:/WebGL/)
  const start=await p.innerText('#pan')
  await p.waitForFunction(v=>document.querySelector('#pan').textContent!==v,start)
  await p.screenshot({path:'tmp/28ui'+Number(cpu)+'.png'})
  if(cpu){
   for(let i=0;i<8;i++){
    await press('tiles',i)
    assert.equal((await p.innerText('#status')).slice(0,2),['待命','聆听','寻找','搬运','完成','礼让','检修','警报'][i])
   }
   await press('views',1);await press('tiles',4)
   await p.locator('#stage').screenshot({path:'tmp/28face.png'})
   await p.click('#cycle');await p.click('#pause')
   assert.match(await p.innerText('#pause'),/播放/)
   await p.click('#pause')
   for(let [i,count] of [8,12,16,20,17,12,4].entries()){
    await press('tabs',i)
    assert.equal(await p.locator('#records tr').count(),count+1)
    if(i===1){await p.selectOption('#sel0','0.65');assert.match(await p.innerText('#panel'),/触底/)}
    if(i===2){await p.selectOption('#sel3','0');assert.match(await p.innerText('#panel'),/轴座超限/)}
    if(i===3){
     assert.match(await p.innerText('#stats'),/46.33/)
     await p.selectOption('#sel2','85');assert.match(await p.innerText('#panel'),/有效风量低/)
    }
    if(i===4){
     for(let j=0;j<7;j++){
      await p.click('#fail');assert.match(await p.innerText('#panel'),/保持检修锁定/)
      await p.click('#next')
     }
     assert.match(await p.innerText('#panel'),/112 s/)
     await p.click('#reset')
    }
    if(i===5){await p.selectOption('#sel0','地毯');assert.match(await p.innerText('#stats'),/0 \/ 12/);await press('choices',3);assert.equal(await p.locator('#records tr').count(),15)}
    if(i===6){
     await p.selectOption('#sel0','D28')
     const [f]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
     assert.equal(f.suggestedFilename(),'D28.stl');assert.equal(await f.failure(),null)
     await p.locator('#stage').screenshot({path:'tmp/28parts.png'})
    }
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   await p.setViewportSize({width:390,height:844})
   await press('tabs',0)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.setViewportSize({width:1360,height:930})
  }
  await p.goto(root+'dispatch28.html'+(cpu?'?cpu=1':''))
  const wait=txt=>p.waitForFunction(v=>document.getElementById('state')?.textContent.includes(v),txt,{timeout:24000})
  await wait('等待授权')
  await p.click('#go')
  await p.waitForFunction(()=>document.getElementById('face28').textContent.includes('寻找'))
  await p.click('#stop')
  await wait('已暂停')
  assert.match(await p.innerText('#face28'),/礼让/)
  await p.click('#estop')
  await wait('急停锁定')
  assert.match(await p.innerText('#face28'),/警报/)
  console.log(cpu?'CPU':'GL',await p.innerText('#state'),await p.innerText('#backend'))
  await p.screenshot({path:'tmp/28dispatch'+Number(cpu)+'.png'})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
