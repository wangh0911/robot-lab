import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1360,height:850}})
 p.on('pageerror',error=>console.log(error))
 await p.goto(pathToFileURL('output/XiaoliFilm/小砾_分章播放.html').href)
 await p.waitForFunction(()=>document.querySelector('video').duration>546,null,{timeout:12000})
 console.log(await p.evaluate(()=>[document.querySelectorAll('details').length,document.querySelectorAll('button').length,document.querySelector('video').duration]))
 for (let i of [1,17,35,49]){
  let btn=p.locator('button').nth(i-1)
  await btn.evaluate(el=>el.parentNode.open=true)
  await btn.click()
  await p.waitForFunction(t=>{let v=document.querySelector('video');return !v.seeking&&!v.paused&&v.currentTime>t+.1},Number(await btn.getAttribute('data-t')),{timeout:5000})
  console.log(i,await p.evaluate(()=>[document.querySelector('.on').textContent,document.querySelector('video').currentTime]))
  if(i==35)await p.screenshot({path:'tmp/player.jpg'})
 }
}finally{await b.close()}
