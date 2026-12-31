import {viewer} from './view29.mjs'
import {run,floors,modes,defaults} from './terrain29.mjs'
import q from './mass29.mjs'
import tables from './table29.mjs'
const $=id=>document.getElementById(id)
const names={kind:'通行场景',floor:'路面',height:'高度 / 深度',speed:'目标速度',soc:'起始电量',grams:'单臂载荷',ratio:'相对减速比',grade:'坡道角度'}
const options={kind:modes,floor:Object.fromEntries(Object.entries(floors).map(([k,v])=>[k,v.name])),height:[5,10,12,15,20,25,30,35,40],speed:[.12,.15,.2,.24],soc:[30,60,95],grams:[0,75,150],ratio:[1,1.35],grade:[-8,5,8,10,12]}
const suffix={height:' mm',speed:' m/s',soc:' %',grams:' g',ratio:' ×',grade:'°'}
const stage=viewer($('scene'))
$('mass').textContent=q.mass.toFixed(3)
$('engine').textContent=stage.backend+'　/　Rapier'
if(new URLSearchParams(location.search).has('cpu'))$('room').href+='?cpu=1'
let result,current=0,playing=false,last=0,elapsed=0
function buttons(id,labels,action){
 const children=labels.map((v,i)=>{
  const a=document.createElement('button');a.textContent=v;a.onclick=()=>{children.forEach(b=>b.classList.toggle('on',b===a));action(i)};$(id).append(a);return a
 })
 children[0].classList.add('on')
}
buttons('views',['跟随','轮组','俯视','全景'],stage.camera)
function exportRows(el,name,arr){
 const txt=arr.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')
 if(el.href.startsWith('blob:'))URL.revokeObjectURL(el.href)
 el.href=URL.createObjectURL(new Blob(['\ufeff',txt],{type:'text/csv;charset=utf-8'}))
 el.download='SIM29-'+name+'.csv'
}
const stats=[
 ['接地压强','kPa',s=>s.pressure,1],['支重轮载荷','N',s=>s.axle,1],['电机电流','A',s=>s.amp,2],
 ['估算滑移','%',s=>100*s.slip,1],['衬圈压缩','mm',s=>Math.max(...s.compression),2],['俯仰 / 横滚','°',null,1]
]
$('meters').innerHTML=stats.map(([name,unit])=>'<div>'+name+' · '+unit+'<b></b></div>').join('')
$('channel').innerHTML=stats.map(([name,unit],j)=>'<option value="'+j+'">'+name+' / '+unit+'</option>').join('')
$('channel').value=2
function chart(){
 const k=+$('channel').value,read=stats[k][2]
 const data=[0,1].map(j=>result.traces.map(r=>read?read(r.sides[j]):j?r.bank:r.pitch))
 const max=Math.max(.1,...data.flat()),min=Math.min(0,...data.flat()),n=data[0].length
 const y=v=>90-78*(v-min)/(max-min)
 $('chart').innerHTML=[min,(max+min)/2,max].map(v=>'<text font-size="12" fill="#60716a" x="0" y="'+(y(v)+4)+'">'+v.toFixed(2)+'</text><path d="M52 '+y(v)+' H1110" stroke="#d7e4da"/>').join('')+data.map((g,j)=>'<polyline fill="none" stroke-width="2.4" '+(j?'stroke-dasharray="5 3"':'')+' stroke="'+(j?'#d6773b':'#087c72')+'" points="'+g.map((v,i)=>[52+1058*i/Math.max(n-1,1),y(v)].join(',')).join(' ')+'"/>').join('')+'<path id="cursor" d="M0 2v98" stroke="#153e3e" stroke-width="1.6"/>'
 document.querySelector('b.left').textContent=k===5?'● 俯仰':'● 左履带'
 document.querySelector('b.right').textContent=k===5?'● 横滚':'● 右履带'
 cursor()
}
function cursor(){$('cursor').setAttribute('transform','translate('+(52+1058*current/Math.max(result.traces.length-1,1))+' 0)')}
$('channel').onchange=chart
function paint(i){
 current=i;const r=result.traces[i]
 $('time').value=i
 $('phase').textContent=r.phase
 $('clock').textContent=r.t.toFixed(2)+' / '+result.time.toFixed(2)+' s'
 $('frame').textContent='纵向位置 '+r.z.toFixed(3)+' m　·　速度 '+r.speed.toFixed(2)+' m/s'
 document.querySelectorAll('#meters b').forEach((b,j)=>{
  const [,unit,read,digits]=stats[j]
  const pair=read?r.sides.map(read):[r.pitch,r.bank]
  b.innerHTML=pair.map((v,k)=>'<span class="'+(k?'right':'left')+'">'+v.toFixed(digits)+'</span>').join(' / ')
 })
 stage.paint(r);cursor()
}
function setPlay(on){
 playing=on;last=performance.now()
 $('play').textContent=on?'Ⅱ 暂停':current===result?.traces.length-1?'↻ 重播':'▶ 播放'
}
function frame(t){
 if(playing&&!document.hidden&&t-last>(stage.backend.startsWith('CPU')?55:28)){
  elapsed+=Math.min(.3,(t-last)*.001)*Number($('rate').value);last=t
  let next=current
  while(next<result.traces.length-1&&result.traces[next+1].t<=elapsed+.00001)next++
  if(next!==current)paint(next)
  if(next===result.traces.length-1)setPlay(false)
 }
 requestAnimationFrame(frame)
}
$('play').onclick=()=>{
 if(current===result.traces.length-1){elapsed=0;paint(0)}
 setPlay(!playing)
}
$('time').oninput=()=>{paint(+$('time').value);elapsed=result.traces[current].t;setPlay(false)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlay(false)})
function simulate(autoplay){
 const p=Object.fromEntries(Object.keys(options).map(k=>[k,Array.isArray(options[k])?+$(k).value:$(k).value]))
 for(const k of ['assist','rearClear'])p[k]=$(k).checked
 const u=run(p)
 result=u
 stage.set(u);current=0;elapsed=0
 $('time').max=u.traces.length-1
 const sigma=u.rawAxle*28*3.5/(Math.PI*(7**4-4**4)/64)
 $('summary').className=u.status!=='pass'||sigma>180?'warn':''
 $('summary').innerHTML='<b>'+u.reason+'　·　'+u.time.toFixed(2)+' 秒</b>瞬态轴应力 '+sigma.toFixed(1)+' MPa　'+(sigma>180?'超 180 MPa，需复核':'在 180 MPa 筛选线内')+'<br>最大横偏 '+(1000*u.maxDrift).toFixed(1)+' mm　·　衬圈峰值 '+u.maxCompression.toFixed(2)+' mm'
 const labels=['左','右'].flatMap(s=>['接地kPa','轮载N','电流A','滑移%','压缩mm','瞬时传力N'].map(k=>s+k))
 exportRows($('export'),'trace-'+p.kind+'-'+p.floor,[['时间s','纵向m','横向m','速度mps','俯仰deg','横滚deg','阶段',...labels],...u.traces.map(r=>[r.t,r.z,r.x,r.speed,r.pitch,r.bank,r.phase,...r.sides.flatMap(v=>[v.pressure,v.axle,v.amp,v.slip*100,Math.max(...v.compression),v.transmitted])].map(v=>typeof v==='number'?+v.toFixed(6):v))])
 chart();paint(0);setPlay(autoplay)
}
function floorUnsafe(){return $('floor').value==='wet'||+$('height').value>30}
function describe(){
 const k=$('kind').value,f=floors[$('floor').value]
 $('height').disabled=!['step','bumpy','rail','dip'].includes(k)
 $('grade').disabled=k!=='slope'
 $('crawl').disabled=floorUnsafe()||k!=='step'||![20,25,30].includes(+$('height').value)||$('ratio').value!=='1.35'
 const note=floorUnsafe()&&k==='step'?'低附着或超过 30 mm 建议绕行，仅作边界试验。':{
  split:'左带经过局部低附着区并接触 10 mm 凸条。',snare:'1.4 秒注入卡滞，1.97 秒释放。后方畅通才允许退让一次。',jam:'模拟持续卡死，禁止反复冲击。',slope:'重力投影到路面坐标，仪表显示相对路面姿态。'
 }[k]||(['shoe','cable','clutter'].includes(k)?'已知危险物位置，提前制动。未测试视觉识别。':'力矩系数 85%，单侧限流 1.95 A。')
 $('about').textContent='摩擦 '+f.mu+'　/　滚阻 '+f.rolling+'。'+note
}
for(const [k,vals]of Object.entries(options)){
 const pairs=Array.isArray(vals)?vals.map(v=>[v,v+suffix[k]]):Object.entries(vals)
 const label=document.createElement('label')
 label.innerHTML=names[k]+'<select id="'+k+'">'+pairs.map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select>'
 $('fields').append(label)
}
function reset(){
 for(const k of Object.keys(options))$(k).value=defaults[k]
 $('assist').checked=$('rearClear').checked=true
 describe();simulate(false)
}
for(const k of [...Object.keys(options),'assist','rearClear'])$(k).onchange=()=>{
 if(k==='kind'){
  const id=$(k).value
  $('height').value=({rail:12,bumpy:12,dip:25})[id]||30
  $('floor').value=id==='step'?'rug':'hard'
 }
 describe();simulate(false)
}
$('run').onclick=()=>simulate(true)
$('crawl').onclick=()=>{
 if(floorUnsafe())return
 $('speed').value=['rug','short','long'].includes($('floor').value)?'0.15':'0.12'
 describe();simulate(true)
}
$('reset').onclick=reset
const list=[
 ['road','门槛矩阵','“通过”表示到达终点。轴应力需另看瞬态筛查。标准地毯对应 rug，低附着对应 wet。'],
 ['crawl','限速对照','地毯限 0.15 m/s，其他路面限 0.12 m/s。与门槛矩阵分开统计。'],
 ['baseline','P7 复现','原版物理台架、原摩擦与电流限制。108 条逐项对照历史记录。'],
 ['single','原传动','P8 质量和几何，保持 1.00 倍传动，隔离减速比的影响。'],
 ['special','专项场景','卡死和危险物前停车按保护结果评价，不计入通行成功。'],
 ['grip','附着扫描','给定附着系数下的敏感性分析，不代表某种材料的实测性能。'],
 ['impact','瞬态筛查','与各表的数据行对应。按 28 mm 悬伸、180 MPa 筛查。瞬时峰值可能高于 25 ms 导出轨迹中的采样峰值。'],
 ['shaft','轮轴对照','理想双支承。支承套、接合层与侧板局部强度仍需复核。'],
 ['tuning','衬圈选型','局部弹簧阻尼估算，不回写刚体姿态。刚度 N/mm，阻尼 N·s/mm。'],
 ['wear','100 km 磨损','基于假设比磨损率的等效里程估计。不能用作实物寿命承诺。'],
 ['history','磨损历程','每公里一步，剩余沟深 1 mm 为项目换件线。'],
 ['route','磨损工况','每公里另计 40 次转向擦滑。'],
 ['delivery','全屋配送','P8 质量和保护条件，平面全屋环境。与立体门槛试验分开。'],
 ['fit','装配检查','改形轮组与局部邻件的名义间隙。没有计入公差、胶层和新减速箱内部。'],
 ['balance','质量差分','传动每侧预留 35 g，固定与胶每侧预留 6 g。']
]
function table(i){
 const [k,n,note]=list[i],d=tables[k]
 const v={hard:'硬地',rug:'标准地毯',short:'短毛',long:'长毛',tile:'瓷砖',wet:'低附着',wood:'木地板',...modes}
 $('info').textContent=(d.length-1)+' 条　/　'+note
 $('records').innerHTML=d.map((r,j)=>'<tr>'+r.map(s=>j?'<td>'+(v[s]||s)+'</td>':'<th>'+s+'</th>').join('')+'</tr>').join('')
 document.querySelector('.scroll').scrollTo(0,0)
 exportRows($('csv'),k,d)
}
buttons('tabs',list.map(r=>r[1]),table)
table(0);reset();requestAnimationFrame(frame)
