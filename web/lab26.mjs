import data from './table26.mjs'
import {viewer} from './view26.mjs'
import {mass} from './profile26.mjs'
import m from './mass26.mjs'
import stls from './download26.mjs'
const names=['试装总览','打印文件','拼接公差','弯曲对比','装配间隙','履带测试','视觉配送','成本估算']
const tabs=['main','print','fit','flex','check','drive','vision','cost']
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
 const send=$('download');send.hidden=page!==1
 const report=(title,k,rows=sets(k))=>table(title,data[k][0],rows)
 if(page===0){
  info('P5 · 侧盖从两件改为四件',[['整机空载',fmt(mass,3)+' kg'],['单手载物 150 g',fmt(mass+.15,3)+' kg'],['侧盖含接缝',fmt(m.new)+' g'],['比原侧盖轻',fmt(m.old-m.new)+' g']],
   '青色 A 片绕开肩轴，橙色 B 片位于前方。拖动滑杆拆开接缝，切换内侧可看见两道横筋和槽口两道竖筋。分解视图只说明零件位置。',
   '保留金属骨架、轴座、制动与独立止跌。接缝尚未验证面外固定，暂不装机。')
  report('同一外形下的四种方案 · 选用末行','variants')
 }else if(page===1){
  const k=v('file'),r=sets('print').find(a=>a[0]===k),bed=+v('bed')
  const left=bed-Math.max(+r[1],+r[2])-10
  info(k+' · '+(k.startsWith('fit')?'双块试片':'检修盖'),[['外接矩形 / mm',r[1]+' × '+r[2]],['高度',r[3]+' mm'],['材料估重',fmt(r[6])+' g'],['含裙边后剩余',fmt(left,1)+' mm']],
    '外表面平放，筋朝上。每边另留 5 mm，每次排一个文件。试片含两个分开放置的插接块。正式四片均使用 0.4 mm 设计间隙。',
    left<0?'所选平台余量不足，请改用更大的平台。':'尺寸初筛通过。仍须核对设备实际可用区、耗材条件、翘曲和切片路径。')
  send.textContent='下载 '+k+'.stl ↓'
  send.onclick=()=>{const a=document.createElement('a');a.href='data:application/octet-stream;base64,'+stls[k];a.download=k+'.stl';a.click()}
  report('四片侧盖与三组试片','print')
 }else if(page===2){
  const rows=sets('tolerance').filter(r=>+r[0]===+v('seam'))
  const r=rows.find(a=>+a[1]===+v('edge')&&+a[2]===+v('edge')&&+a[3]===+v('shift'))
  info('两边增厚会吃掉多少间隙？',[['试片净隙',fmt(r[4])+' mm'],['余隙 ≥ 0.10 mm',r[5]],['当前间隙满足条件',rows.filter(a=>+a[4]>=.1).length+' / 100'],['正式件间隙','0.40 mm']],
    '按接缝法线从设计间隙扣除两边的增厚量和错位投影。上方两边取同一误差，表中独立组合。切换试片不会改变正式件或三维模型。',
    '组合数不代表成品率。余隙过大时仍须检查松动、振动和脱落。')
  report('接缝误差组合 · 单位 mm','tolerance',rows)
 }else if(page===3){
  const rows=sets('flex').filter(r=>+r[4]===+v('mesh')),j={1000:9,1500:6,2000:10}[v('E')]
  const peak=k=>Math.max(...rows.filter(r=>r[0]===k).map(r=>+r[j]))
  info('槽口补筋后的弯曲对比',[['原盖板','P4'],['原件峰值',fmt(peak('P4'),3)+' mm'],['四筋峰值',fmt(peak('P5-4'),3)+' mm'],['峰值下降',fmt(100*(1-peak('P5-4')/peak('P4')),1)+'%']],
    '整面施加 10 Pa 均布压力，外缘简支，避让槽与分缝自由。两道横筋方案的最大挠度超过原件，所以在 A 片槽边加两道竖筋。',
    '这是薄板弯曲筛选。未计算层间开裂、冲击、胶缝剥离或热变形。')
  report('变厚度薄板计算 · 筋数按一整侧计','flex',rows)
 }else if(page===4){
  const rows=sets('fit'),near=rows.filter(a=>!a[1].startsWith('C'))
  info('静态装配检查',[['计算组合',rows.length],['实体交叠',rows.filter(a=>+a[3]>0).length],['入选邻件最小距离',Math.min(...near.map(a=>+a[2]))+' mm'],['拼缝','0.4 mm']],
    '沿用原机架，以包围盒筛选邻件，再用 STEP 实体复核。数字编号对应原装配中的实体序号。左右两侧槽口方向已校验。',
    '最小值仅覆盖入选组合。紧固件、胶层、线束活动范围和动态变形仍未纳入。')
  report('名义装配距离','fit')
 }else if(page===5){
  const rows=sets('track').filter(a=>a[0]===v('motor')&&(v('step')==='all'||a[5]==='step'&&a[6]===v('step')))
  info(v('motor')+' · 履带复核',[['通过工况',rows.filter(a=>+a[7]).length+' / '+rows.length],['最大电流',fmt(Math.max(...rows.map(a=>+a[10])))+' A'],['对比载荷','0 / 150 g'],['速度范围','0.15–0.24 m/s']],
    '双电机候选共 384 组，使用新版侧盖的质量和一阶矩。切换门槛高度，比较不同电量、力矩和载荷。',
    '主案 FIT0185 在 35 mm 门槛仍有失败。保留 30 mm 仿真目标，真实摩擦与电流待测。')
  report('门槛、坡道、转向与制动','track',rows)
 }else if(page===6){
  const rows=sets('delivery').filter(a=>a[0]===v('mode')),blind=v('mode')==='深度全失'
  info('杯口三帧复核',[ [blind?'启动被阻止':'成功配送',rows.filter(a=>blind?a[12].includes('未取得'): +a[4]).length+' / '+rows.length],['记录接触',rows.reduce((s,a)=>s+Number(a[7]),0)],...['P4','P5'].map((k,i)=>[k+' 最大偏差',blind?'—':fmt(Math.max(...rows.map(a=>+a[i+5])))+' mm'])],
    '车体停稳后，杯子用三个时间点的视觉与深度观测复核。取中位值通过原抓取检查。盒子保留原流程。进入视觉配送可输入“授权把杯子送到书房”。',
    '同地图、固定种子的有限回归。强噪声和深度全失为离线注入，不能推断真实成功率。')
  report('全屋配送对照','delivery',rows)
 }else{
  const a=sets('cost').find(r=>r[0]===v('price'))
  info('按消耗量估算',[['含试片和损耗',fmt(a[1],1)+' g'],['耗材','¥ '+a[2]],['含辅料电费','¥ '+a[4]],['未扣旧件合计','¥ '+a[5]]],
    '按四片侧盖和三组试片估算，预留 15% 耗材损耗与 6 元辅料电费。原第 46 项把外壳和侧盖合并报价，无法单独抵扣。',
    '单价为情景假设。整卷采购、打印设备、人工、失败重打和固定件另计。尚不能确认整机净节省。')
  report('打印成本敏感性','cost')
 }
}
function init(){
 page=Math.max(0,tabs.indexOf(location.hash.slice(1)))
 ;[...$('tabs').children].forEach((b,i)=>b.classList.toggle('on',page===i))
 $('tag').textContent='SIM 26　 /　 0'+(page+1);$('title').textContent=names[page]+'　·　3D'
 controls([[],[['file','STL 文件',sets('print').map(a=>a[0])],['bed','方形平台 / mm',[220,180,200,256]]],
 [['seam','试片间隙 / mm',[.4,.2,.6]],['edge','每条边增厚 / mm',[.1,0,.05,.15,.2]],['shift','错位 / mm',[.05,0,.1,.2]]],
 [['mesh','网格上限 / mm',[3,6]],['E','假设弹性模量 / MPa',[1500,1000,2000]]],[],
 [['motor','电机',['FIT0185','FIT0403']],['step','门槛 / mm',[30,35,25,20,['all','全部工况']]]],
 [['mode','测试环境',['强噪声','日常','深度全失']]], [['price','材料单价 / 元每千克',[90,60,120,160]]]][page])
 view([1,3,2,3,4,5,0,1][page]);refresh()
}
names.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s;b.onclick=()=>location.hash=tabs[i];$('tabs').append(b)})
$('save').onclick=()=>{
 const csv=sheet.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a')
 a.href=url;a.download='SIM26-'+tabs[page]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
if(new URLSearchParams(location.search).has('cpu'))for(const el of document.querySelectorAll('a[href$=".html"],a[href*="home24.html"]')){
 const u=new URL(el.href);u.searchParams.set('cpu','1');el.href=u
}
window.onhashchange=init;init()