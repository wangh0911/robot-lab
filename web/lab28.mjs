import {stage} from './view28.mjs'
import {states} from './express28.mjs'
import {Service,nominal,procedure} from './service28.mjs'
import mass from './mass28.mjs'
import t from './table28.mjs'
import trace from './trace28.mjs'
const $=id=>document.getElementById(id)
const rows=k=>t[k].slice(1), unique=(k,j)=>[...new Set(rows(k).map(r=>r[j]))]
const keys=Object.keys(states),s=new URLSearchParams(location.search)
if(s.has('cpu'))$('room').href+='?cpu=1'
$('kg').textContent=mass.mass.toFixed(3)
$('diff').textContent='较 P6 减轻 '+Math.round(-t.balance.at(-1)[3])+' g　·　高于目标 '+Math.round(mass.mass*1000-11700)+' g'
const tabs=['表情剧场','防撞缓冲','轴座与传动','风道温控','快修演练','越障与配送','零件与重量']
const lists=[['motion','sweep','torque'],['bumper','drop'],['drop','shaft','rim','tread','fit'],['thermal','fault'],['service','lock','fault'],['surface','margin','track','delivery'],['diy','balance','ledger','fit']]
const titles={motion:'头部动作记录',sweep:'俯仰包络',torque:'俯仰力矩',bumper:'水平碰撞',drop:'垂直落地',shaft:'轮轴弯曲',rim:'轮缘弯曲',tread:'接地压强',fit:'静态邻件',thermal:'八小时温升',fault:'故障拦停',service:'检修异常',lock:'预紧损失',surface:'路面敏感性',margin:'重量扰动',track:'底盘全项',delivery:'全屋任务',diy:'新增打印件',balance:'质量平衡',ledger:'变更明细'}
let tab=0,mode='idle',cycling=false,service=new Service(),failed=''
const panel=$('panel')
const view=stage($('robot'),(f,time)=>{
 $('pan').textContent='偏航 '+f.pan.toFixed(1)+'°'
 $('tilt').textContent='俯仰 '+f.tilt.toFixed(1)+'°'
 if(tab===0){
  document.querySelectorAll('.light i').forEach((el,i)=>{el.style.background='#'+f.color;el.style.opacity=Math.max(.09,f.lights[i])})
  if(cycling&&time>5.6)face(keys[(keys.indexOf(mode)+1)%keys.length])
 }
})
$('engine').textContent=view.renderer+'　/　P7'
function pause(toggle=true){
 if(toggle)view.toggle()
 $('pause').textContent=view.playing?'暂停动作':'播放动作'
}
$('pause').onclick=()=>pause();pause(false)
function buttons(id,names,fn){
 $(id).innerHTML=names.map(n=>'<button>'+n+'</button>').join('')
 Array.from($(id).children).forEach((el,i)=>el.onclick=()=>fn(i))
}
function mark(id,n){Array.from($(id).children).forEach((e,i)=>e.classList.toggle('on',i===n))}
function camera(i,k){mark('views',i);view.set(i,k??(i===2?.68:0))}
buttons('views',['整机','表情特写','后风道','分解视图'],camera)
function records(k,subset=rows(k)){
 mark('choices',lists[tab].indexOf(k))
 $('caption').textContent=titles[k]
 $('count').textContent=subset.length+' 条 / '+rows(k).length
 const data=[t[k][0],...subset]
 $('records').innerHTML=data.map((r,i)=>'<tr>'+r.map(v=>i?'<td>'+v+'</td>':'<th>'+v+'</th>').join('')+'</tr>').join('')
 $('csv').href='data:text/csv;charset=utf-8,'+encodeURIComponent('\uFEFF'+data.map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n'))
 $('csv').download='SIM28-'+k+'.csv'
}
function setmode(m){mode=m;view.show(m)}
function face(m){
 setmode(m);mark('tiles',keys.indexOf(m))
 const [name,lamp,color,desc]=states[m]
 $('status').textContent=name+' · '+lamp;$('text').textContent=desc
 $('cycle').textContent=cycling?'停止轮播':'依次演示 8 种状态  →'
}
function icon(i){
 const a=['<ellipse rx="4" ry="6"/>','<circle r="6"/>','<ellipse cx="3" rx="4.5" ry="6"/>','<rect x="-5" y="-1" width="10" height="6" rx="2"/>','<path d="M-6 3Q0 -8 6 3" fill="none"/>','<path d="M-5 0H5"/>','<path d="M-5 -2H5M-5 3H5"/>','<path d="M-4 -4L4 4M4 -4L-4 4"/>'][i]
 const c='#'+states[keys[i]][2]
 return '<svg viewBox="0 0 64 36"><rect x="2" y="1" width="60" height="34" rx="14" fill="#173938"/>'+[19,45].map(x=>'<g transform="translate('+x+' 18)" fill="'+c+'" stroke="'+c+'" stroke-linecap="round" stroke-width="2.6">'+a+'</g>').join('')+'</svg>'+states[keys[i]][0]
}
function theater(){
 panel.innerHTML='<div><small>01　 /　互动预览</small><h2>看看小砾的表情</h2></div><div class="tiles" id="tiles"></div><div class="note"><div class="row"><h3 id="status"></h3><span class="grow"></span><div class="light">'+('<i></i>'.repeat(9))+'</div></div><p id="text"></p></div><p>表情预览不会发出行驶授权。全屋任务中，视觉跟踪优先控制头部。</p><div class="bottom"><button class="primary" id="cycle"></button></div>'
 buttons('tiles',keys.map((_,i)=>icon(i)),i=>{cycling=false;face(keys[i])})
 $('cycle').onclick=()=>{cycling=!cycling;if(cycling&&!view.playing)pause();face(cycling?'idle':mode)}
 face('idle')
}
function grid(items){return '<div class="grid">'+items.map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div>'}
function selects(title,fields,cb){
 panel.innerHTML='<div><small>0'+(tab+1)+'　 /　工况选择</small><h2>'+title+'</h2></div><div class="grid">'+fields.map(([label,values,init],i)=>'<label>'+label+'<select id="sel'+i+'">'+values.map(v=>'<option '+(v==init?'selected':'')+'>'+v+'</option>').join('')+'</select></label>').join('')+'</div><div id="stats"></div><div id="explain"></div>'
 const els=Array.from(panel.querySelectorAll('select')),run=()=>cb(...els.map(e=>e.value))
 els.forEach(e=>e.onchange=run);run()
}
function explain(items,heading,msg,bad=false){
 $('stats').innerHTML=grid(items)
 $('explain').innerHTML='<h3 class="'+(bad?'bad':'good')+'">'+heading+'</h3><p>'+msg+'</p>'
}
function scenario(k,labels,v,cb){
 selects(titles[k],labels.map((x,j)=>[x,unique(k,j),v[j]]),(...values)=>{
  const group=rows(k).filter(r=>values.every((v,j)=>v===r[j]))
  cb(...group);records(k,rows(k).filter(r=>r[0]===values[0]))
 })
}
function cooling(a,b){
 const src=rows('thermal'),series=[a,b].map(r=>trace[src.indexOf(r)].slice(0,61)),max=Math.ceil(Math.max(56,...series.flat().map(r=>r[1]))/5)*5
 const y=v=>95-(v-20)*82/(max-20)
 explain([['对照热点',a[6]+' ℃'],['导流热点',b[6]+' ℃'],['有效风量',b[4]+' CFM'],['8 h 风扇能耗',b[7]+' Wh']],b[9]+(b[8]?' · 首报 '+b[8]+' s':''),'首小时温升，橙线为对照，绿线为导流，虚线为 56 ℃。报警后继续施加热源用于比较。100% 档模拟风扇停转。',!!b[8])
 $('stats').insertAdjacentHTML('beforeend','<svg class="plot" viewBox="0 0 346 113"><path stroke="#c66b50" stroke-dasharray="3 5" d="M5 '+y(56)+'h336"/>'+series.map((s,i)=>'<polyline fill="none" stroke="'+(i?'#0a796b':'#ee9246')+'" stroke-width="2.5" points="'+s.map(r=>(5+r[0]/3600*335)+','+y(r[1])).join(' ')+'"/>').join('')+'<g font-size="11" fill="#526c68"><text x="5" y="110">0 min</text><text x="302" y="110">60 min</text></g></svg>')
 setmode(b[8]?'alert':'idle')
}
function repair(){
 const i=service.index,step=procedure[i],done=service.complete
 camera(2,i===3?.32:i===4?1:i===5?.4:0);setmode(done?'idle':service.fault?'alert':'service')
 panel.innerHTML='<small>05　 /　风扇组件快修</small><h2>'+(done?'检修完成 · 等待授权':(i+1)+' / 7　'+step[0])+'</h2><p>'+(done?'不会自动恢复旧任务。':step[1])+'</p>'+grid([['模拟累计用时',service.time+' s'],['已核验',i+' / 7']])+'<p class="bad">'+(service.fault||'')+'</p><p>按工序模拟条件。时间为工序估算，分解图仅示意拆装顺序。下表可查看 17 项异常。</p><div class="row bottom"><button id="reset">重置</button><button id="fail" '+(done?'disabled':'')+'>注入故障</button><button id="next" class="primary" '+(done?'disabled':'')+'>正常核验</button></div>'
 $('next').onclick=()=>{service.advance(nominal);repair()}
 $('fail').onclick=()=>{const k=['supported','tether','captive','unplugged','seal','witness','plug'][i];failed=['双臂未支承','后盖未系留','防脱件缺失','插头未断开','密封环缺失','标记错位','插头未锁止'][i];service.advance({...nominal,[k]:false});repair()}
 $('reset').onclick=()=>{service=new Service();repair()}
 if(service.fault)panel.querySelector('.bad').insertAdjacentHTML('beforeend',' · '+failed)
}
function show(i){
 tab=i;cycling=false;mark('tabs',i);camera([0,0,1,2,2,0,3][i]);setmode('idle')
 const l=lists[i];buttons('choices',l.map(k=>titles[k]),j=>records(l[j]));records(l[0])
 if(i===0)theater()
 if(i===1)scenario('bumper',['接触速度 m/s','受力条数','单条刚度 N/mm','背板刚度 N/mm'],[.2,1,7,40],r=>{
  explain([['无缓冲合力',r[8]+' N'],['缓冲合力',r[7]+' N'],['TPU 压缩量',r[5]+' mm'],['背板位移',r[6]+' mm']],r[10]+' · 余能 '+r[9]+' J','前后各两条折壁空腔，只计算碰到橙色条的水平接触。触底时合力仅截至行程末端，不能代表峰值。',r[10]!=='筛选内');setmode(r[10]==='筛选内'?'idle':'alert')
 })
 if(i===2)scenario('drop',['落差 mm','接触面','着地方式','加强环参与率'],[100,'硬地','单边',.65],r=>{
  const a=rows('drop').find(x=>x.slice(0,3).every((v,j)=>v===r[j])&&x[3]==0)
  explain([['无传力对照',a[6]+' MPa'],['轴座名义应力',r[6]+' MPa'],['压缩量',r[5]+' mm'],['厚台应力',r[8]+' MPa']],r[10]+' · '+r[4]+' g','双侧 PC 环分担轴座载荷，顶盖下设四个限位垫。参与率是假设，触底后应力估值失效。跌落后必须复检。',r[10]!=='条件内')
 })
 if(i===3)scenario('thermal',['环境 ℃','热源 W','堵塞 %'],[35,14.5,0],cooling)
 if(i===4)repair()
 if(i===5)selects('履带通过性',[['模拟路面',unique('surface',0)],['门槛 mm',unique('surface',2),30]],(surface,height)=>{
  const g=rows('surface').filter(r=>r[0]===surface&&r[2]===height),n=g.filter(r=>+r[6]).length
  const d=rows('delivery').filter(r=>+r[3])
  explain([['越障通过',n+' / '+g.length],['假定摩擦系数',g[0][1]],['有深度配送',d.length+' / 12'],['最大落点误差',Math.max(...d.map(r=>+r[5]))+' mm']],'低附着和地毯暂不放行','力矩按 85% 计算，含两档电量、两档载荷和三档速度。配送另用原全屋场景。深度全失两次均未启动。',true)
  records('surface',g)
 })
 if(i===6)selects('增量打印清单',[['零件图号',unique('diy',0),'B28']],part=>{
  const r=rows('diy').find(r=>r[0]===part)
  explain([['材料',r[1]],['数量',r[2]+' 件'],['单件估重',r[6]+' g'],['总估重',(+r[2]*r[6]).toFixed(2)+' g']],r.slice(3,6).join(' × ')+' mm',r[7]+'。共 4 种 10 件，尺寸供切片评审。材料参数及装配预压待校核。')
  $('explain').insertAdjacentHTML('beforeend','<div class="row"><button id="download" style="margin-top:15px">下载 '+part+'.stl ↓</button></div>')
  $('download').onclick=async()=>{const files=(await import('./download28.mjs')).default,a=document.createElement('a');a.download=part+'.stl';a.href='data:application/octet-stream;base64,'+files[part];a.click()}
 })
}
buttons('tabs',tabs,show);show(0)
