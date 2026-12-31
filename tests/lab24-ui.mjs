import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const both=process.env.SIM24_CPU?[true]:[true,false]
for(const cpu of both){
 const browser=await chromium.launch({channel:'chrome',args:cpu?['--disable-webgl']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const p=await browser.newPage({viewport:{width:1440,height:973},deviceScaleFactor:1})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  p.setDefaultTimeout(50000)
  const endpoint=new URL('lab24.html',process.env.LAB_URL||'http://127.0.0.1:8765/')
  const shot=async(name,fullPage=false)=>{
   if(!process.env.SIM24_SHOTS)return
   await p.screenshot({path:'docs/SIM24/'+name+(cpu?'':'-gl')+'.png',fullPage})
  }
  const content=selector=>p.locator(selector).textContent()
  const pick=(key,value)=>p.selectOption('#'+key,String(value))
  const tab=k=>p.click('[data-tab='+k+']')
  const settle=()=>p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true)))))
  const width=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow')
  await p.goto(endpoint.href,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>document.querySelector('#chartMeta').textContent.length>0)
  await settle()
  assert.match(await content('#chartMeta'),cpu?/软件/:/WebGL/)
  console.log('renderer',await content('#chartMeta'))
  await shot('desk')
  await width()
  const canvasExtent=async()=>p.evaluate(()=>{
   const c=document.querySelector('#cad'),t=document.createElement('canvas')
   t.width=160;t.height=100
   const x=t.getContext('2d');x.drawImage(c,0,0,160,100)
   const a=x.getImageData(0,0,160,100).data
   let n=0
   for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-a[0])+Math.abs(a[i+1]-a[1])+Math.abs(a[i+2]-a[2])>40)n++
   return n
  })
  assert.ok(await canvasExtent()>500,'3d body blank')
  assert.equal(await p.inputValue('#part'),'13')
  assert.match(await content('#metrics'),/12\.292/)
  await pick('brMode',11)
  assert.match(await content('#metrics'),/12\.283/)
  for(const [mode,name]of [[11,'p3'],[10,'grip-p3'],[7,'journals'],[8,'mount-p2'],[9,'limit-p2']]){
   await pick('brMode',mode);await settle()
   const n=await canvasExtent();console.log(name,n,(await content('#chartMeta')).slice(0,38))
   assert.ok(n>40,name+' geometry missing')
   await shot(name)
   if(mode===9||mode===10){
    await p.fill('#explode',mode===9?'80':'30');await settle()
    await shot(name+'-exp')
    assert.ok(await canvasExtent()>30,'exploded '+name)
    await p.fill('#explode','0')
    if(mode===10){await p.fill('#opening','68');await settle();await shot('grip-p3-closed');await p.fill('#opening','128')}
   }
  }
  await p.click('#pluslinks a[href="#bearingFit"]')
  await p.locator('#brPanel').waitFor()
  for(let i=15;i<=26;i++){
   await pick('brPanel',i);await settle()
   if(i>=23&&i<=25&&process.env.SIM24_PREVIEW)continue
   const title=await content('#title')
   console.log(i,title,(await content('#metrics')).slice(0,38))
   assert.ok(title&&!/undefined|NaN/.test(await content('#metrics')),'panel values #'+i)
   if(cpu||[17,22,23,26].includes(i))await shot('trial-'+i)
   for(const idx of [1,2,0]){
    await pick('brTable',idx)
    assert.ok(await p.locator('#tb tr').count()>0,'table '+i+' '+idx)
    await width()
   }
  }
  for(const i of [1,2,3,7,13,15,16,18,21,0]){
   await pick('brFault',i)
   const pass=(i===0||i===3)
   assert.equal((await content('#result')).includes('仅满足'),pass,'fault '+i+' '+await content('#result'))
  }
  await p.click('#variants button[data-v=logicD]')
  await p.locator('#inject').waitFor()
  await p.click('#variants button[data-v=p3guard]')
  await p.locator('#brFault').waitFor()
  await p.click('a[href="#p3"]')
  await p.locator('#brMode').waitFor()
  assert.equal(await p.inputValue('#brMode'),'11')
  const link=await p.locator('a.mainlink').getAttribute('href')
  assert.match(link,/variant=P3/)
  await p.setViewportSize({width:390,height:844});await settle();await width()
  if(cpu)await shot('small-p3')
  await p.setViewportSize({width:1440,height:973})
  for(const page of ['home24','dispatch24']){
   await p.goto(new URL(page+'.html?variant=P3'+(cpu?'&cpu=1':''),endpoint).href)
   await p.waitForFunction(()=>document.getElementById('mechanical')?.textContent.includes('24D-P3 · 12.283'))
   assert.match(await p.getAttribute('#mechanical','href'),/#p3/)
   if(page==='dispatch24'){
    await p.waitForFunction(()=>document.getElementById('state')?.textContent.includes('等待授权'))
    await settle();await shot('dispatch-p3')
    await p.click('#go')
    await p.waitForFunction(()=>!document.getElementById('state').textContent.includes('等待授权'))
    await p.click('#stop')
   }else await shot('nav-p3')
   await p.click('#mechanical')
   await p.locator('#brMode').waitFor()
   assert.equal(await p.inputValue('#brMode'),'11')
  }
  assert.deepEqual(errors,[])
  console.log(cpu?'P3 CPU ready':'P3 GL ready')
  await p.click('a[href="#pickup"]')
  await p.locator('#brPanel').waitFor()
  assert.equal(await p.inputValue('#brPanel'),'27')
  await settle()
  assert.match(await content('#title'),/逐单复核/)
  for(const i of [1,2,0]){await pick('brTable',i);assert.ok(await p.locator('#tb tr').count()>0);await width()}
  await shot('replay-p31')
  for(const k of [28,29]){
   await pick('brPanel',k)
   assert.match(await content('#title'),/44 单/)
   for(const v of [1,2,0]){await pick('brTable',v);await width();assert.ok(await p.locator('#tb tr').count()>0)}
  }
  await pick('brPanel',30)
  assert.match(await content('#metrics'),/20.67/)
  assert.match(await content('#metrics'),/3.53/)
  await shot('slide31')
  await tab('power')
  await pick('measure',17)
  for(const i of [0,1,2,3,4,5]){
   await pick('t8View',i);await settle();await width()
   assert.ok(await p.locator('#tb tr').count()>0)
   assert.doesNotMatch(await content('#metrics'),/NaN|undefined/)
   if(i===0)assert.match(await content('#metrics'),/84/)
   if(i===2)assert.match(await content('#metrics'),/18.008/)
   if(i===0||i===2)await shot('t8-'+i)
  }
  assert.deepEqual(errors,[])
  await pick('measure',18)
  for(const i of [0,1,2,3,4,5]){
   await pick('t9Case',i);await settle();await width()
   assert.equal((await content('#result')).includes('越过'),i>=3)
   for(const k of [1,2,0]){await pick('t9View',k);assert.ok(await p.locator('#tb tr').count()>0)}
  }
  await pick('t9Case',0);await pick('t9View',2)
  await shot('t9')
  await tab('orders')
  assert.equal(await p.locator('#brPanel').inputValue(),'23')
  assert.match(await p.getAttribute('a.mainlink','href'),/variant=P3/)
  await tab('assembly')
  assert.equal(await p.inputValue('#brMode'),'11')
  assert.deepEqual(errors,[])
  if(process.env.SIM24_PLUS)continue
  await p.goto(endpoint.href,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>document.querySelector('#chartMeta').textContent.length>0)
  await settle()
  for(const [mode,label,name]of [[1,'11.99','shaft-d'],[2,'650','seat-d'],[3,'101.02','drum-d'],[4,'1.287','gears-d'],[5,'199.7','skin-d'],[6,'33.78','ribs-d']]){
   await pick('brMode',mode);await settle()
   assert.ok((await content('#metrics')).includes(label),name+' metrics '+await content('#metrics'))
   assert.ok(await canvasExtent()>65,'blank 24D group '+mode)
   if(cpu)await shot(name)
   if(mode===4){await p.fill('#slide','200');await settle();assert.ok(await canvasExtent()>65);await p.fill('#slide','0')}
  }
  await pick('brMode',0)
  for(const [k,v,s,name]of [[0,'9.887',27,'bound-d'],[1,'767',4,'pulse-d'],[2,'2.176',8,'flexibility-d'],[3,'18 / 18',36,'fit-d'],[4,'单',1,'life-d'],[5,'12.509',3,'mass-d'],[6,'8826.24',29,'purchase-d'],[7,'96',96,'routes-d'],[8,'37.92',15,'channels-d'],[9,'1048576',8,'limits-r6'],[10,'2.81',7,'play-r6'],[11,'7040',15,'clamp-r6'],[12,'96',96,'route-r6'],[13,'11',27,'range-r6'],[14,'200000',40,'cycle-r6']]){
   if(k>=12&&process.env.SIM24_PREVIEW)continue
   if(!k){await p.click('a[href="#elastic"]');await p.locator('#brPanel').waitFor()}
   else await pick('brPanel',k)
   await settle();await width()
   const text=await content('#metrics')
   assert.ok(text.includes(v),'panel #'+k+' metrics '+text)
   assert.ok(await p.locator('#tb tr').count()>=s,'panel size #'+k)
   if(cpu)await shot(name)
   if(k===0){await pick('brCase',26);assert.match(await content('#result'),/拒绝/);await pick('brCase',0)}
   if(k===6){
    await pick('brSupplier',2)
    assert.match(await content('#tb'),/6901LLU/)
    assert.match(await content('#tb'),/TD62/)
    assert.doesNotMatch(await content('#tb'),/HRB 61901/)
    await pick('brSupplier',5);assert.match(await content('#tb'),/排除/)
    await pick('brSupplier',0)
   }
   if(k===8){
     await pick('brSource',3)
     assert.match(await content('#tb'),/日本/)
     assert.match(await content('#tb'),/泰国/)
     assert.doesNotMatch(await content('#tb'),/该页未列/)
     await pick('brSource',0)
     assert.match(await content('#tb'),/HRB/)
   }
   if(k===1){for(const t of [1,2,3,4,5,0]){await pick('brTrace',t);assert.ok(!/NaN|Infinity/.test(await p.innerHTML('#plot')))}}
   for(const t of [1,2]){await pick('brTable',t);assert.ok(await p.locator('#tb tr').count()>=1)}
   if(k===6)assert.equal(await p.locator('#tb tr').count(),61)
  }
  await p.click('a[href="#br12"]');await p.locator('#brMode').waitFor()
  await p.fill('#arm','27')
  await p.fill('#slide','218')
  assert.equal(await p.inputValue('#arm'),'0')
  await p.fill('#arm','10')
  assert.equal(await p.inputValue('#slide'),'0')
  await p.fill('#explode','73')
  await settle()
  await shot('modules')
  for(const part of [1,2,3,4,5,6,7,8,9,10,11,12,0]){
   await pick('part',part);await settle()
   assert.ok(await canvasExtent()>65,'blank subgroup '+part)
   if(part===12){
    assert.match(await content('#metrics'),/8740/)
    assert.equal(await p.locator('#tb tr').count(),20)
    await shot('loom')
    for(const [mode,v] of [[2,'-2.55'],[3,'1.95'],[4,'2.25']]){
     await pick('loomMode',mode);await settle()
     assert.ok((await content('#metrics')).includes(v),'brake replacement')
     assert.ok(await canvasExtent()>85)
     if(cpu)await shot('p7-'+mode)
    }
    await pick('loomMode',0)
    await pick('loomFocus','port');await settle()
    assert.match(await content('#title'),/J13/)
    assert.equal(await p.locator('#tb tr').count(),1)
    if(cpu)await shot('gland')
    await pick('loomMode',1)
    for(const k of ['J07','J11','J13','J20','all']){
     await pick('loomFocus',k);await settle()
     assert.ok(await canvasExtent()>6,'blank '+k)
    }
    for(const [j,n]of [[1,20],[2,64],[3,13]]){
     await pick('loomTable',j)
     assert.ok(await p.locator('#tb tr').count()>=n)
    }
    await pick('loomMode',0);await pick('loomTable',0)
   }
   if(part===10){
    if(cpu)await shot('cassette')
    for(const cutaway of [0,1,2]){
     await pick('cutaway',cutaway)
     await p.locator('#release').fill('1.1')
     await settle()
     assert.match(await content('#metrics'),/0.50/)
     assert.ok(await canvasExtent()>65)
    }
    await p.locator('#explode').fill('70');await settle()
    if(cpu)await shot('cassette-parts')
   }
   if(part===11){
    assert.equal(await p.inputValue('#subject'),'5')
    await p.fill('#headPan','-16')
    await p.fill('#headTilt','-45')
    await settle()
    assert.match(await p.innerText('#metrics'),/9\.11/)
    if(cpu)await shot('radar')
    for(const v of [0,6,7,8]){
     await pick('subject',v)
     assert.ok(await p.locator('#tb tr').count()>=2)
    }
   }
   if(cpu&&[5,7,9].includes(part))await shot('part'+part)
  }
  for(const name of ['strength','fall','gauge','magnet','guard','recovery','wear','fit','power','board','track','orders','energy','cost','review']){
   await tab(name)
   if(name==='guard'){
     await pick('failure','单腕正常升降');await p.click('#inject')
     assert.match(await content('#metrics'),/20\.00/)
     await pick('failure','阻尼丧失');await p.click('#inject')
     assert.match(await content('#result'),/锁停/)
     await pick('failure','正常转肩');await p.click('#inject')
     assert.match(await content('#result'),/锁停/)
     await p.click('#reset');await p.click('#inject')
     assert.match(await content('#metrics'),/1\.00/)
     await pick('failure','A 负极线阻大');await p.click('#inject')
     assert.match(await content('#result'),/线阻/)
     if(cpu)await shot('logic-d')
     await p.click('#reset')
     await pick('failure','收腕超速');await p.click('#inject');assert.match(await content('#result'),/收腕速度超界/)
     await p.click('#reset')
     await pick('failure','传动空程超限');await p.click('#inject');assert.match(await content('#result'),/空程过大/)
     await p.click('#reset')
     await pick('guards',9);assert.match(await content('#metrics'),/38/)
     await pick('guards',4);assert.match(await content('#metrics'),/76/)
     await pick('guards',6);assert.match(await content('#metrics'),/4992/)
     await pick('guards',8);assert.match(await content('#metrics'),/12\.421/)
     await p.click('#variants button[data-v=guard]')
   }
   if(['cost','orders','strength','wear','fit','fall','energy'].includes(name)){
     await p.locator('#brPanel').waitFor()
     assert.equal(await p.locator('#tabs [aria-current=true]').getAttribute('data-tab'),name)
     await p.click('#variants button[data-v='+name+']')
   }
   console.log(name,await content('#result'))
   assert.ok(await p.locator('#tb tr').count()>0)
   if(cpu&&['fall','power','track','cost'].includes(name))await shot(name)
   if(name==='strength'){
    for(let i=0;i<5;i++){
     await pick('fieldId',i)
     await settle()
     assert.match(await content('#localPoint'),/峰值/)
     if(cpu)await shot(['wheel','tray','stress','field','hold'][i])
     await pick('zone24',1)
     await pick('mesh24',1)
     await p.locator('#fieldMap').hover()
     await pick('zone24',0)
     await pick('mesh24',0)
    }
   }
   if(name==='fall'){
     assert.match(await content('#metrics'),/9.111/)
     assert.match(await content('#result'),/边界对照/)
     await pick('fallType','导套磨损')
     assert.match(await content('#metrics'),/226/)
     assert.match(await content('#result'),/无法保证/)
    }
   if(name==='gauge'){
    assert.match(await content('#metrics'),/8\.897/)
    if(cpu)await shot('gauge')
    await pick('gPreset',1);assert.match(await content('#metrics'),/9\.111/)
    await pick('gk',1);assert.match(await content('#result'),/拒绝/)
    assert.equal(await p.inputValue('#gPreset'),'-1')
    await pick('gPreset',5);assert.match(await content('#metrics'),/226 \/ 8192/)
    assert.match(await content('#result'),/入槽/)
    if(cpu)await shot('gauge-reject')
    await pick('gPreset',0);await p.fill('#g_future','4')
    assert.match(await content('#result'),/拒绝.*总侧隙/)
    await pick('gPreset',0);await pick('skewWear',100)
    assert.match(await content('#result'),/单面磨损/)
    await pick('gPreset',12)
    assert.match(await content('#metrics'),/9\.072/)
    if(cpu)await shot('gauge-corner')
    await pick('gView',1);assert.equal(await p.locator('#tb tr').count(),13)
    await pick('gView',0);assert.equal(await p.locator('#tb tr').count(),6)
    await pick('gPreset',0)
   }
   if(name==='wear'){
    await pick('care',5);assert.match(await content('#metrics'),/264/)
    await pick('wearItem','C02');assert.match(await content('#metrics'),/24,?389/)
    await pick('factor',10);assert.match(await content('#metrics'),/2,?438/)
    if(cpu)await shot('fit-service')
    await pick('factor',1);await pick('care',6)
    assert.match(await content('#metrics'),/339/)
    if(cpu)await shot('cost-service')
    await pick('sideForce','5');assert.match(await content('#result'),/禁止外推/)
    await pick('swapTable',1);assert.equal(await p.locator('#tb tr').count(),2)
    await pick('care',0);await pick('factor',1);await pick('wearItem','W11')
   }
   if(name==='power'){
    await pick('measure',3)
    assert.ok(p.url().endsWith('#tune'))
    assert.match(await content('#metrics'),/14\.606/)
    for(const [j,n] of [5,10,91,6].entries()){await pick('studyDetail',j);assert.equal(await p.locator('#tb tr').count(),n)}
    await pick('studyDetail',0);if(cpu)await shot('trip-tuning')
    await pick('measure',4)
    assert.match(await content('#result'),/原管低门压/)
    await pick('devicePack','12.6');await pick('deviceAmp','4')
    assert.equal(await p.locator('#tb tr').count(),3)
    await pick('measure',5)
    assert.match(await content('#metrics'),/1269/)
    if(cpu)await shot('filters')
    await pick('filterView',1)
    for(let j=0;j<5;j++){
     await pick('filterItem',j)
     assert.equal(await p.locator('#plot polyline').count(),3)
     assert.doesNotMatch(await p.locator('#plot').innerHTML(),/NaN|undefined|Infinity/)
    }
    await pick('measure',6)
    assert.equal(await p.locator('#tb tr').count(),16)
    assert.match(await content('#metrics'),/192/)
    if(cpu)await shot('rear6')
    await pick('backId','T5');assert.match(await content('#metrics'),/166/)
    if(cpu)await shot('rear5')
    await pick('measure',7);assert.match(await content('#result'),/停用检查/)
    await pick('failI','4');await pick('failCap','C24');await pick('failType','2S')
    assert.equal(await p.inputValue('#failI'),'11')
    assert.match(await content('#metrics'),/17\.010/)
    assert.match(await content('#metrics'),/C21 C22/)
    if(cpu)await shot('fails6')
    await pick('failType','2O');assert.match(await content('#metrics'),/C21 C23/)
    await pick('failType','O');assert.equal(await p.locator('#tb tr').count(),16)
    await pick('measure',8)
    assert.equal(await p.locator('#tb tr').count(),12)
    assert.equal(await p.locator('#tb a[href^="https://item.szlcsc.com/"]').count(),12)
    await pick('powerParts','T5 与候选');assert.equal(await p.locator('#tb tr').count(),14)
    await pick('powerParts','对照资料');assert.equal(await p.locator('#tb tr').count(),6)
    await pick('measure',9)
    assert.match(await content('#metrics'),/14\.641/)
    if(cpu)await shot('study6')
    for(const [j,n]of [8,48,64,32,40,42].entries()){
     await pick('powerGroup',j)
     assert.equal(await p.locator('#tb tr').count(),n)
    }
    await pick('measure',6);await pick('backId','T7')
    assert.equal(await p.locator('#tb tr').count(),36)
    await pick('measure',8);await pick('powerParts','T7')
    assert.equal(await p.locator('#tb a[href^="https://item.szlcsc.com/"]').count(),12)
    assert.match(await content('#metrics'),/46/)
    await pick('measure',10)
    assert.match(await content('#metrics'),/568 \/ 1024/)
    if(cpu)await shot('diagnostics')
    for(const v of ['1.05','1.25','1.45'])for(const rate of [1000,100,10,2]){
     await pick('diagV',v);await pick('diagRate',rate)
     assert.equal(await p.locator('#tb tr').count(),64)
    }
    await pick('diagType','双故障');assert.equal(await p.locator('#tb tr').count(),8)
    await pick('measure',11)
    assert.match(await content('#metrics'),/16 \/ 16/)
    await pick('traceCap','T6_C9S_11')
    assert.match(await content('#result'),/差异/)
    await pick('phaseId',1);assert.match(await content('#result'),/无法区分/)
    await pick('traceDt',100);await pick('phaseId',0)
    if(cpu)await shot('signals')
    await pick('measure',12)
    for(const j of [0,1,2,3]){
     await pick('pairMode',j)
     assert.equal(await p.locator('#tb tr').count(),[8,4,4,8][j])
     if(!j&&cpu)await shot('triple')
    }
    await pick('measure',13)
    assert.equal(await p.locator('#tb tr').count(),3)
    await pick('firstC','C10')
    assert.equal(await p.inputValue('#secondC'),'无')
    assert.ok(await p.isDisabled('#fault2'))
    await pick('secondC','C44');await pick('fault2','O')
    await pick('load7',2);assert.match(await content('#note'),/9\.6 V/)
    if(cpu)await shot('bank')
    await pick('measure',14)
    for(const [j,n]of [36,3,28,2].entries()){
     await pick('rearMode',j);assert.equal(await p.locator('#tb tr').count(),n)
     if(cpu&&!j)await shot('rear7')
    }
    await pick('measure',15)
    for(const o of await p.locator('#subset7 option').allTextContents()){
     await pick('subset7',o)
     assert.ok(await p.locator('#tb tr').count()>0)
     assert.doesNotMatch(await p.locator('#plot').innerHTML(),/NaN|undefined|Infinity/)
    }
    await pick('measure',16)
    assert.ok(p.url().endsWith('#returns'));assert.match(await content('#result'),/仍显示/)
    assert.equal(await p.locator('#tb tr').count(),8)
    if(cpu)await shot('return-fault')
    await pick('rxGround','分侧隔离');assert.match(await content('#metrics'),/17\.058/)
    await pick('rxFault','B回线增阻');assert.match(await content('#result'),/仍显示/)
    for(const [m,n] of [[1,3],[2,8],[3,18],[4,18],[5,16],[6,6],[7,16]]){
     await pick('rxData',m);assert.equal(await p.locator('#tb tr').count(),n)
    }
    await pick('measure',0)
   }
   if(name==='fit'){
    await pick('chain','C1');await pick('meter',1)
    assert.match(await content('#metrics'),/15 \/ 38/);assert.match(await content('#result'),/收紧/)
    if(cpu)await shot('bands')
    await pick('meter',2);assert.match(await content('#metrics'),/20 \/ 38/)
    await pick('meter',3);await pick('chain','C2')
    assert.match(await content('#metrics'),/8 \/ 38/)
    assert.match(await content('#result'),/超界/)
    if(cpu)await shot('fit-plan')
    await pick('meter',4);assert.equal(await p.locator('#tb tr').count(),7)
    assert.equal(await p.isDisabled('#chain'),true)
    if(cpu)await shot('fit-links')
    await pick('process','散装');assert.ok(await p.isDisabled('#meter'))
    await pick('process','选配');await pick('meter',0)
   }
    if(name==='magnet'){
     assert.match(await content('#metrics'),/3.581/)
     if(cpu)await shot('magnet')
     await pick('metal','材料偏差')
     assert.match(await content('#result'),/拒用/)
     await pick('magData','6')
     await settle()
     assert.match(await content('#metrics'),/9.944/)
     if(cpu)await shot('winding')
     await pick('magData','0')
    }
    if(name==='guard'){
    await p.click('#inject');assert.match(await content('#result'),/锁停/)
    await pick('failure','正常转肩');await p.click('#inject')
    assert.match(await content('#result'),/锁停/)
    await p.click('#reset');await p.click('#inject');assert.match(await content('#metrics'),/1.00/)
    await p.click('#inject');assert.match(await content('#metrics'),/1.00/);assert.doesNotMatch(await content('#result'),/锁停/)
   }
   if(name==='guard'){
    await pick('failure','偏置到限');await p.click('#inject')
    assert.match(await content('#result'),/锁停/)
    await p.click('#reset')
    await pick('guards',4);assert.match(await content('#metrics'),/64/)
    await pick('guards',0);assert.match(await content('#metrics'),/70/)
   }
   if(name==='recovery'){
    await p.click('#authorize');assert.match(await content('#metrics'),/允许/)
    await p.click('#interrupt');assert.match(await content('#metrics'),/撤销/)
    await p.click('#wait14');assert.match(await content('#metrics'),/12.600/)
    await p.click('#acknowledge');assert.match(await content('#result'),/拒绝/)
    if(cpu)await shot('recovery')
    await p.click('#disconnect')
    await p.click('#acknowledge');assert.match(await content('#result'),/拒绝/)
    await p.click('#wait14');await p.click('#acknowledge');assert.match(await content('#result'),/待新授权/)
    await p.click('#authorize');assert.match(await content('#metrics'),/允许/)
    await p.click('#repeat');assert.match(await content('#result'),/初始隔离/)
   }
   if(name==='board'){
    for(const file of ['power','dist','control']){
     await pick('boardId',file)
     await pick('pinView',4);assert.match(await content('#result'),/8.0.9/)
     await pick('pinView',5);assert.equal(await p.locator('#tb tr').count(),{power:160,dist:22,control:260}[file])
     await pick('pinView',6);assert.equal(await p.locator('#tb tr').count(),{power:8,dist:6,control:2}[file])
     await pick('pinView',0)
     for(const i of ['0','1']){
      await pick('layout',i);await p.locator('#plot img').evaluate(i=>i.decode())
      if(cpu&&i==='0'&&file==='power')await shot('pcb')
     }
    }
   }
   if(name==='cost'){
    await pick('money',10);assert.ok(p.url().endsWith('#imports'))
    assert.equal(await p.locator('#tb tr').count(),20)
    assert.equal(await p.locator('#tb a').count(),24)
    if(cpu)await shot('imports')
    await pick('route','境内型号页');assert.equal(await p.locator('#tb tr').count(),16)
    await pick('route','系列待询');assert.equal(await p.locator('#tb tr').count(),2)
    await pick('route','全部')
    await p.fill('#search','DRV110PWR')
    assert.equal(await p.locator('#tb tr').count(),1);assert.match(await content('#tb'),/595-DRV110PWR/)
    await pick('money',11);assert.ok(p.url().endsWith('#vendors'))
    assert.match(await content('#metrics'),/157\.32/);assert.equal(await p.locator('#tb tr').count(),2)
    await pick('money',12);assert.ok(p.url().endsWith('#target'))
    await pick('laserCost',299);await pick('changeCost',80)
    assert.match(await content('#metrics'),/4997\.72/);assert.match(await content('#result'),/-170/);assert.match(await content('#metrics'),/244\.92/)
    assert.equal(await p.locator('#tb tr').count(),4)
    if(cpu)await shot('targets')
    await pick('targetShow',1)
    assert.equal(await p.locator('#tb tr').count(),5)
    await pick('money',13)
    assert.equal(await p.locator('#tb a').count(),35)
    await pick('trade','进口可选');await pick('match','48')
    assert.match(await content('#tb'),/0026100/)
    assert.equal(await p.locator('#tb a').count(),4)
    await pick('trade','全部');await pick('match','全部')
    await pick('money',14);assert.match(await content('#metrics'),/113\.52/)
    await pick('kitWire','两种成缆');assert.match(await content('#result'),/31/)
    await pick('wireData',2);assert.equal(await p.locator('#tb tr').count(),4)
    if(cpu)await shot('loom-bill')
    await pick('money',15);assert.match(await content('#metrics'),/4\.424/)
    assert.match(await content('#result'),/低压/)
    await pick('iLaser','0.3');assert.match(await content('#result'),/仅本点/)
    await pick('iLaser','0.54');await pick('vLaser','4.9');assert.match(await content('#result'),/仅本点/)
    await pick('money',16);assert.match(await content('#metrics'),/14\.589/)
    await pick('groupWire',10);assert.match(await content('#metrics'),/14\.929/)
    await pick('wirePower',1);assert.equal(await p.locator('#tb tr').count(),13)
    if(cpu)await shot('loom-pulses')
    await pick('money',17);assert.match(await content('#result'),/仅力窗/)
    await pick('forceTest','定位差');assert.match(await content('#result'),/拒绝/)
    await pick('forceTable',2);assert.equal(await p.locator('#tb tr').count(),9)
    await pick('money',18);assert.match(await content('#metrics'),/9\.9441/)
    await pick('wTemp',87);assert.match(await content('#result'),/电阻/)
    await pick('money',19);assert.match(await content('#metrics'),/35/)
    await pick('money',20);await pick('priceBearing','B69I')
    assert.match(await content('#metrics'),/8421\.48/)
    await pick('money',8);assert.match(await content('#metrics'),/244\.92/)
    if(cpu)await shot('cash')
    await pick('money',7);assert.equal(await p.locator('#tb tr').count(),50)
    await pick('money',1);await pick('origin','进口品牌');await p.fill('#search','TC4420')
    assert.ok((await content('#tb')).includes('TC4420'))
    const download=p.waitForEvent('download')
    await p.click('#download')
    const f=await download
    assert.ok(f.suggestedFilename().endsWith('.csv'))
    await p.fill('#search','')
   }
   if(cpu){
    for(const element of await p.locator('#controls select').all()){
     if(await element.isDisabled()||!await element.isVisible())continue
     const options=await element.locator('option').allTextContents()
     const first=await element.inputValue()
     for(const i of [options.length-1,Math.floor(options.length/2),0]){
      await element.selectOption({index:i})
      assert.doesNotMatch(await content('#detail'),/NaN|undefined|Infinity/)
      assert.doesNotMatch(await p.locator('#plot').innerHTML(),/NaN|undefined|Infinity/)
     }
     await element.selectOption(first)
    }
   }
   await width()
  }
  for(const viewport of [1231,1250,1280,1366,1540]){
   await p.setViewportSize({width:viewport,height:903});await width()
   assert.ok(await p.evaluate(()=>{const n=document.getElementById('tabs');return n.scrollWidth<=n.clientWidth+2}),'tabs do not fit '+viewport)
  }
  await p.setViewportSize({width:390,height:844})
  for(const k of ['assembly','fall','gauge','fit','recovery','price','orders','review']){
   await tab(k==='price'?'cost':k)
   await width()
   if(k==='assembly'){await settle();if(cpu)await shot('mobile',true)}
  }
  for(const [key,field,choice] of [['ribs','brMode','6'],['impact','brPanel','1'],['buyD','brPanel','6'],['vendorD','brPanel','8'],['restoreD','brPanel','9'],['playD','brPanel','10'],['clampD','brPanel','11'],['routeR6','brPanel','12'],['energyD','brPanel','13'],['usageD','brPanel','14'],['returns','measure','16'],['loom','part','12'],['sourcing','money','13'],['wirecost','money','14'],['pulses','money','16'],['voltage','money','15'],['target','money','12'],['back','measure','6'],['capfault','measure','7'],['stable','measure','9'],['observer','measure','10'],['signals','measure','11'],['triple','measure','12'],['bank','measure','13'],['rear7','measure','14'],['study7','measure','15'],['imports','money','10']]){
   await p.evaluate(k=>{location.hash=k},key)
   await p.waitForFunction(([field,value])=>document.getElementById(field)?.value===value,[field,choice])
   await width()
   assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#tabs button')].every(q=>q.scrollWidth<=q.clientWidth+1)),'mobile tab overlap')
    if(key==='signals'){
     await p.waitForFunction(()=>document.querySelector('#plot svg')!=null)
     assert.ok(await p.evaluate(()=>{const n=document.querySelector('#plot');return n.scrollWidth<=n.clientWidth+1}))
     if(cpu)await shot('signals-phone',true)
     await p.click('#detailView')
     assert.ok(await p.evaluate(()=>{const n=document.querySelector('#plot');return n.scrollWidth>n.clientWidth+20}))
     await p.click('#detailView')
    }
    if(cpu&&key==='back')await shot('rear-phone',true)
  }
  await p.setViewportSize({width:1440,height:973})
  for(const d24 of ['','D','R6'])for(const [page,kind] of [['home24.html','导航'],['dispatch24.html','配送']]){
   await p.goto(new URL(page+'?'+(cpu?'cpu=1&':'')+(d24?'variant='+d24:''),endpoint).href)
   await p.waitForFunction(q=>document.getElementById('mechanical')?.textContent.includes(q),d24==='R6'?'24D-R6 · 12.293':d24?'24D · 12.293':'D24 · 12.327')
   assert.ok((await p.locator('#mechanical').getAttribute('href')).includes('lab24.html'))
   const resources=await p.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name))
   assert.ok(resources.some(s=>s.includes('/model24.mjs')))
   if(kind==='配送'){
    assert.ok(resources.some(s=>s.includes('/courier24.mjs')))
    await p.waitForFunction(()=>document.getElementById('state')?.textContent.includes('等待授权'))
    await shot(d24==='R6'?'dispatch-r6':d24?'dispatch-d':'dispatch')
    await p.click('#go')
    await p.waitForFunction(()=>!document.getElementById('state').textContent.includes('等待授权'))
    await p.click('#stop')
   }
   await p.click('#mechanical');await p.locator('#arm').waitFor()
  }
  assert.deepEqual(errors,[])
  console.log(cpu?'CPU successful':'WebGL successful')
 }finally{await browser.close()}
}
