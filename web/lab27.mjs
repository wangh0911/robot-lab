import data from './table27.mjs'
import {viewer} from './view27.mjs'
import {mass} from './profile27.mjs'
import m from './mass27.mjs'
import stls from './download27.mjs'
const names=['整机概览','家庭打印','固定与防脱','铝板强度','热变形','疲劳','跌落','越障','配送','国内成本','干涉']
const tabs=['main','print','lock','fea','thermal','fatigue','drop','drive','delivery','cost','fit']
const $=id=>document.getElementById(id),view=viewer($('model'))
const fmt=(x,d=2)=>Number(x).toFixed(d),v=id=>$(id).value
let sheet=[]
const sets=k=>data[k].slice(1)
function table(title,head,rows){
 sheet=[head,...rows];$('subtitle').textContent=title+' · '+rows.length+' 项'
 const el=$('records');el.replaceChildren()
 for(const [n,row] of sheet.entries()){
  const tr=el.insertRow()
  for(const x of row){
   const t=document.createElement(n?'td':'th')
   tr.append(t)
   if(/^https:\/\//.test(x)){
    const a=document.createElement('a');a.href=x;a.textContent='查看 ↗';a.target='_blank';a.rel='noreferrer';t.append(a)
   }else{t.textContent=x??'—';if(String(x).length>18)t.className='wide'}
  }
 }
 el.parentElement.scrollTop=el.parentElement.scrollLeft=0
}
function controls(list){
 $('opts').replaceChildren()
 for(const [id,title,options] of list){
  const l=document.createElement('label'),s=document.createElement('select')
  l.textContent=title;s.id=id
  for(const o of options)s.add(Array.isArray(o)?new Option(o[1],o[0]):new Option(o,o))
  l.append(s);$('opts').append(l);s.onchange=refresh
 }
}
function info(title,stats,note,warn){
 $('topic').textContent=title;$('stats').replaceChildren()
 for(const [label,value] of stats){const e=document.createElement('div'),s=document.createElement('strong')
  e.textContent=label;s.textContent=value;e.append(s);$('stats').append(e)}
 $('note').textContent=note;$('warn').textContent=warn
}
let page=0
function refresh(){
 const report=(name,k,rows=sets(k))=>table(name,data[k][0],rows)
 const btn=$('download');btn.hidden=page!==1
 const peak=(r,i)=>Math.max(...r.map(a=>+a[i])),min=(r,i)=>Math.min(...r.map(a=>+a[i]))
 const pick=k=>sets(k).filter(a=>a[0]===v('mode'))
 if(page===0){
  const b=sets('balance').at(-1)
  info('P6 · 650 mm 双履带平台',[['空载含电池',fmt(mass,4)+' kg'],['相比 P5 减轻',fmt(-b[3],1)+' g'],['距 12 kg 上限',fmt(12000-mass*1000,1)+' g'],['单手载物 150 g',fmt(mass+.15,4)+' kg']],
   '四块铝板按受力区域保留厚度。青色为可拆头盖与侧盖后片，橙色为隔板、前片和连接件。拖动模型旋转，调整分解程度查看安装位置。',
   '名义质量已进入目标区间，余量很小。温升、跌落和实际零件重量仍限制制造放行。')
  report('质量变化 · 只列变动模块，余项合并','balance')
 }else if(page===1){
  const r=sets('diy').find(r=>r[0]===v('part')),gap=+v('bed')-10-Math.max(+r[3],+r[4])
  info(r[0]+' · '+r[1],[['外形 / mm',r.slice(3,6).map(Number).join(' × ')],['净材料',r[6]+' g'],['平台余量',fmt(gap,1)+' mm'],['打印方向',r[7]]],
   '四片侧盖、头部检修盖和电气隔板可分别排版。试片沿用 SIM 26。长前后盖、整顶盖和承力件保留外协工艺。',
   gap<0?'含每边 5 mm 预留后，选定平台放不下。':'只核对几何和网格。待确认切片、材料批次、孔径、翘曲和耐热。')
  view(r[0]==='E27'?4:r[0]==='H05-L'?2:r[0].startsWith('C08')?3:6)
  btn.textContent='下载 '+r[0]+'.stl ↓'
  btn.onclick=()=>{const a=document.createElement('a');a.href='data:application/octet-stream;base64,'+stls[r[0]];a.download=r[0]+'.stl';a.click()}
  report('家庭 DIY 打印件 · 一件一板','diy')
 }else if(page===2){
  const r=sets('locks').filter(r=>r[1]===v('loss'))
  info('可拆外壳与防脱套件',[['立柱固定点','16 处'],['金属背桥','4 片'],['抗滑力 / 需求',r[0][5]+' / '+r[0][6]+' N'],['判断',r[0][8]]],
   '面板由缩颈螺钉、限位铝套和挡圈保持。两侧拼缝各用两片背桥，立柱使用铆螺母。模型将预紧损失、摩擦下降和偏心配对计算。',
   '预紧损失 85% 时界面可能滑移。螺纹防松、铆接拉脱、弹性垫和反复拆装寿命需另验。')
  report('固定点抗滑与啮合','locks',r)
 }else if(page===3){
  const k=v('stage'),r=sets(k).filter(a=>a[1]==='P6'&&a[2]==='2.8')
  info('3g 等效静载 · 四块铝板',[['细网格峰挠度',fmt(peak(r,7),3)+' mm'],['峰应力',fmt(peak(r,8),1)+' MPa'],['超限板数',r.filter(a=>a.at(-1)==='复核').length],['两档网格','4 / 2.8 mm']],
   '保留梁端、螺孔和电池导轨下的全厚材料。切换首轮和修订方案，比较 0.5 mm、95 MPa 两条内部筛选线。',
   '采用变厚度薄板模型。结果对边界、孔边离散和载荷分配敏感，不能代替整机结构试验。')
  report('P5 对照与 P6 设计迭代',k)
 }else if(page===4){
  const r=pick('heat')
  info('8 小时热变形筛选',[['最高板温',peak(r,4)+' ℃'],['最小热余隙',fmt(min(r,6),3)+' mm'],['最大热弓高',fmt(peak(r,7),3)+' mm'],['待复核',r.filter(x=>x.at(-1)==='需复核').length+' / '+r.length]],
   '按舱温和面板两级热响应，估算塑料相对铝材的热伸长。电气隔板孔从 3.0 增至 3.4 mm。切换高阻堵风可查看风险。',
   '堵风会使面板超出热筛选条件，需停机排查。仿真未实现实机温控。')
  report('热膨胀与余隙','heat',r)
 }else if(page===5){
  const r=pick('fatigue'),full=r.filter(a=>a[2]==='齐全')
  info('十万单等效载荷谱',[['完整安装最大损伤',fmt(peak(full,7),3)],['控制部位',full.find(a=>+a[7]===peak(full,7))[1]],['等效检修','500 次'],['完整安装',full.some(a=>a.at(-1)==='需复核')?'需复核':'筛选内']],
   '孔边承压按振动、冲击和拆装累积。损伤比达到 1 时模型预警。缺件工况只作故障对照。',
   '寿命曲线为假设，未包含打印层间、蠕变、老化和裂纹扩展。不能据此承诺十万单寿命。')
  report('Miner 累积损伤','fatigue',r)
 }else if(page===6){
  const key=v('variant'),r=sets(key).filter(x=>x[0]===v('height')&&x[1]===v('surface'))
  info('整机垂直落地 · 局部承压',[['总反力',peak(r,4)+' N'],['估算压缩',peak(r,6)+' mm'],['孔边峰值',fmt(peak(r,7),2)+' MPa'],['待复核',r.filter(a=>a[9]!=='仅局部筛选内').length+' / '+r.length]],
   '选择 100 mm、硬地，对比孔边加厚前后。顶盖薄边与轴座仍有超限，300 mm 工况会压到底。',
   '缓冲行程耗尽后线性模型失效。结果不涵盖整机翻倒、电子件损伤和电池冲击。')
  report('双履带与边缘先落地',key,r)
 }else if(page===7){
  const r=sets('margin').filter(a=>a[2]===v('step')),t=sets('track').filter(a=>a[0]==='FIT0185')
  info('履带越障复测',[['主案全工况',t.filter(a=>+a[7]).length+' / '+t.length],['质量扰动',r.filter(a=>+a[6]).length+' / '+r.length],['门槛',v('step')+' mm'],['试验速度','0.15 m/s']],
   '主案 FIT0185。附加质量按离地 320 mm 布置，比较载荷、电量和输出力矩。另有 384 组常规回归。',
   '35 mm 门槛结果对质量和接触求解敏感。目标仍为 30 mm，尚无实物验证。')
  report('附加质量与门槛敏感性','margin',r)
 }else if(page===8){
  const r=sets('delivery'),ok=r.filter(a=>+a[3])
  info('全屋配送 · 语音或文本授权',[['配送完成',ok.length+' / 12'],['最大偏差',fmt(peak(ok,5))+' mm'],['记录接触',r.reduce((s,a)=>s+Number(a[4]),0)],['深度全失拦停',r.filter(a=>a[8].includes('未取得')).length+' / 2']],
   '沿用双孔视觉与近距三帧复核。进入视觉配送后，可输入“授权把杯子送到书房”。新机型单独校验设计质量。',
   '固定地图和种子的仿真回归。碰撞使用原包络，不包含外壳破坏或松动。')
  report('日常、强噪声与深度故障','delivery')
 }else if(page===9){
  const b=sets('budget'),r=b[2]
  info('国内单台加工估算',[['工作情景','¥ '+r[2]],['新增按耗','¥ '+b[1][2]],['低位','¥ '+r[1]],['高位','¥ '+r[3]]],
   '保留旧清单合并项，叠加减材加工、装夹、背桥、防脱件及六个打印件。打印成本计入试片和 15% 耗损，侧盖只追加一次。',
   '未向厂商提交模型。金额为情景预算，未抵扣原加工可替代部分，未含设备、人工、认证和返工。')
  report('加工与辅料增量','cost')
 }else{
  info('静态干涉复查',[['新图号与组合',sets('parts').length],['全机实体',543+sets('parts').reduce((s,r)=>s+Number(r[7]),0)],['筛选组合',sets('fit').length],['体积交叠',sets('fit').filter(a=>+a[2]>.001).length]],
   '以原整机装配替换 21 个实体，加入四片侧盖、背桥、限位与紧固件。电气隔板降低至 23.4 mm 以避让上方线束。',
   '仅检查本轮变动件及其入选邻件。套件内部、动态摆动、极限公差和工具路径待验证。')
  report('名义装配 · 入选邻件','fit')
 }
}
function init(){
 page=Math.max(0,tabs.indexOf(location.hash.slice(1)))
 ;[...$('tabs').children].forEach((b,i)=>b.classList.toggle('on',page===i))
 $('tag').textContent='SIM 27　 /　 '+String(page+1).padStart(2,'0');$('title').textContent=names[page]+'　·　3D'
 const scene=[['mode','环境',['夏季','室内','高阻堵风']]]
 controls([[],[['part','打印件',sets('diy').map(r=>r[0])],['bed','平台 / mm',[220,180,200,256]]],[['loss','预紧损失 / %',[20,55,85]]],[['stage','铝板版本',[['fea','修订版'],['first','首次减材']]]],scene,scene,[['height','高度 / mm',[100,30,300]],['surface','接触',['硬地','缓冲层']],['variant','局部孔边',[['drop','加厚后'],['pre_drop','加厚前']]]],[['step','门槛 / mm',[30,35]]],[],[],[]][page])
 view([1,2,6,5,4,2,3,0,0,1,4][page]);refresh()
}
names.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s;b.onclick=()=>location.hash=tabs[i];$('tabs').append(b)})
$('save').onclick=()=>{
 const csv=sheet.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a')
 a.href=url;a.download='SIM27-'+tabs[page]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
if(new URLSearchParams(location.search).has('cpu'))for(const el of document.querySelectorAll('a[href$=".html"],a[href*="home24.html"]')){
 const u=new URL(el.href);u.searchParams.set('cpu','1');el.href=u
}
window.onhashchange=init;init()