import {chromium} from 'playwright-core'
const b=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
const p=await b.newPage({viewport:{width:1380,height:1040},deviceScaleFactor:1.25})
p.setDefaultTimeout(24000)
const go=async url=>{await p.goto('http://127.0.0.1:8765/'+url);await p.waitForTimeout(1250)}
const shot=async (name,selector)=>{const el=p.locator(selector).first();await el.waitFor({state:'visible'});await p.waitForTimeout(250);await el.screenshot({path:'tmp/film/'+name+'.png'});console.log(name,await el.boundingBox())}
try{
 await go('dispatch14.html?cpu=1')
 await shot('order','.dispatch')
 await p.fill('#text','小砾，把杯子送到书房');await p.press('#text','Enter')
 await shot('preview','.dispatch')
 await p.selectOption('#layout','换位');await p.click('#restart');await p.selectOption('#tool','杯')
 await shot('edit','.lower')
 await shot('tools','.lower section:nth-child(2)')
 await go('home13.html?cpu=1')
 await p.selectOption('#spawn','卧室')
 await shot('archive','section:has(#spawn)')
 await p.fill('#text','小砾，去厨房');await p.press('#text','Enter')
 await shot('route','section:has(#order)')
 await p.click('#move');await p.waitForTimeout(880)
 await shot('move','.two')
 await go('?render=cpu')
 await shot('navtab','#tabs');await shot('manual','#tabs + div')
 await p.locator('#tabs button').nth(1).click();await shot('arms','#arms')
 await p.locator('#views button').filter({hasText:'头部视野'}).click()
 await p.fill('#input','你看到什么颜色');await p.press('#input','Enter')
 await p.screenshot({path:'tmp/film/head.png',fullPage:true})
 await p.click('#settings');await shot('cloud','#cloud')
}finally{await b.close()}
