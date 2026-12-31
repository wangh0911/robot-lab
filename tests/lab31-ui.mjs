import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.env.LAB_URL||'http://127.0.0.1:8792/'
mkdirSync('tmp',{recursive:true})
for(const cpu of [true,false]){
 const b=await chromium.launch({channel:'chrome',args:cpu?['--disable-webgl']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
 const p=await b.newPage({viewport:{width:1390,height:1040}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000)
 let calls=0,body
 await p.route('**/api/vision31',async route=>{
  const req=route.request()
  let data={ready:true,host:'mock.invalid',model:'TEST'}
  if(req.method()==='POST'){
   calls++;body=req.postDataJSON()
   data={scene:'本地协议测试',objects:[{name:'星形摆件',color:'金色',match:true,score:.95,box:[10,20,400,900]}]}
  }
  await route.fulfill({json:data})
 })
 await p.goto(base+'lab31.html')
 await p.waitForFunction(()=>document.getElementById('state').textContent.includes('等待授权'))
 assert.match(await p.innerText('#backend'),cpu?/软件/:/WebGL/)
 await p.click('#inspect')
 assert.equal(calls,0)
 await p.fill('#query','金色星形摆件');await p.check('#consent')
 await p.click('#inspect');await p.waitForSelector('#labels button')
 assert.deepEqual(Object.keys(body).sort(),['image','query'])
 assert.equal(body.query,'金色星形摆件')
 assert.match(body.image,/^data:image\/jpeg;base64,/)
 assert.match(await p.innerText('#state'),/等待授权/)
 await p.click('#close31')
 const shot=await p.locator('#eye').screenshot()
 await p.setInputFiles('#photo',{name:'input.png',mimeType:'image/png',buffer:shot})
 await p.waitForSelector('#inspectPhoto');assert.equal(calls,1)
 await p.click('#inspectPhoto');await p.waitForSelector('#labels button')
 assert.equal(calls,2);await p.click('#close31');await p.uncheck('#consent')
 await p.click('#samples summary')
 await p.click('#place');assert.match(await p.innerText('#sampleState'),/已放置/)
 await p.click('#teach')
 await p.waitForFunction(()=>document.getElementById('state').textContent.includes('扫描')||document.getElementById('flow').firstElementChild.className==='active')
 await p.click('#estop')
 await p.waitForFunction(()=>document.getElementById('state').textContent.includes('锁定'))
 assert.equal(calls,2)
 await p.goto(base+'lift31.html')
 await p.waitForSelector('#metrics article')
 assert.match(await p.innerText('#summary'),/完成送达/)
 await p.screenshot({path:'tmp/31lift'+Number(cpu)+'.png'})
 await p.click('#one');assert.equal(await p.inputValue('#grams'),'500')
 await p.selectOption('#support','0')
 assert.match(await p.innerText('#summary'),/摩擦不足/)
 await p.click('#jam')
 assert.match(await p.innerText('#summary'),/越限|超时/)
 await p.setViewportSize({width:390,height:844})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[])
 console.log(cpu?'CPU':'GL','photo isolation, frame, teaching, emergency, lift controls OK')
 }finally{await b.close()}
}
