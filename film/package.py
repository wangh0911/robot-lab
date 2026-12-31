from render import *
from html import escape
def poster():
 p=Image.new('RGB',(1080,1920),BG)
 d=ImageDraw.Draw(p)
 logo(d,57,76,1.2)
 text(d,(177,101),'小砾实验室',46)
 text(d,(1020,106),'软件仿真  /  SIM 01–14',34,MINT,anchor='rm')
 d.rectangle((60,193,1020,196),'#355262')
 text(d,(44,321),'小砾',184,MINT)
 text(d,(460,340),'会找东西的',98)
 text(d,(44,519),'双履带机器人',144)
 shot=fit(frame(D/'hero18.jpg'),1080,819,z=1.11,cx=.49)
 p.paste(Image.fromarray(cv.cvtColor(shot,cv.COLOR_BGR2RGB)),(0,666))
 d.rectangle((0,1480,1080,1490),MINT)
 text(d,(540,1608),'“把杯子送到书房。”',87,AMB,anchor='mm')
 text(d,(540,1733),'全屋建图   /   视觉抓取   /   自主配送',49,INK,anchor='mm')
 text(d,(540,1844),'11 章     ·     49 个演示片段     ·     09:07',35,MUT,0,'mm')
 p.save(O/'小砾_竖屏封面.jpg',quality=97,subsampling=0)
 p.resize((378,672),Image.Resampling.LANCZOS).save(D/'cover.jpg',quality=95)
def player():
 blocks=''
 for j,(a,b,g) in enumerate(zip(starts,starts[1:],groups),1):
  entries=''.join(f'<button data-t="{r["start"]/25}"><time>{clock(r["start"]/25)}</time>{escape(r["title"])}</button>'for r in rows if a<=r['start']<b)
  blocks+=f'<details {"open" if j==1 else ""}><summary><span>{j:02d}　{g}</span><time>{clock(a/25)}</time></summary>{entries}</details>'
 html="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小砾 · 机器人实验室</title>
<style>*{box-sizing:border-box}body{background:#09161e;color:#eff7f6;font:16px/1.6 "Microsoft YaHei",sans-serif;margin:0}main{display:flex;justify-content:center;gap:clamp(24px,4vw,70px);align-items:center;height:100dvh;padding:3vh 3vw}video{height:94vh;max-width:52vw;aspect-ratio:9/16;background:#071119;border-radius:16px}section{width:min(500px,43vw);display:flex;flex-direction:column;max-height:92vh}h1{font-size:clamp(22px,2.2vw,36px);margin:8px 0}b,a{color:#6ce8cb}p{margin:4px 0 18px;color:#a7bfca}nav{overflow:auto;padding-right:10px;scrollbar-color:#395465 #102433}summary,button{display:flex;align-items:center;gap:18px;cursor:pointer;background:transparent;color:inherit;border:0;text-align:left;font:inherit;width:100%;padding:10px 16px;border-radius:8px}summary{justify-content:space-between;background:#122938;font-weight:bold}time{font:15px Consolas,monospace;color:#94abb7}details{margin:7px 0}button:hover,summary:hover{background:#193b4e}button.on,button.on time,details[open] summary{color:#72ebce}button.on{background:#123330}footer{padding:14px 0 0;display:flex;gap:24px}a{text-underline-offset:5px}@media(max-width:750px){main{display:block;height:auto;padding:0}video{display:block;position:sticky;top:0;width:100%;max-width:none;height:62dvh;border-radius:0;z-index:1}section{max-height:none;width:100%;padding:22px}nav{overflow:visible}}</style>
<main><video controls playsinline preload="metadata" poster="小砾_竖屏封面.jpg" src="小砾_全功能介绍.mp4"></video><section><b>小砾实验室　 /　 09:07</b><h1>小砾，去把杯子送到书房</h1><p>从全屋搜索到夹爪松开，跟着小砾看一次配送。点开章节选择片段，片中数据均来自软件仿真。</p><nav>BLOCKS</nav><footer><a href="小砾_全功能介绍.mp4">打开原片</a><a href="小砾_章节与解说稿.txt">解说稿</a><a href="小砾_完整字幕.srt" download>字幕</a></footer></section></main>
<script>const v=document.querySelector('video'),btns=[...document.querySelectorAll('button')];let last;
function mark(t){let b=btns.filter(x=>+x.dataset.t<=t+.001).pop();if(!b||b===last)return;last?.classList.remove('on');last=b;b.classList.add('on');b.parentElement.open=true}
for(const b of btns)b.onclick=()=>{v.currentTime=+b.dataset.t;mark(v.currentTime);v.play()};v.ontimeupdate=()=>mark(v.currentTime);mark(0)</script></html>"""
 (O/'小砾_分章播放.html').write_text(html.replace('BLOCKS',blocks),'utf8')
poster();player()
