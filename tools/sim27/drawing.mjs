import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
try{
 const p=await browser.newPage({viewport:{width:1040,height:865}})
 p.on('pageerror',e=>console.log(e.message))
 await p.goto((process.env.LAB_URL||'http://127.0.0.1:8784/')+'drawing27.html')
 await p.waitForSelector('#plate[data-done=yes]',{timeout:45000})
 const [file]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
 await file.saveAs('docs/SIM27/XL650-P6.png')
 await p.locator('#plate').screenshot({path:'tmp/27sheet.png'})
}finally{await browser.close()}
