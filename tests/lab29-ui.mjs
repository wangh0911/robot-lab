import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('tmp',{recursive:true})
const root=process.env.LAB_URL||'http://127.0.0.1:8784/'
for(const cpu of [true,false]){
 const b=await chromium.launch({channel:'chrome',args:cpu?['--disable-webgl']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const page=await b.newPage({viewport:{width:1370,height:1100}})
  const errors=[]
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto(root+'lab29.html')
  await page.waitForSelector('#cursor',{state:'attached'})
  assert.match(await page.innerText('#engine'),cpu?/CPU/:/WebGL/)
  assert.match(await page.innerText('#summary'),/抵达终点/)
  await page.locator('#time').fill('140')
  await page.locator('#time').blur()
  await page.screenshot({path:'tmp/29lab'+Number(cpu)+'.png'})
  await page.click('#run')
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>3)
  await page.click('#play')
  if(cpu){
   for(let i=1;i<=3;i++)await page.locator('#views button').nth(i).click()
   await page.selectOption('#channel','5')
   await page.selectOption('#ratio','1')
   assert.match(await page.innerText('#summary'),/已退出|受阻/)
   await page.selectOption('#ratio','1.35')
   await page.click('#crawl')
   assert.equal(await page.inputValue('#speed'),'0.15')
   await page.selectOption('#floor','wet')
   assert.ok(await page.isDisabled('#crawl'))
   await page.selectOption('#kind','shoe')
   assert.match(await page.innerText('#summary'),/停车/)
   await page.selectOption('#kind','snare')
   assert.match(await page.innerText('#summary'),/脱困后抵达/)
   await page.uncheck('#rearClear')
   assert.match(await page.innerText('#summary'),/需人工确认/)
   await page.click('#reset')
   const [down]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
   assert.equal(await down.failure(),null)
   for(const [i,n] of [336,112,108,108,132,84,892,20,120,6,600,5,14,108,5].entries()){
    await page.locator('#tabs button').nth(i).click()
    assert.equal(await page.locator('#records tr').count(),n+1)
   }
   await page.setViewportSize({width:390,height:844})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await page.setViewportSize({width:1370,height:940})
  }
  await page.goto(root+'dispatch29.html'+(cpu?'?cpu=1':''))
  const wait=s=>page.waitForFunction(s=>document.getElementById('state')?.textContent.includes(s),s,{timeout:24000})
  await wait('等待授权')
  await page.click('#go')
  await page.waitForFunction(()=>document.getElementById('face28')?.textContent.includes('寻找'))
  await page.click('#stop')
  await wait('已暂停')
  await page.click('#estop')
  await wait('急停锁定')
  console.log(cpu?'CPU':'GL',await page.innerText('#backend'),await page.innerText('#state'))
  assert.deepEqual(errors,[])
 }finally{await b.close()}
}
