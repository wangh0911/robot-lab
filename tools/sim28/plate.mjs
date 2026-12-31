// Capture the actual software renderer, with motion paused, as a review sheet.
import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
try{
 const p=await browser.newPage({viewport:{width:1180,height:980},reducedMotion:'reduce'})
 await p.goto((process.env.LAB_URL||'http://127.0.0.1:8784/')+'lab28.html?cpu=1')
 await p.waitForSelector('#tiles button')
 await p.addStyleTag({content:'#stage{height:810px;flex:none} #hero{grid-template-columns:900px 400px} .hint,.read,#pause{display:none}'})
 async function snap(v,i,h=810){
  await p.evaluate(h=>{document.getElementById('stage').style.height=h+'px'},h)
  await p.locator('#views button').nth(v).click()
  await p.locator('#tiles button').nth(i).click()
  await p.waitForFunction(()=>document.getElementById('pan').textContent.includes('°'))
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const b=await p.locator('#stage').screenshot()
  return '<img src="data:image/png;base64,'+b.toString('base64')+'">'
 }
 const main=await snap(0,0),exploded=await snap(3,0,549),rear=await snap(2,6,549)
 const eyes=[]
 for(const [i,k] of [[1,'聆听'],[4,'完成'],[5,'礼让'],[7,'警报']])eyes.push('<div>'+await snap(1,i,473)+'<b>'+k+'</b></div>')
 const kg=await p.innerText('#kg')
 const page=await browser.newPage({viewport:{width:1616,height:1248}})
 await page.setContent('<style>body{background:#f7f5ee;color:#123f40;margin:46px 56px;font:20px/1.5 Microsoft YaHei}header,.grid,.strip,footer{display:flex;gap:20px}header,footer{justify-content:space-between;align-items:center}strong{font-size:46px;letter-spacing:4px}em{font-style:normal;font-size:20px;letter-spacing:3px;color:#1a776a}header{margin-bottom:24px}main{width:861px;height:776px}aside{width:623px;display:grid;gap:18px}section,main,.strip div{overflow:hidden;position:relative;border-radius:23px;background:#e0eee6}img{width:100%;display:block}aside section{height:379px}aside img{margin-top:0}b{position:absolute;top:15px;left:16px;color:white;background:#164844;padding:6px 16px;border-radius:18px;font-size:17px;letter-spacing:1px}.strip{margin:18px 0}.strip div{width:361px}.strip b{font-size:14px;left:9px;top:9px;padding:2px 12px}footer{color:#41635d;font-size:17px}span{text-align:right}</style><header><strong>小砾 · 砾光　<em>XL 650　 /　P7</em></strong><span><em>SIM 28　工业设计评审</em><br>空载估重 '+kg+' kg　 /　650 mm</span></header><div class="grid"><main>'+main+'<b>01　整机外观</b></main><aside><section>'+exploded+'<b>02　外壳分解</b></section><section>'+rear+'<b>03　后盖与风道</b></section></aside></div><div class="strip">'+eyes.join('')+'</div><footer>米砂白　 /　松石绿　 /　缓冲橙　　　双眼光窗　·　九段状态灯<span>软件样机渲染　 /　结构分解仅作示意，未放行制造</span></footer>')
 await page.screenshot({path:'docs/SIM28/XL650-P7.png',fullPage:true})
 await page.setViewportSize({width:1616,height:1248});await page.addStyleTag({content:'body{width:1504px;zoom:.55}'})
 await page.screenshot({path:'tmp/28plate.png',clip:{x:0,y:0,width:895,height:700}})
}finally{await browser.close()}
