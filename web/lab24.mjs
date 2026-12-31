import {injectD as oldInject} from './proofD24.mjs'
import {GuardR6 as FixtureD} from './safer24.mjs'
const injectD={...oldInject,'收腕超速':{wristMmSec:-6.001},'传动空程超限':{slack:.141},'齿轮配组失败':{gearSlackMm:.061},
  '回位过早':{entryEarliestMs:.549},'回位过慢':{entryLatestMs:10.614},'锚端弹性不足':{absorberK:6999},
  '锚阻尼不足':{absorberD:11.9},'限力凭据缺失':{brakeProof:false},'缺回程复测':{returnQualified:false}}
import {themesP3} from './panelsPlus24.mjs'
import {assemblyD,inspectD,dControls,cadLinks,inspectLinks,inspectControls} from './br24.mjs'
import {extraCost,costLinks,linkCost,wireFields,wireControls,wireView,loomControls,harnessView} from './wireStudy24.mjs'
import {extraFields,showStudy,studies,studyControls,studyLinks,studyURL} from './study24.mjs'
import {displayField} from './field24.mjs'
import d from './sim24/data.mjs'
import {createViewer,groups} from './view24.mjs'
import {chart,bars,tags,txt,rect,grid,esc} from './chart24.mjs'
import {Recovery24,failModes,recordHeader} from './recovery24.mjs'
import {gaugeInputs,evaluateGauge} from './metrology24.mjs'
import {Guard24} from './interlock24.mjs'
const $=k=>document.getElementById(k)
const tabs={assembly:'整机结构',strength:'有限元',fall:'失电防坠',gauge:'量测复核',magnet:'退爪器',guard:'联锁试验',recovery:'断电复位',wear:'磨损维护',fit:'公差配组',power:'回灌保护',board:'电路板',track:'履带越障',orders:'全屋配送',energy:'热与续航',cost:'国内采购',review:'风险清单'}
let current,viewer,displayed,filtered,saveName
const data=k=>d[k].slice(1),unique=(k,i)=>[...new Set(data(k).map(x=>x[i]))],sel=k=>$(k).value
const fmt=(v,n=2)=>Number(v).toFixed(n),sum=(r,i)=>r.reduce((a,b)=>a+Number(b[i]),0),max=(r,i)=>Math.max(...r.map(q=>+q[i])),min=(r,i)=>Math.min(...r.map(q=>+q[i]))
const opt=(id,label,values,first=values[0])=>`<label>${esc(label)}<select id="${id}">${values.map(v=>{
 const [k,text]=Array.isArray(v)?v:[v,v]
 return `<option value="${esc(k)}" ${k===first?'selected':''}>${esc(text)}</option>`}).join('')}</select></label>`
const slider=(id,label,lo,hi,value,unit,step=1)=>`<label><span class="range">${esc(label)}<output id="${id}Out">${value} ${unit}</output></span><input type="range" id="${id}" data-unit="${unit}" min="${lo}" max="${hi}" value="${value}" step="${step}"></label>`
const toggle=(id,label,values,first)=>opt(id,label,values.map((v,i)=>[String(i),v]),String(first??0))
function report(title,stats,message,note,warn=false){
 $('title').textContent=title
 $('metrics').innerHTML=stats.map(([label,val,unit=''])=>`<div class="metric"><small>${esc(label)}</small><strong>${esc(val)}<i>${esc(unit)}</i></strong></div>`).join('')
 $('result').className=warn?'warn':''
 $('result').textContent=message
 $('note').textContent=note
}
function setDetail(enabled){
 const btn=$('detailView'),panel=$('plot')
 btn.setAttribute('aria-pressed',String(enabled))
 btn.textContent=enabled?'适应宽度':'放大图表'
 panel.classList.toggle('zoomDetail',enabled)
 panel.scrollLeft=panel.scrollTop=0
}
$('detailView').onclick=()=>setDetail(!$('plot').classList.contains('zoomDetail'))
function plot(head,meta,sub,html,board=false){
 $('chartName').textContent=head
 $('chartMeta').textContent=meta
 $('caption').textContent=sub
 $('plot').className=board?'dark':'wide'
 if(html!=null)$('plot').innerHTML=html
 $('detailView').hidden=html==null||!$('plot').querySelector('svg')
 setDetail(false)
}
function rows(name,k,r=data(k),indices=null,header=d[k][0]){
 const source=[header,...r]
 displayed=indices?source.map(t=>indices.map(i=>t[i])):source
 saveName='D24-'+k.replaceAll('/','-')
 $('tableName').textContent=name
 $('th').innerHTML='<tr>'+displayed[0].map(s=>'<th scope="col">'+esc(s)+'</th>').join('')+'</tr>'
 renderTable()
}
function cell(value){
 const s=String(value??'')
 if(/^https:\/\//.test(s))return '<td><a href="'+esc(s)+'" target="_blank" rel="noopener noreferrer">核对原页 ↗</a></td>'
 const flag=/超界|密集开关|故障停用|停用检查|未放行|边界停用|收紧选配|拒绝|未锁|入槽无法|达不到|不接受|锁停|阻断|禁止|未冻结|未完成|需降额|拒用/.test(s)
 return `<td class="${s.length>18?'long':''} ${flag?'flag':''}">${esc(s||'—')}</td>`
}
function renderTable(){
 const query=$('search').value.toLowerCase().trim()
 filtered=displayed.slice(1).filter(a=>!query||a.join(' ').toLowerCase().includes(query))
 $('count').textContent=filtered.length+' / '+(displayed.length-1)+' 条'
 $('tb').innerHTML=filtered.map(a=>'<tr>'+a.map(cell).join('')+'</tr>').join('')||'<tr><td colspan="25">未找到匹配项</td></tr>'
}
$('search').oninput=renderTable
$('download').onclick=()=>{
 const a=document.createElement('a')
 const csv=[displayed[0],...filtered].map(r=>r.map(c=>'"'+String(c??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
 a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
 a.download=saveName+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
const subjects=['整机及零件','固定线束','梁系有限元','旋转间隙','零件质量','雷达净空','雷达接口','托臂载荷','安装孔位']
const families=['整机预算','采购渠道','图号映射','降本替代','分组限重','驱动和止跌器明细','预算依据拆分','逐项供货核对','起订与实付情景','资料用途','进口件国内选型','渠道订单对比','雷达换型试算',...extraCost]
const controls={
  elastic:()=>inspectControls(toggle,opt,data),
 gauge:()=>opt('gPreset','试算情景',[...data('W35-gauge').map((r,j)=>[String(j),r[0]]),['-1','自调组合']],'0')+
  toggle('gk','假定量测误差',['零误差对照','基准误差','双倍误差'],1)+
  '<div class="gaugeInputs">'+gaugeInputs.map(([id,title,lo,hi,u,step,scale],j)=>slider('g_'+id,title,lo,hi,+data('W35-gauge')[0][j+1]/scale,u,step)).join('')+'</div>'+
  '<div class="cols">'+opt('skewWear','两面磨损分配',[['0','各一半'],['50','约 3 比 1'],['100','只磨一面']],'0')+toggle('gView','下方记录',['当前试算','预设对照'])+'</div>',
 strength:()=>toggle('fieldId','局部场图',data('fields').map(r=>r[1]))+toggle('mesh24','显示方式',['连续色标','显示网格'])+toggle('zone24','查看部位',['全部','峰值附近'])+toggle('peak24','峰值标注',['显示','隐藏']),
 assembly:()=>toggle('part','查看部件',groups)+dControls(toggle)+toggle('cutaway','内部结构',['完整外壳','半剖','半剖与止跌轮'],2)+slider('release','退爪行程',0,1.1,0,'mm',.05)+slider('headPan','头部左右',-95,95,0,'°')+slider('headTilt','头部俯仰',-45,35,0,'°',.5)+slider('arm','转肩',0,65,0,'°')+slider('slide','伸腕',0,218,0,'mm')+slider('opening','夹爪净开口',66,128,100,'mm')+slider('explode','装配分解',0,100,0,'%')+toggle('subject','核对记录',subjects)+loomControls({opt,toggle,data}),
 fall:()=>opt('fallType','W35-C 配组',unique('W35-catch',0),'配组上限')+opt('payload','物品质量 / g',unique('W35-catch',1),'150')+opt('delay','响应时间 / ms',unique('W35-catch',2),'10')+opt('velocity','腕速 / mm/s',unique('W35-catch',3),'16.756')+toggle('fallTable','查看明细',['全相位上界','失捕对照','肩腕耦合参考','早期锁舌数据']),
 magnet:()=>opt('metal','铁芯工况',unique('W35-selected',0))+toggle('magData','测试项目',['电磁吸力','间隙与电流预算','锁舌强度','双侧装配检查','网格与材料','内部零件','绕组排布','逐匝磁场','断电电流衰减','开关失效','压簧疲劳']),
 guard:()=>opt('failure','故障注入',Object.keys(guardD?{...injectD,...faults}:faults))+'<div class="cols"><button id="inject">执行一次</button><button id="reset">消除故障并复位</button></div>'+toggle('guards','验证明细',['机械臂','供电回路','触点粘连','残压泄放',guardD?'24D 单片机自检':'单片机自检','编译核验',...(guardD?['带预载掉电','极值与步长','分极测量窗','R6 增量自检']:[])]),
 recovery:()=>opt('failurePower','运行中故障',failModes)+'<div class="cols"><button id="authorize">授权转肩</button><button id="interrupt">注入故障</button><button id="disconnect">模拟隔离排故</button><button id="wait14">快进 14 秒</button><button id="acknowledge">请求复位</button><button id="repeat">新建演练</button></div>',
 wear:()=>opt('wearItem','更换单元',data('maintenance').filter(v=>v[2]==='1').map(r=>[r[0],r[0]+' · '+r[1]]),'W11')+opt('factor','磨耗系数倍率',['1','3','10'])+toggle('care','查看记录',['定期更换','导带量测补偿','疲劳损伤','线缆弯折','调垫明细','计入量测误差','止跌器换件费用'])+
  opt('sideForce','导套侧向力 / N',['0.8','2','5'])+opt('pulses','每单退爪次数',['4','6','8'])+
  opt('horizon','等效订单',['10000','100000','200000'],'200000')+toggle('swapTable','费用明细',['当前条件','更换范围']),
 fit:()=>opt('chain','尺寸链',data('tolerance').filter(v=>v[3]==='选配').map(r=>[r[0],r[0]+' · '+r[1]]),'W1')+opt('process','查看工艺',['选配','散装'])+toggle('meter','选配量测误差',['零误差对照','基准误差','双倍误差','新选配建议','关联复算']),
 power:()=>toggle('measure','查看内容',studies)+opt('event','仿真事件',Object.entries(events),'normal')+opt('pre','预充条件',unique('prechargeTrace',0))+studyControls({opt,toggle,data}),
 board:()=>opt('boardId','板卡',[['power','XR24 · 双路回灌'],['dist','XP24 · 动力分配'],['control','XL22 · 控制主板']])+toggle('layout','查看图层',['印制板','原理连接'])+toggle('zoomPCB','缩放',['适合窗口','局部放大'])+toggle('pinView','检查记录',['网络与针号','三板核对','主控 44 针','闪存分区','KiCad 原生复核','原生网表比对','故障反例','整改记录']),
 track:()=>opt('variant','底盘版本',['D24','D24直边','D23'])+opt('torque','单侧扭矩上限 / N·m',['0.88','0.6']),
 orders:()=>opt('mission','回放序列',[['all','全部新时序'],...data('missions').map(r=>[r[0],r[1]+' · '+r[3]+' 单'])],'all')+toggle('orderView','图表与证据',['落点偏差','盒子偏角','相机拒抓边界','夹持试验','历次对照']),
 energy:()=>opt('ambient','散热工况',unique('thermal24',0),'导风优化')+opt('scenario','行驶负载',unique('range',0),'中值假设')+opt('capacity','可用容量比例',unique('range',1),'1')+toggle('thermalTable','查看记录',['整机温升','电池续航','装机风量','电能分项']),
 cost:()=>toggle('money','查看范围',families)+opt('origin','品牌或渠道',['全部',...unique('channels',2)])+opt('phase','采购阶段',['整机',...unique('budget',1)])+opt('route','供货依据',['全部',...unique('imports',2)])+
  opt('kitAlt','部件方案',unique('alternates',0),unique('alternates',0)[2])+
  opt('laserCost','雷达含配套 / 元',[['549','549 · 主表'],['449','449 · 展示线索'],['299','299 · 促销待核']],'549')+
  opt('changeCost','其他新增净额 / 元',['0','40','80','120'],'0')+toggle('targetShow','表格',['四档增量','报价来源与条件'])+wireControls({opt,toggle,data,unique}),
 review:()=>opt('gate','风险条目',data('risks').map(r=>[r[0],r[0]+' · '+r[1]]),'R03')+toggle('scope','证据清单',['风险与条件','部件适配性','迭代记录','失效试验'])
}
function strength(){
 const i=+sel('fieldId'),r=data('fields')[i],mag=i>=3
 plot(r[1]+'　·　'+(mag?'磁通密度':'等效应力'),r[2],mag?'显示轴对称半剖面，横坐标为半径。移动指针或轻触可查单元场值。':'选择峰值附近或显示网格。指针或轻触可读出当地单元值，单位为毫米和兆帕。',
  '<div class="fieldBox"><canvas width="1520" height="940" id="fieldMap" aria-label="局部有限元场图"></canvas><output id="localPoint"></output></div>')
 displayField($('fieldMap'),i,+sel('mesh24'),+sel('zone24'),!+sel('peak24'))
 const k=['T01-FE','P05-FE','W35-strength','W35-wound','W35-wound'][i]
 const add=[
  [['相位扫描峰值',fmt(max(data(k).filter(q=>q[0]==='六孔'&&+q[1]===.85&&+q[7]===880),9),2),'MPa'],['腹板厚',5,'mm']],
  [['正常 3g 挠度',fmt(data('P05-FE').find(q=>+q[1]===2.25&&+q[5]===4&&+q[6]===3)[7],3),'mm'],['少一支点',fmt(max(data('P05-FE').filter(q=>+q[1]===2.25&&+q[5]===3&&+q[6]===3),7),3),'mm']],
  [['薄端平面上界',fmt(max(data('W35-strength'),9),1),'MPa'],['切向设计力',29.24,'N']],
  [['两网格较小吸力',3.581,'N'],['静力要求',3.487,'N']],
  [['两网格较小吸力',7.088,'N'],['静力要求',4.891,'N']]][i]
 report(r[1],[['模型单元',r[3]],['图中峰值',fmt(r[5],3),r[6]],...add],
  ['实际腹板截面，未计轮齿与键槽','缺一支点时禁止继续运行','局部圆角敏感，仍需验冲击','满隙吸力余量较小','应实测退磁和保持温升'][i],
  ['平面应力，轮毂内边固结。表内含原件对照、不同相位及近堵转工况，图为 0° 单独工况。','薄板弯曲模型，紧固孔支承，上层器件等效分摊至安装孔。全局未测共振。','图为名义二维截面。下表包括更窄受力带、三维计算和厚度修正。','13 层实际匝位参与静磁求解。磁导和饱和曲线为假设，图中不含整个远场。','图示为保持电流的静态解。点值与虚功法采样点不同，不能用于证明失电锁止时间。'][i],true)
 rows(r[1]+' · 校核工况',k)
}
function assembly(){
 viewer??=createViewer($('cad'),$('display'))
 const part=+sel('part'),slide=+sel('slide'),angle=+sel('arm'),open=+sel('opening'),explode=+sel('explode')/100
 viewer.show({part,mode:part===13?+sel('brMode'):+sel('loomMode'),focus:sel('loomFocus'),angle,slide,open,pan:+sel('headPan'),tilt:+sel('headTilt'),explode,release:+sel('release'),cutaway:+sel('cutaway')})
 $('hud').innerHTML=`<b>${String(part+1).padStart(2,'0')} / ${groups.length}　${esc(groups[part])}</b>${!part&&!explode?'<div class="measure"><span>650 mm</span></div>':''}<em>X　·　Y ↑　·　Z　　/　 MM</em>`
 if(part===13)return assemblyD({data,rows,report,plot,fmt,sel},viewer.renderer)
 if(part===12)return harnessView(+sel('loomMode'),sel('loomFocus'),viewer.renderer,{data,rows,report,plot,fmt,sel})
 if(part===10){
  const x=+sel('release'),gap=x-.6
  plot('W35-C　·　常闭式止跌器',viewer.renderer+'　·　14 件','剖面只用于观察。橙色为铜绕组与锁舌，绿色为衔铁和连接桥，金黄为弹簧包络。',null)
  report('弹簧回位，通电退爪',[['退爪',fmt(x),'mm'],[gap>=0?'轮舌间隙':'齿内深度',fmt(Math.abs(gap)),'mm'],['总行程',1.1,'mm'],['安装孔距',10,'mm']],
   explode?'分解示意，显示名义工作尺寸':x===0?'槽对正时锁止，需实测反弹':x<1.1?'中间位置，禁止升降':'需退爪回读后才可升降',
   '单套预算含绝缘与粘接，绕组和回位簧按包络表示。自制候选，必须配套更换导套与锁舌。',!!explode||x>0&&x<1.1)
  rows('W35-C · 单套组成','W35-C/components')
  return
 }
 plot(part===11?'头部与雷达':'三维装配体',viewer.renderer+'　·　431 个实例',part===11?'转动头部时检查上方净空。雷达通过后跨梁连接机架，摄像头可转向及俯仰。':'拖动旋转，滚轮缩放。转肩自动收腕，伸腕自动回到零肩角。',null)
 const i=+sel('subject'),key=['part-index','harness','FE','rotors','weigh-in','head-sweep','head-ports','head-load','head-holes'][i]
 const local=data('head-sweep').find(r=>+r[0]===+sel('headTilt')),load=data('head-load').filter(r=>r[0]==='C版偏重'&&+r[4]===3500),adjusted=g=>Number(load.find(r=>+r[1]===g)[8])
 const mass=d.mass.total[0]
 const facts=[
 [['空机质量',fmt(mass,3),'kg'],['载荷上限',150,'g'],['C 版实体',431,'件'],['扫掠姿态',d.sweep[0],'组']],
 [['线束',data('harness').length,'路'],['最小净距',fmt(min(data('harness'),6),1),'mm']],
 [['载荷工况',data('FE').length,'组'],['最大截面指标',fmt(max(data('FE'),3),1),'MPa'],['最大位移',fmt(max(data('FE'),1),3),'mm'],['控制位置','T06']],
 [['旋转位置',d.rotors.length-1],['精查对数',sum(data('rotors'),3)]],
 [['空机',fmt(mass,3),'kg'],['载物',fmt(mass+.15,3),'kg'],['假设 P95',fmt(d['mass-study'][1][7],3),'kg'],['名义余量',fmt(12500-mass*1000,1),'g']],
 [['当前净空',fmt(local[2]),'mm'],['连续角域下界',fmt(min(data('head-sweep'),2)-71*Math.PI/180*.025),'mm'],['距后柱',fmt(local[3]),'mm'],['偏重 2g 下限',fmt(adjusted(2)),'mm']],
 data('head-ports').map(s=>[s[0],s[4],'Bd']),
 [['托臂质量上限',82,'g'],['雷达质量上限',60,'g'],['2g 净空下限',fmt(adjusted(2)),'mm'],['3g 净空下限',fmt(adjusted(3)),'mm']],
 [['安装耳',3,'处'],['两侧孔距',46.8,'mm'],['贯通包络',2.5,'mm'],['底孔参考',1.6,'mm']]
 ]
 report(subjects[i],facts[i],explode?'分解展示仅说明模块位置':['名义装配无实体交叠','仅核固定段中心线','梁系模型，需再核局部应力','旋转件无新增交叠','质量分布仍可能超出目标','俯仰每 0.05° 扫描，表中每 0.5° 取一点','先确认到货型号、线序与串口速率','偏重 4g 可能碰撞，暂限 3g 建模范围','按批次实测定位，禁止凭包络加工'][i],
 ['基础总成 407 件。C 版替换两套 W35 与 W38，详见退爪器剖视。采购件按包络显示。','活动回环、端接与应变释放另需动态扫掠。','双臂制动控制最大位移。计算未覆盖全部接触和薄壁失稳。','两侧蜗杆、制动轴与主动轴，每 15° 一次。','按同族相关的三角分布取样。概率仅表示情景敏感性。','名义值为刚体外廓。2g 余量按全角域最差值扣除托臂、立柱与后跨梁的变形、装配与热偏差。','SEN0547 商品标题与装箱清单涉及不同版本。两个串口参数来自各自资料，需逐台确认。','立柱有效弹性模量取 3500 MPa，装配与热偏差合计留 1.2 mm。冲击、松动和长期蠕变另核。','孔位按厂家资料建模。H10 以转轴投影为基准，先实测机身、安装脚和线缆出口。'][i],i>=4||!!explode)
 if(key==='part-index'&&part){
  const group=[null,/^(T|K07|P03|P01|P08|P12)/,/^(B|S|K0[1-68]|P04)/,/^(E0[2346789]|E10|P05)/,/^(W|G|A03)/,/^W[34]/,/^G/,/^(B|S|K0[1-68])/,/^(S0[4567]|S1[01389]|S2|K0[268])/,/^E0[789]/,null,/^(H|P13)/][part]
  rows(groups[part]+' · 全机用量',key,data(key).filter(v=>group.test(v[0])))
 }else rows(subjects[i],key)
}

function gauge(){
 const input=gaugeInputs.map(([id,,,,,,scale])=>+sel('g_'+id)*scale)
 input.push(+sel('gk'))
 const calc=evaluateGauge(input,d.mass,+sel('skewWear')),idx=+sel('gPreset')
 const name=idx<0?'自调组合':data('W35-gauge')[idx][0]
 const green='#00756a',amber='#ae4c1c',dark='#183e43'
 const range=[[10,37],[0,85],[435,490],[1.38,2.24],[1.7,3],[5,14]]
 const print=(v,i)=>fmt(v,[0,2,0,2,2,1][i])
 let s=txt(26,38,'读数与最不利区间',21,dark,'start',700)
 s+=txt(694,36,'物品 150 g　·　腕速 16.756 mm/s',14,dark,'end')
 const lines=calc.fields.map(([label,unit,x,u,a,b,lo,hi,strict,ok],j)=>{
  const [start,stop]=range[j],y=89+46*j
  const X=v=>143+(Math.min(stop,Math.max(start,v))-start)*297/(stop-start)
  const color=ok?green:amber,lim=hi==null?'≥ '+lo:j===1?'< '+hi:j===3||j===5?'≤ '+hi:lo+(strict?' 至 < ':' ～ ')+hi
  s+=txt(26,y+5,label+' / '+unit,14,dark,'start',600)
  s+=rect(143,y-10,297,20,'#dde6e4',3)+rect(X(lo),y-10,X(hi??stop)-X(lo),20,'#a7ddd0',3)
  s+=rect(X(a),y-3.5,Math.max(1,X(b)-X(a)),7,color,2)+rect(X(x)-1.5,y-13,3,26,dark,1)
  s+=txt(518,y+5,print(j===4?a:b,j),15,color,'end',700)
  s+=txt(539,y+5,lim,14)+txt(695,y+5,ok?'内':'拒绝',14,color,'end',650)
  return [label,unit,print(x,j),print(u,j),print(a,j),print(b,j),lim,ok?'范围内':'拒绝',fmt(input[6]*1000,0),input[7],name]
 })
 s+=txt(518,63,'最差侧',12,'#496566','end')+txt(539,63,'设计条件',12,'#496566')
 s+=rect(25,353,670,42,calc.ok?'#d3eae3':'#faebd6',5)
 s+=txt(40,379,'入槽窗口  '+fmt(calc.window,4)+' ms',15,dark,'start',600)
 s+=txt(284,379,'所需  '+fmt(calc.need,4)+' ms',15,dark,'start',600)
 s+=txt(673,379,'剩余  '+fmt(calc.margin,4)+' ms',15,calc.margin>0?green:amber,'end',700)
 plot('W35-C 配组复核',name+'　·　误差 × '+input[7],
  '浅绿为设计窗口，竖线为假定读数，深色条含误差和预留磨损。净力取下界，偏置取加载读数与导套摆动推算的较大者。总侧隙达到 24 µm 即停用。',tags(s))
 report('量测与磨损',[
  ['入槽余量',fmt(calc.margin,4),'ms'],[(calc.boundary?'理论对照':'指端上界'),calc.ok||calc.boundary?fmt(calc.fall??calc.boundary,3):'不采用',calc.ok||calc.boundary?'mm':''],
  ['失捕相位',calc.misses+' / 8192'],['预估偏置',fmt(calc.result[1]*1000,2),'µm']],
  !calc.ok?'拒绝 · '+calc.rejected.join('、'):!input[7]?'零误差对照 · 仅作比较':'本组试算在限值内 · 仍需实测',
  '预留总磨损为两面合计，本例单面最大 '+fmt(calc.face*1000,2)+' µm。单面满 2 µm 或偏置满 40 µm 即停用。入槽余量不可加到退磁时间上。本页不发运动许可。',!calc.ok||!input[7])
 if(+sel('gView')){
  rows('13 组原始试算 · 不随滑块变化','W35-gauge')
 }else{
  const header=['特性','单位','假定读数','假定误差±','最小值','最差大值','设计条件','结果','预留总磨损µm','误差倍率','情景']
  rows('当前试算 · 六项读数','gauge',lines.map(r=>[...r,calc.skew,fmt(calc.face*1000,2),fmt(calc.margin,8),calc.misses,calc.ok?fmt(calc.fall,8):'',calc.rejected.join('、')||'无']),null,[...header,'偏磨百分比','单面磨损上界µm','入槽余量ms','失捕相位','指端上界mm','超界项'])
 }
}
function fall(){
 const kind=sel('fallType'),payload=sel('payload'),delay=sel('delay'),v=sel('velocity')
 const series=data('W35-catch').filter(r=>r[0]===kind&&r[1]===payload&&r[3]===v)
 const a=series.find(r=>r[2]===delay),good=['设计范围内','边界停用'].includes(a[17])
 const edge=good&&+a[5]>=.04
 const table=+sel('fallTable'),idx=['W35-catch','W35-catch','coupled','dog-phase'][table]
 const graph=table===1?8:14,log=table===1?unique('W35-catch',0).slice(1,4).map(n=>[n,data('W35-catch').filter(r=>r[0]===n&&r[1]===payload&&r[3]===v)]):[[kind,series]]
 plot(table===1?'失捕次数对照':'入槽窗口减去所需时间',kind+'　·　'+payload+' g',
  '两个鼓半径各 4,096 个相位。时间余量为负时，无法保证所有位置都能锁住。响应超过 10 ms 禁止动作。',
  chart(log.map(([name,s])=>[name,s.map(r=>[+r[2],+r[graph]])]),{ticks:series.map(v=>+v[2]),selected:+delay,level:0,yu:table===1?'失捕相位 / 个':'时间余量 / ms',xu:'失电至具备净回位力 / ms'}))
 report('W35-C 全失助力', [['指端上界',a[11]?fmt(a[11],3):'不保证',a[11]?'mm':''],['时间余量',fmt(a[14],3),'ms'],['失捕',a[8]+' / '+a[7]],['单指要求',a[16]?fmt(a[16]):'—','N']],
  edge?'设计边界对照 · 偏置到限停用':good?'模型内满足，实物待验证':a[17]+'，禁止运动',
  table>1?'下表为分项与早期结构对照，不能代替 C 版配组条件。图和数值仍按上方 C 版选择。':'不计助力、自锁及制动收益，仅核单腕。偏置达到 40 µm 时停用。计入量测误差和预留磨损的结果见“量测复核”。',!good||edge)
 rows(['W35-C 时序与位置','相同载荷及腕速','肩腕耦合 · 分项参考','旧舌 · 基准模型'][table],idx,table===0?series:data(idx).filter(r=>r[1]===payload&&(table!==1||r[3]===v)))
}
function magnet(){
 const mat=sel('metal'),bad=mat!=='选材',k=+sel('magData')
 const f=data('W35-selected').filter(r=>r[0]===mat),pick=(gap,ni)=>min(f.filter(r=>+r[1]===gap&&+r[5]===ni),6)
 const wound=data('W35-wound').filter(r=>r[0]==='13层')
 const coil=(gap,ni)=>min(wound.filter(r=>+r[3]===gap&&+r[4]===ni),6)
 const pull=bad?pick(1.245,546):coil(1.245,546),hold=bad?pick(.125,136):coil(.125,136)
 const key=['W35-selected','W35-budget','W35-strength','W35-C/sweep','W35-field','W35-C/components','W35-coil','W35-wound','E10/drop','E10/drop','W35-spring'][k]
 const list=unique('W35-selected',0).map(n=>{
   const a=data('W35-selected').filter(r=>r[0]===n&&r[5]==='546')
   return [n,[...new Set(a.map(r=>+r[1]))].sort((a,b)=>a-b).map(g=>[g,min(a.filter(r=>+r[1]===g),6)])]
 })
 if(k===8||k===9){
  const test=slot=>data(key).find(r=>r[0]===slot)[9]
  const samples=k===8?['peak','TVS_short','plain']:['peak','both_short','all_short']
  const curves=samples.map((s,i)=>[[['快速退磁','一只短路','普通续流'],['快速退磁','双管粘连','全导通']][k-8][i],data('E10/'+s).filter(r=>+r[0]<=22).map(r=>[+r[0],+r[1]])])
  plot('失电后的线圈电流','ngspice　·　55 mH','普通续流与快速退磁曲线均从 1.38 A 开始。10 mA 仅用于对比电流衰减，不能替代力与机械动作测试。',chart(curves,{xu:'失电后 / ms',yu:'线圈电流 / A',level:.01}))
  report('E10 退磁时间',[['快速退磁',fmt(test('peak')),'ms'],['普通续流',fmt(test('plain')),'ms'],['双高侧粘连',fmt(test('both_short')),'ms'],['全导通',test('all_short')]],'双高侧粘连时不能证明防坠',
   '按等效开关与线性电感做瞬态对照。断电至回位净力达标须在 10 ms 以内，独立关断和过流锁存须用实板复核。',true)
 }else if(k===10){
  const points=data(key).filter(r=>r[1]==='200000'&&r[4]==='240')
  plot('回位弹簧疲劳敏感性','交变扭转　·　20 万单','按扭转耐久假设 240 MPa，虚线对应目标余量 1.2。静态预压和动载系数均需实证。',
   chart([...new Set(points.map(r=>r[3]))].map(val=>[val+' MPa',points.filter(r=>r[3]===val).map(r=>[+r[5],+r[8]])]),{xu:'应力幅倍率',yu:'Goodman 利用率',level:1/1.2}))
  report('压簧材料待定',[['循环量',points[0][2]/10000,'万'],['高应力',fmt(points[0][7],1),'MPa'],['低应力',fmt(points[0][6],1),'MPa'],['假定耐久',240,'MPa']],'系数与材料改变时可能失效','图例列出不同的假定剪切强度。需热态循环和批次材料试验，不能据此公布寿命。',true)
 }else if(k===6||k===7){
  const q=data('W35-coil').find(r=>r[0]==='13'&&+r[2]===.226)
  const circles=[]
  for(let i=0;i<13;i++)for(let j=0;j<32-i%2;j++){
   if((!i&&j===31)||(i===12&&j===0))continue
   const x=360+(j-(31-i%2)/2)*.232*84,y=209-(i-6)*.2*84
   circles.push(`<circle cx="${x}" cy="${y}" r="9.49" fill="#5d3b28"/><circle cx="${x}" cy="${y}" r="8.4" fill="${i%2?'#cf7338':'#ee985a'}"/>`)
  }
  plot('13 层交错排线','408 匝　·　E180 一级漆膜','截面为最大外径 0.226 mm，未模拟跨层引线与端部堆叠。12 层直排在此线径会超界。',
   tags(txt(37,65,'轴向 7.67 mm',16)+rect(37.86,95.6,644.28,226.8,'#d3e4e2',0)+circles.join('')+txt(38,360,'径向 2.70 mm　　裸铜 0.200 mm　　最长 13.72 m',15)))
  report('绕组截面',[['最小线距',fmt(+q[4]*1000,2),'µm'],['热态上界',fmt(q[9],3),'Ω'],['起始吸力',fmt(coil(1.245,546),3),'N'],['保持吸力',fmt(coil(.125,136),3),'N']],'仅在受控排线条件下可行','间距很小，必须验证绕线精度、漆膜完整性、压合后的电阻与温升。逐匝求解采用选材磁路。',true)
 }else if(k===2){
  const dataFE=data(key).filter(r=>+r[2]===.42)
  const peak=max(data(key),9)
  plot('W38-C 圆角网格细化','40Cr 候选　·　R0.15','均按双倍切向峰值和 0.42 mm 受压宽度。另用半厚对称细网格复核三维峰值。',
   chart([2,3].map(j=>[j+'D',dataFE.filter(r=>+r[0]===j).map(r=>[+r[1],+r[7]])]),{xu:'局部网格 / mm',yu:'圆角应力 / MPa'}))
  report('弹性应力筛查',[['设计力',fmt(dataFE[0][3]),'N'],['折算峰值',fmt(peak,1),'MPa'],['目标屈服',785,'MPa'],['工况数',data(key).length]],'材料、冲击与疲劳均待核','峰值取三种受压宽度的全表最大值，按最薄端折算。不能据此确定寿命。',true)
 }else{
  plot('衔铁吸力与工作气隙','轴对称非线性静磁场　·　546 安匝','曲线按均匀安匝。选材数值按 13 层逐匝复核，保持吸力按 136 安匝。热态和退磁时间待实测。',
   chart(list,{xu:'工作气隙 / mm',yu:'静吸力 / N',level:3.487,selected:1.245}))
  report('W35-C 选材窗口',[['起始吸力',fmt(pull,3),'N'],['保持吸力',fmt(hold,3),'N'],['起始要求','3.487','N'],['线圈',408,'匝']],
    bad?'起始裕量不足，拒用':'满足假设下的静态要求',
    '额定峰值 1.36 A，保持 0.342 A。必须验证衔铁全行程、材料磁化曲线、限时降流、低温退磁与温升。',bad)
 }
 rows($('magData').selectedOptions[0].textContent,key,k===0?f:data(key))
}
const faults={
 '全失电':{power:false},'导套侧隙到限':{guideMaxMm:.024},'导套单面到限':{faceWearMm:.002},'偏置到限':{pawlOffsetMm:.040},
 '回差到限':{lashMm:.070},'维护记录缺失':{wearProof:false},'履带脱胶':{trackBonded:false},'摩擦环污染':{cleanRings:false},'导套磨损':{pawlOffsetMm:.06},'旧舌混装':{matchedCartridge:false},'动件超重':{pawlG:2.3},'回位力过低':{returnN:1.2},'退磁超时':{latchMs:11},'峰值不降流':{peakOverrun:true},'肩腕并发':{},'松闸无响应':{stuckBrake:true},'退爪失败':{retractProof:false},
 '磨耗回差过大':{lashMm:.085},'过载':{ratedGrams:200},'母线过压':{bus:15.2},'电压余量不足':{bus:10},
 '泄放管短路':{fetStuck:true},'温控断开':{thermalCut:true},'堵风':{airOK:false},'正常转肩':{}
}
const dualGates=[new Guard24(),new FixtureD()],dualEvents=[[],[]]
let guardD=false,gate=dualGates[0],events24=dualEvents[0]
const inject=()=>{
 const name=sel('failure')
 // Start another independent one-degree trial without clearing a latched trip.
 if(!gate.fault)gate.hold()
 Object.assign(gate.io,guardD&&Object.hasOwn(injectD,name)?injectD[name]:faults[name])
 const arms=[0,1].map(()=>({angle:0,slide:0,target:0,extension:0}))
 const slide=['退爪失败','单腕正常升降','未坐实就伸腕'].includes(name)
 if(!slide)arms[0].target=1
 if(name==='肩腕并发'||slide)arms[0].extension=.02
 let observed=0
 for(let n=0;n<(guardD?200:120);n++){
  const mask=gate.step(arms,.02)
  if(mask[0]===1)arms[0].angle=Math.min(arms[0].target,arms[0].angle+(guardD?.007:.016))
  if(mask[0]===2)arms[0].slide=Math.min(arms[0].extension,arms[0].slide+.000335)
  if(mask[0])observed++
 }
 events24.push([name,gate.fault||'动作结束',observed,arms[0].angle,arms[0].slide*1000]);guard()
}
function guard(){
 const native=guardD?'BR/damper/native':'native'
 const i=+sel('guards'),key=['interlock','power-faults','weld','bleed',native,'build24','BR/damper/bias','BR/damper/bias-grid','loom/return/window','BR/damper/native6'][i],note=events24.at(-1)
 let s=''
 const nodes=['授权输入','限位与回读','动作许可','两肩与腕']
 for(let r=0;r<4;r++){
  const bad=gate.fault&&r>=1
  s+=rect(68+r*153,100,128,48,bad?'#f5dbbf':'#c9e8df')+txt(132+r*153,130,nodes[r],16,bad?'#974818':'#095b53','middle',700)
  if(r<3)s+=txt(199+r*153,130,'→',18)
 }
 s+=txt(70,66,'20 ms 控制周期 · 仿真输入',14)
 s+=txt(70,216,gate.fault||'等待授权',gate.fault?.length>14?20:28,gate.fault?'#9a480f':'#06564d','start',700)
 if(!events24.length)s+=txt(70,269,'选择故障，再点击“执行一次”观察是否仍有动作许可。',16)
 for(const [j,e]of events24.slice(-4).entries()){
  s+=txt(70,264+j*35,e[0],e[0].length>10?11:15)+txt(245,264+j*35,e[1],e[1].length>18?12:14)+txt(645,264+j*35,e[4]?fmt(e[4])+' mm':fmt(e[3],2)+' °',15,'#3f5858','end')
 }
 plot('动作许可与锁停','局部仿真　/　不会连接串口','故障后重新选择正常动作不会解除锁停。清除故障后仍需人工重新授权。',tags(s))
 report(guardD?'24D-R6 故障注入':'故障注入',[[guardD?'增量自检':'机械臂用例',guardD?data(native).length+data('BR/damper/native6').length:data('interlock').length],['供电用例',data('power-faults').length],['本轮许可',note?.[2]??0,'周期'],note?.[4]?['腕行程',fmt(note[4]),'mm']:['左肩角度',fmt(note?.[3]??0),'°']],
 gate.fault?'已锁停 · '+gate.fault:'就绪 · 等待下一次授权','仿真覆盖升降前张紧、退爪回读、失电和温升。软件撤销指令不能证明物理隔离。',!!gate.fault)
 if(i===4||i===5||i===9)report(i===9?'R6 增量自检':'S3 自检程序',[['主机用例',data(i===9?key:native).length],['结果相符',data(i===9?key:native).filter(q=>q[3]==='1').length],['闪存',16,'MB'],['已烧录',0]],'仅交叉编译，未接开发板','上方故障按钮操作浏览器仿真。表中为独立 C++ 检查，含上电保持、信号超时、故障锁存和人工复位。',true)
 if(guardD&&i===0)$('note').textContent='先选“单腕正常升降”，执行后试“阻尼丧失”。重新选正常动作不能清除故障。复位模拟更换或排故，仍需重新授权。下表保留旧版对照。'
 if(i===6||i===7)report('失去预载',[['组合',sum(data('BR/damper/bias'),3)],['越限',sum(data('BR/damper/bias'),4)],['最大下落',fmt(max(data('BR/damper/bias'),7),3),'mm'],['离座',fmt(max(data('BR/damper/bias'),14)*1000,2),'µm']],'卸去 0～0.50 Nm 和 0～1.30 N 预载','按正负组合检查，包含升降两个方向。固定离散工况，未测实物。')
 if(i===8)report('分极回路线阻',[['J08 上限',12.064,'mΩ'],['J18 上限',12.421,'mΩ'],['误差预留',1,'mΩ'],['端接变化',4,'mΩ']],'只用于停机筛查','冷态每极读数上限，程序向下取整至微欧。高电平会掩盖回路故障，缺少独立回读时模拟锁停。',true)
 rows([guardD?'旧版机械臂联锁对照':'机械臂动作许可','供电锁存','触点故障组合','残压放电估算','主机用例 · 整数结果与预期比较','单片机镜像及源文件','断电预载对照','三组积分步长','测量不确定度','R6 速度、锚端、时限与锁停'][i],key)
}
function wear(){
 const id=sel('wearItem'),factor=sel('factor'),r=data('maintenance').find(a=>a[0]===id&&a[2]===factor)
 const selected=data('service').filter(x=>x[0]===id&&x[2]===factor)
 const i=+sel('care'),k=['maintenance','guide-care','fatigue','flex','shims'][i]
 if(i===6){
  const cases=data('C02-exchange').filter(q=>q[1]===sel('sideForce')&&q[2]===sel('pulses')&&q[3]===sel('horizon'))
  const v=cases.find(q=>q[0]===factor),sets=data('C02-pack'),light=+sets[0][2],full=+sets[1][2]
  const horizon=Number(v[3]).toLocaleString(),cycles=Number(v[5]).toLocaleString()
  plot('专业返修与预配总成','单侧 C02 · '+horizon+' 单','按退爪完整往返计数，虚拟预防线为每面 0.60 µm。仅比较新增备件材料。复检、校准、工时、运费、停机须另计。',bars([['配磨副 · 单批',light],['预配总成 · 单批',full],['配磨副 · 累计',+v[8]],['预配总成 · 累计',+v[9]]],'元'))
  report('止跌器换件费用',[['预防线下',cycles,'次'],['预计更换',v[7],'批'],['单批差额',v[11],'元'],['累计差额',Number(v[10]).toLocaleString(),'元']],
   v[13]+' · 禁止据此延长使用', '96 单回放每单 4 次，其余为额外退爪假设。即使全部机械阻力仅来自侧摩擦，系数仍不得超过 '+v[12]+'。整套更换仍需装机复核，不能靠计数代替检测。',true)
  if(+sel('swapTable'))rows('单侧更换范围 · 未核报价','C02-pack')
  else rows('相同侧压及退爪次数 · 三档磨耗','C02-exchange',cases)
  return
 }
 if(i===5){
  const picked=data('fit-service').find(q=>q[0]===id&&q[2]===factor)
  const inc=+picked[5]*1000
  plot('预防换件与误差预留',id+'　/　'+factor+' 倍磨耗','原首检按停用限值的 30% 折算。新首检先扣除量测误差，再按预留磨耗的 30% 和 70% 计算首检与预约。',bars([['原首检',+r[4]],['新首检',+picked[7]],['原预约',+r[5]],['新预约',+picked[8]]],'单'))
  report('计入量测误差',[['计划首检',Number(picked[7]).toLocaleString(),'单'],['预约维护',Number(picked[8]).toLocaleString(),'单'],['计量预留',inc,'µm'],['20 万单换件',picked[9],'批']],
   '试算对照 · 磨损或间隙到限立即停用',picked[13]+'。20 万单批次按逐单计数、达可用预算的 80% 前换件。',true)
  rows('收紧配组后的维护情景','fit-service')
  return
 }
 if(i===1||i===4){
  const arr=data('guide-care').filter(v=>v[0]==='分段仿真'&&v[1]===factor&&v[3]==='100000')
  const q=arr.find(v=>v[2]==='量测补偿'),plain=arr.find(v=>v[2]==='直接换条')
  plot('腕部导带 · 10 万单','仿真分段受力　/　'+factor+' 倍系数','按测量值选配背衬。磨穿、翘边或卡涩直接更换，禁止继续加垫。',bars([['按磨耗直接换条',+plain[6]],['测量补偿后换条',+q[6]],['重新加垫',+q[7]]],'次'))
  report('W11–W23 导带',[['直接换条',plain[6],'批'],['补偿后换条',q[6],'批'],['重新选垫',q[7],'次'],['最薄余量',fmt(q[9],3),'mm']],
  '仍需定期量测和更换','调垫明细固定为基准系数。分段受力为软件日常载荷，不能替代恒载磨耗上界。',true)
 }else{
  const factorPeak=max(selected,6),limit=+selected[0][8]
  plot('按期更换后的磨耗趋势',r[1]+'　/　'+factor+' 倍系数','每 1,000 单记录一个样点。橙线为各阶段实际维护前最高磨耗。',
    chart([['维护后',selected.map(q=>[+q[3]/10000,+q[5]])],['维护峰值',selected.map(q=>[+q[3]/10000,+q[6]])]],{yu:'磨损量 / mm',xu:'等效订单 / 万',level:limit}))
  report('耐磨件更换',[['首检估值',Number(r[4]).toLocaleString(),'单'],['十万单更换',r[6],'批'],['磨耗限值',limit,'mm'],['维护峰值',fmt(factorPeak,4),'mm']],
   r[8],(['W11','C02'].includes(id)?'这是原限值对照。收紧配组的首检更早，请看“计入量测误差”。':'')+'磨耗系数、载荷及硬度须实测校准，实际检查以先到限项目为准。',true)
 }
 rows(['维护阈值','腕部导带对照','疲劳累积','活动线束','补偿记录 · 基准系数'][i],k,data(k).filter(q=>i===0?q[2]===factor:i===1?q[1]===factor:true))
}
function fit(){
 const stock=sel('process')==='散装'
 $('meter').disabled=stock
 $('chain').disabled=!stock&&+sel('meter')===4
 if(!stock&&+sel('meter')===4){
  const linkage=data('fit-links')
  let z=txt(43,40,'关联尺寸与物理量',19,'#13443e','start',700)+txt(676,40,'绿色段为最差区间',14,'#42605c','end')
  for(const [j,[name,u,n,a,b,l,h]] of linkage.entries()){
   const x=v=>232+345*(+v-l)/(+h-l),y=84+j*46
   z+=txt(43,y,name,14,'#254c4f','start',620)+rect(232,y-14,345,18,'#d5e3e0')+rect(x(a),y-14,Math.max(2,x(b)-x(a)),18,'#0c786c')+txt(676,y,n+' 组',14,'#13443e','end',620)
  }
  plot('独立关联复算','共 '+sum(linkage,2)+' 种组合','每一行按该项窗口归一化。最差区间与单位见下表。与直接测量同时满足时才保留该组。',tags(z))
  report('关联复核',[['关联项',linkage.length],['端点组合',sum(linkage,2)],['单面磨损',1,'µm'],['最差偏置',fmt(+linkage[2][4]*1000,3),'µm']],'基准误差内 · 仅软件试算','W5 取行程与插入的差。偏置复核还以载荷下的读数、侧隙和两侧磨损的非对称程度为输入。')
  rows('七项关联检查','fit-links');return
 }
 if(!stock&&+sel('meter')===3){
  const plan=data('fit-plan'),q=plan.find(r=>r[0]===sel('chain'))
  const [code,name,u,lo,hi,a,b,error,down,up,p,t,pass,twice,reason,note]=q
  const X=v=>90+540*(+v-lo)/(hi-lo),warm=twice==='拒绝'
  let z=txt(55,54,code+'　'+name+' / '+u,18,'#114742','start',700)
  for(const [j,[title,left,right,col]] of [['设计要求',lo,hi,'#95cbbb'],['建议读数范围',a,b,'#187c70'],['计入误差与漂移',p,t,'#226079']].entries()){
   const y=99+106*j
   z+=txt(90,y,title,15,'#1f4b50','start',600)+rect(90,y+14,540,20,'#dae6e3')+rect(X(left),y+14,X(right)-X(left),20,col)+txt(X(left),y+57,left,14,undefined,'middle')+txt(X(right),y+57,right,14,undefined,'middle')
  }
  plot('选择装配时的读数范围',code+'　/　'+reason,'按假定总误差向两端扩展。再加入下一次检查前预计的温漂、偏差和磨耗。各项适用条件见表。',tags(z))
  report('新选配建议',[['误差预算',+error,u],['原限值',pass],['误差翻倍',twice],['加倍后拒绝',plan.filter(q=>q[13]==='拒绝').length+' / 38']],
   warm?'量测误差加倍会超界':'基准情景在限值内',note+'。该表未验证加工和检测能力。',warm)
  rows('38 项建议读数 · 未实测','fit-plan');return
 }
 if(!stock&&+sel('meter')){
  const list=data('bands').filter(r=>r[3]===sel('meter')),item=list.find(r=>r[0]===sel('chain'))
  const [code,label,unit,factor,u,l,h,p,q,a,b,low,up,state,note]=item
  const x=v=>92+(+v-l)/(h-l)*533
  const ok=state==='覆盖原区间',color=ok?'#087769':'#b3531a'
  let s=txt(41,43,code+'　'+label,19,'#114742','start',700)
  s+=txt(677,43,'单项误差　±'+u+' '+unit,15,'#28595b','end')
  for(const [i,[name,start,end,col]]of [['设计要求',l,h,'#b4d8d1'],['留出量测误差后的读数区间',p,q,'#248073'],['将选配端点视为读数',a,b,color]].entries()){
   const y=i*111+88
   s+=txt(92,y,name,15,'#244c51','start',600)+rect(92,y+17,533,21,'#dce5e3',4)+rect(x(start),y+17,x(end)-x(start),21,col,4)
   s+=txt(x(start),y+60,start,14,undefined,'middle')+txt(x(end),y+60,end,14,undefined,'middle')
  }
  plot('读数判定区间',code+'　/　'+unit,'仅用于评估量测误差的影响。读数下限加上误差，读数上限减去误差。W7 为非负绝对值，仅检查上限。',tags(s))
  report('选配与计量',[['下端需内缩',+low,unit],['上端需内缩',+up,unit],['误差倍率',factor+' ×'],['需收紧',list.filter(r=>r[13]!=='覆盖原区间').length+' / 38']],state,note+' 误差是假定总界，不代表量具能力。',!ok)
  rows('38 条选配尺寸链 · 量测复核','bands',list)
  return
 }
 const a=data('tolerance').filter(r=>r[0]===sel('chain')),t=a.find(r=>r[3]===sel('process')),bad=t[13]!=='落在窗口'
 const lo=Math.min(...a.flatMap(r=>[+r[4],+r[6]])),hi=Math.max(...a.flatMap(r=>[+r[5],+r[7]]))
 const X=x=>90+(+x-lo)/(hi-lo)*545
 let s=txt(65,51,t[1]+'　/　'+t[2],18,'#0b574f','start',700)
 for(const [j,q]of a.entries()){
  const y=97+j*142
  s+=txt(65,y,q[3]+'　·　'+q[13],15,'#284949','start',650)+rect(X(q[4]),y+21,X(q[5])-X(q[4]),40,'#c7e8de',2)
  s+=rect(X(q[6]),y+36,Math.max(1,X(q[7])-X(q[6])),9,q[13]==='落在窗口'?'#00766b':'#c57133')
  s+=txt(X(q[6]),y+82,fmt(q[6],4),13,undefined,'end')+txt(X(q[7]),y+82,fmt(q[7],4),13)
 }
 plot('装配窗口','浅绿为要求范围，深色为最差区间','按公差端点组合检查。每种状态另取 10 万个均匀样本作敏感性分析。',
 tags(s+txt(65,377,'要求范围　'+t[4]+' ～ '+t[5]+' '+t[2],15)))
 const all=data('tolerance').filter(q=>q[3]===t[3])
 report(t[3]+'公差链',[['最差小值',fmt(t[6],4),t[2]],['最差大值',fmt(t[7],4),t[2]],['模拟超界',t[11],'次'],['超界链数',all.filter(q=>q[13]!=='落在窗口').length+' / '+all.length]],t[13],t[14],bad)
 rows(t[3]+'明细','tolerance',all)
}

import pictures from './sim24/pictures.mjs'
const events={normal:'4 A · 常规回灌',minimum:'器差与较低电压',low_pack:'9.6 V · 低电量',hot:'6 A · 不利器差',both:'11 A · 双路动作',overload:'20 A · 过载',fuseA:'A 路熔断',noFET:'双路失效',short:'A 路击穿',isolated_drive:'失去本地保护',local_TVS:'本地 TVS 单脉冲',late:'滞后开通'}
function power(){
 const mode=+sel('measure')
 if(mode>=3)return showStudy(mode,{d,data,sel,fmt,plot,rows,report})
 const k=sel('event'),a=data('spice/test').find(r=>r[0]===k),raw=d.graphs[k]
 if(mode===2){
  const r=data('prechargeTrace').filter(t=>t[0]===sel('pre')),s=r.at(-1)
  plot('预充与主回路接管',sel('pre'),'K0 后的预充分路。压差满足条件并持续 20 ms 后才允许闭合主触点。',
   chart([['母线电压',r.map(q=>[q[1],q[2]])],['压差',r.map(q=>[q[1],q[3]])]],{xu:'时间 / ms',yu:'V'}))
  report('预充锁存',[['总时长',s[1],'ms'],['实际压差',fmt(s[3],3),'V'],['电阻热量',fmt(s[9],3),'J'],['许可',+s[7]?'允许':'禁止']],s[8],'新方案为 10 Ω、25 W 预充。实际闭合电流、损耗和器件降额须以装配件复核。',!+s[7])
  return rows('预充状态','prechargeTrace',r)
 }
 const lines=(mode?['A 路','B 路']:['星点','驱动端']).map((n,i)=>[n,raw.map(p=>[p[0],p[1+i+2*mode]])])
 plot('回灌瞬态',k+'　/　ngspice',k==='isolated_drive'?'失去钳位的模型发散对照，数值不代表实际器件可承受的电压。':'曲线保留局部尖峰。判定使用完整时间序列，14.8 V 触发锁停。',chart(lines,{yu:mode?'泄放电流 / A':'电压 / V',xu:'时间 / ms',level:mode?null:14.8,base:mode?0:9}))
 report('XR24 双路泄放',[['星点峰值',fmt(a[7],3),'V'],['驱动端峰值',fmt(a[10],3),'V'],['A 路耗能',fmt(a[16],3),'J'],['B 路耗能',fmt(a[17],3),'J']],a[30],
 k==='short'?'约 6.4 A 的持续故障电流可能不足以熔断 10 A 保险。需独立电流诊断和主回路切断。':'采用行为模型，未校准寄生参数、开关安全工作区、熔丝时间曲线和真实断电时序。',a[30]!=='筛查通过')
 rows('全部瞬态工况','spice/test',data('spice/test'),[0,1,2,4,7,10,12,13,14,16,17,18,30])
}
function board(){
 const k=sel('boardId'),i=+sel('layout'),a=data('board-review')[['control','dist','power'].indexOf(k)]
 const uri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(pictures[k][i])
 plot(a[0]+(i?' · 原理连接':' · 印制板'),'本地 SVG','放大后可滚动查看，底表按位号或网络过滤。',`<img alt="${a[0]} 电气设计" class="board ${+sel('zoomPCB')?'full':''}" src="${uri}">`,true)
 report('三板互联审查',[['位号',a[1]],['信号脚',a[2]],['网络',a[3]],['最小异网距',a[7],'mm']],
 'KiCad 8.0.9 · 当前规则内','三板均通过 ERC、DRC 与图板比对。引脚类型和供电来源按本项目假设。板厂 DFM、实物载流能力和发热仍待核。',true)
 const p=+sel('pinView')
 if(p===2||p===3)report('S3 主控 v1.1',[['接插件',2,'排'],['引脚',44],['逻辑分配',26],['闪存',16,'MB']],'仅适配 N16R8 v1.1 候选','避开板载 RGB 和存储器占用的 GPIO。早期版的 RGB 使用 GPIO48，会与 XL22 的 SCL 冲突。',true)
 const ids=[k+'Pins','board-review','pins24','flash24','kicad','kicad-netlist','kicad-faults','kicad-before']
 if(p>=4){
  const fit=data('kicad').find(v=>v[0]===a[0]),tests=data('kicad-faults').filter(r=>r[0]===a[0])
  report(a[0]+' 规则检查',[['ERC 错误 / 警告',fit[4]+' / '+fit[5]],['DRC 错误 / 警告',fit[6]+' / '+fit[7]],['图板差异',fit[9]],['反例检出',tests.length,'项']],p===7?'下表保留修订前的原生报告':'项目元件库 · KiCad '+fit[1],'下表已按所选板卡筛选。6 项 KiCad 故障副本和 10 项无源供电路径断开对照均检出。原生检查不验证真实额定值、加工、热和保护动作。',true)
 }
 rows(['针脚与网络','整机三板','A1 · N16R8 引脚核对','单片机自检 · 16 MB 分区','原生检查','网表与引脚','故障副本 · 不影响原板','整改前 · 含图板比对'][p],ids[p],data(ids[p]).filter(q=>p<4||q[0]===a[0]))
}
function track(){
 const r=data('track').filter(q=>q[0]===sel('variant')&&q[3]===sel('torque'))
 const pass=n=>r.filter(t=>+t[4]===n&&t[5]==='通过').length
 plot('门槛通过矩阵',sel('variant')+'　·　'+sel('torque')+' N·m','履带使用离散接地与刚体外廓，单次成功不代表重复通过率。',grid(r))
 const ok=pass(25)+pass(30)===12
 report('双履带越障',[25,30,35,40].map(n=>[n+' mm',pass(n)+' / 6']),ok?'25 与 30 mm 在此工况通过':'该扭矩或轮廓无法覆盖目标',
 '速度 0.15、0.20、0.24 m/s，空载及 150 g。0.88 N·m 是软件上限，尚未实测电机持续转矩。',!ok)
 rows('门槛试验','track',r)
}
function orders(){
 const set=sel('mission'),i=+sel('orderView'),all=data('orders'),sr=all.filter(r=>set==='all'||r[0]===set)
 const good=sr.filter(r=>r[11].startsWith('配送完成'))
 const view=sr.map((r,j)=>[j+1,r])
 const stats=[['完成任务',good.length+' / '+sr.length],['最大偏差',good.length?fmt(max(good,9),2):'—','mm'],['碰撞',sum(sr,8),'次'],['累计行程',fmt(sum(sr,5),1),'m']]
 const measurements=data('camera'),valid=measurements.filter(t=>+t[12])
 let title='全屋配送',note='仿真 RGB-D、刚体接触与单次授权。连续订单沿用实际放置姿态，未按目标坐标重置物品。'
 let msg=good.length===sr.length?'当前记录均已送达':'有停机或未完成记录',warn=good.length!==sr.length
 if(i===0){
  plot('投放落点偏差','按执行顺序排列','四组独立序列。实线为每次物品落点到收货点中心的距离。',chart([['误差',view.map(([n,r])=>[n,+r[9]])]],{yu:'平面偏差 / mm',xu:'单次任务',level:20}))
  rows('按单回放','orders',sr,[0,1,2,4,5,6,7,8,9,10,11,12,16,17])
 }else if(i===1){
  const b=view.filter(([,r])=>r[16]!=='')
  plot('盒子顶面方向纠偏','近距复核两帧','角度相对于最近主轴。检测偏角超过 0.75° 时补偿，绝对偏角超过 15° 时拒抓。',chart([['测量角度',b.map(([n,r])=>[n,r[16]])],['靠近补偿',b.map(([n,r])=>[n,r[17]])]],{yu:'偏角 / °',xu:'任务序号'}))
  title='近距识别';if(!b.length)msg='本序列没有盒子记录'
  rows('盒子测角','orders',b.map(q=>q[1]),[0,1,2,12,13,14,15,16,17,18,19,20])
 }else if(i===2){
  plot('偏转试验','4 个视向 × 2 类主轴 × 15 个偏角','虚拟相机采集。绿色为允许抓取的测量，橙色为已拒绝。',chart([['允许',valid.map(r=>[r[0],r[8]])],['拒绝',measurements.filter(r=>!+r[12]).map(r=>[r[0],r[8]])]],{yu:'相机估计 / °',xu:'初始偏角 / °',mode:'dot'}))
  stats.splice(0,4,['通过',valid.length,'组'],['拒抓',measurements.length-valid.length,'组'],['允许组最大误差',fmt(max(valid,9),3),'°'],['近距置信门限','92','%'])
  title='角度与拒抓';msg='只用相机点云拟合顶面矩形'
  rows('相机试验','camera')
 }else if(i===3){
  const g=data('grasp'),h=g.filter(v=>v[12]==='提起保持')
  plot('夹持与提起','Rapier · 短时夹持','模拟接触与短时保持，不证明夹持力或实物安全。',bars(unique('grasp',0).map(n=>[n,h.filter(v=>v[0]===n).length]),'组'))
  stats.splice(0,4,['通过',h.length+' / '+g.length],['指垫高度',28,'mm'],['最大载荷',max(g,1),'g'],['末段观察',2,'s'])
  title='轻物夹持';msg='运动学指尖 · 单边压入 1 mm'
  rows('抓取台架','grasp')
 }else{
  const old=data('history').filter(x=>+x[5])
  plot('历史停机记录','包括预设拒抓工况','各版本独立运行，不把旧记录累加到最终软件验证。',bars(old.map(r=>[r[1]+' / '+r[2],+r[3]]),'单'))
  title='历史与对照';msg='已保留失败及预设拒抓记录';warn=true
  rows('试验沿革','history')
 }
 report(title,stats,msg,note,warn)
}
function energy(){
 const k=sel('ambient'),q=data('thermal24').find(r=>r[0]===k),r=data('thermal-trace').filter(a=>a[0]===k)
 const b=data('range').find(v=>v[0]===sel('scenario')&&v[1]===sel('capacity')&&+v[2]===.11)
 const i=+sel('thermalTable')
 if(i===1||i===3){
  const mix=data('energy').find(v=>v[0]===sel('scenario')&&v[1]==='合计')
  plot('整组配送电量分布',mix[2]+' 单 · '+sel('scenario'),'左图为完整软件订单的累计能耗估算，续航另按容量和内阻计算。',bars(['行走','升降与夹持','止跌器退爪','控制与头部'].map((n,j)=>[n,+mix[j+6]]),'Wh'))
  report('57.72 Wh 电池模型',[['预计时间',fmt(b[6],1),'分钟'],['预计完成',b[4],'单'],['平均功率',fmt(mix[10]),'W'],['预计距离',fmt(b[7],1),'m']],b[12],'使用 0.11 Ω 回路假设，电池不计回充收益。计算只预测续航，真实电池型号待确认。')
 }else{
  plot('八小时热模型',k,'虚线为外壳内空气 55℃ 设计门槛。板座与退爪器 70℃ 锁停，曲线保留越界后的危险对照。',chart(['舱内','板座','退爪器'].map((n,j)=>[n,r.map(a=>[a[1]/3600,a[2+j]])]),{level:55,yu:'温度 / ℃',xu:'累计时间 / 小时',base:20}))
  report('散热与温控',[['舱内峰值',fmt(q[8],1),'℃'],['板座峰值',fmt(q[9],1),'℃'],['退爪器峰值',fmt(q[10],1),'℃'],['首次越界',q[11]?fmt(q[11],0):'—','s']],q[12],
   '此工况假设环境 '+q[1]+'℃，机内热阻 '+q[2]+' K/W，保持 '+q[4]+' W。详表为热阻敏感性，仍需测装机风量与线圈温升。',!!q[11])
 }
 rows(['热模型工况','容量与内阻','实际通风需求','按载荷分项'][i],['thermal24','range','airflow','energy'][i])
}

function cost(){
 const i=+sel('money'),origin=sel('origin'),stage=sel('phase')
 if(i>=13)return wireView(i,{data,rows,report,plot,fmt,sel,unique,sum})
 const st=data('stage').find(r=>r[0]===stage),all=data('budget')
 let heading='整机分阶段预算',k=stage==='整机'?data('stage').slice(0,5).map(r=>[r[0],+r[2]]):[['低位',+st[1]],['中位',+st[2]],['高位',+st[3]]]
 let unit='元'
 let stats=[['低位',fmt(st[1]),'元'],['中位',fmt(st[2]),'元'],['高位',fmt(st[3]),'元'],['累计中位',fmt(st[7]),'元']]
 let title=stage==='整机'?'整机预算':stage,note='币种为人民币，各行按整机用量计。中位含估算，未计人工、认证和额外专用工装。'
 let msg='国内采购优先 · 尚未下单'
 if(i===0)rows('参考成本 · 行合计','budget',all.filter(r=>stage==='整机'||r[1]===stage),[0,1,3,4,6,7,8,9,5,10,12,11])
 if(i===1){
  const list=data('channels').filter(a=>origin==='全部'||a[2]===origin)
  rows('供应与证据索引','channels',list,[0,1,2,3,4,5,7,6])
  heading='采购资料按证据类别统计';unit='条'
  k=unique('channels',2).map(n=>[n,data('channels').filter(a=>a[2]===n).length])
  stats=[['全部记录',data('channels').length],['当前筛选',list.length],['有参考价',list.filter(r=>r[5]).length],['已下单',0]]
  title='中国境内渠道';msg='国产优先，进口可走国内渠道'
  note='本表还含原厂资料、备选和排除项。商品页不能证明当前库存、交期或适配。'
 }
 if(i===2){
  rows('按图号核对','part-index')
  title='图号与预算';heading='主要称重分组';unit='g';k=data('weigh-in').map(r=>[r[0],+r[1]])
  stats=[['基础图号',data('BOM').length],['实例',sum(data('BOM'),2)],['自制候选',data('BOM').filter(r=>r[3]==='自制候选').length],['预算项',all.length]]
  note='基础清单含 W35、W38 的质量预留。C 版替换后 431 件，明细已按两套计入。'
 }
 if(i===3){
  const r=data('alternates'),low=r.at(-1)
  rows('替代与条件','alternates')
  heading='降本备选 · 中位成本';k=r.map(t=>[t[0],+t[2]])
  stats=[['联合低位',fmt(low[1]),'元'],['联合中位',fmt(low[2]),'元'],['中位节省',fmt(+r[0][2]-low[2]),'元'],['低位节省',fmt(+r[0][1]-low[1]),'元']]
  title='降本试配';msg='先验证近障与夹持标定'
  note='低价基于两块测距板与四片裸膜同时适配，已计转接费用。失败时回主方案。'
 }
 if(i===4){
  rows('分组限重','weigh-in')
  heading='名义组件质量';k=data('weigh-in').map(r=>[r[0],+r[1]]);unit='g'
  const a=d['mass-study'][1]
  stats=[['空机',fmt(a[2],3),'kg'],['满载',fmt(+a[2]+.15,3),'kg'],['情景 P95',fmt(a[7],3),'kg'],['分组限重合计',fmt(sum(data('weigh-in'),2)/1000,3),'kg']]
  title='12.5 kg 空机目标';msg='称重和配组仍需落实'
  note='名义满载约余 23 g。七组均达各自上限时，另加 150 g 将超重 91 g。10 万次抽样仅作敏感性分析。'
 }
 if(i===5){
  const list=data('W35-cost')
  rows('E10 与止跌器 · 已计入整机','W35-cost')
  title='双臂控制与止跌';msg='已分别计入第 31、36 项'
  stats=[['低位',sum(list,5),'元'],['中位',sum(list,6),'元'],['高位',sum(list,7),'元'],['定制和控制',list.length,'项']]
  k=['31','36'].map((num,j)=>[j?'止跌器两套':'驱动总成',sum(list.filter(r=>r[0]===num),6)])
  heading='双侧合计 · 中位估算'
  note='双臂合计，包含两片 DRV110PWR 的公开标价。专用工装、返工和起订量可能增加成本。'
 }
 if(i===6){
  const list=data('quote-split')
  rows('整机预算构成','quote-split')
  title='区分标价与估算';msg='只作软件阶段测算'
  stats=[['商品标价',fmt(sum(list,4)),'元'],['样品参考',fmt(sum(list,5)),'元'],['估算部分',fmt(sum(list,6)),'元'],['合计',fmt(sum(list,7)),'元']]
  k=['页面标价','样品参考','估算部分'].map((x,j)=>[x,sum(list,j+4)])
  heading='中位估算 · 可追溯金额'
  note='组合项拆出标价子件。公开页面的单价无法保证库存、交期、批次和到手价。'
 }
 if(i===7||i===9){
  const group=i===7?'qualification':'domestic',j=4,list=data(group).filter(r=>i===7?stage==='整机'||all.find(q=>q[0]===r[0])[1]===stage:origin==='全部'||r[2]===origin)
  rows(i===7?'逐行核对 · 未下单':'国内路径与资料用途',group,list)
  title=i===7?'各项采购缺口':'区分资料与货源';heading=i===7?'采购状态 · '+stage:'来源用途 · '+origin;unit='项'
  k=unique(group,j).map(v=>[v,list.filter(t=>t[j]===v).length]).filter(t=>t[1])
  stats=[['当前记录',list.length],['已下单',0],['已核库存',0],['公开价格',list.filter(r=>i===7?r[4]==='标价待核实发':r[6]).length,'条']]
  note='国产品牌优先。进口件须在中国境内有采购渠道。技术手册只用于核规格。表格可搜索料号并导出。'
 }
 if(i===8){
  rows('得捷中国 · 订购情景','cash')
  const g=data('cash')[0]
  title='用料与最低订购额';heading='按整机台数分摊的额外占用';unit='元'
  stats=[['用料',fmt(g[2]),'元'],['起订额',fmt(g[3]),'元'],['差额',fmt(g[4]),'元'],['单台预留',fmt(g[6]),'元']]
  k=data('cash').slice(0,-1).map(r=>[r[1]+' 台',r[4]/r[1]])
  note='按三项均走得捷人民币订单测算。差额属于资金占用，未计入耗用成本。立创与南京原厂的同料号小单待核价。'
  msg='先查国内零散供货，不为凑单额外采购'
 }
 if(i===10){
  const filter=sel('route'),list=data('imports').filter(r=>filter==='全部'||r[2]===filter)
  rows('进口品牌 · 同一型号合并渠道','imports',list,[0,1,2,3,4,5,11,6,7,8,9,10,12,13,14,15])
  unit='组';heading='按供货依据分组 · '+filter
  k=unique('imports',2).map(v=>[v,list.filter(r=>r[2]===v).length]).filter(t=>t[1])
  title='进口件的国内渠道';msg='未核库存和交期 · 未下单'
  stats=[['型号及系列',list.length,'组'],['有型号页',list.filter(r=>r[2]==='境内型号页').length,'组'],['有计价索引',list.filter(r=>r[8]).length,'组'],['库存已核',0,'组']]
  note='同一型号可有多个境内渠道。表中标价按计价索引取值。国内商城可办理进口的商品，须另核到手条件。仅有系列资料的线缆和漆包线还需询规格。'
 }
 if(i===11){
  const [dk,mo]=data('vendor-orders')
  rows('两个国内渠道 · 分开核对','vendor-orders')
  unit='元';heading='单台已计入金额与订单条件'
  k=[['得捷 · 三项用料',+dk[2]],['得捷 · 最低订购金额',+dk[3]],['贸泽 · 主控与两片控制器',+mo[2]],['贸泽 · 免运费条件',+mo[3]]]
  title='小单供货条件';msg='免运费差额不计作耗用'
  stats=[['得捷用料',fmt(dk[2]),'元'],['另占资金',fmt(dk[6]),'元'],['贸泽用料',fmt(mo[2]),'元'],['另占资金',fmt(mo[6]),'元']]
  note='两家均出现 300 元。得捷是最低订购金额，贸泽是免运费条件。分别核算，按实付核运费。第 50 项已含分批运费预留。'
 }
 if(i===12){
  const list=data('targets').filter(t=>t[0]===sel('kitAlt')&&t[1]===sel('laserCost')),q=list.find(t=>t[2]===sel('changeCost'))
  const vals=[['低位用料',q[3]],['低位含起订',q[5]],['中位用料',q[4]],['中位含起订',q[6]]]
  plot('低位与中位分开估算',q[0],'功能与性能优先，预算不设上限。蓝板与裸膜组合要同时通过近障和夹持校准。雷达需确认准确型号、协议、线束与转接板。',bars(vals.map(([name,v])=>[name,+v,fmt(v)]),'元'))
  const extra=+q[5]-q[3]
  report('雷达换型试算',[['低位用料',fmt(q[3]),'元'],['中位用料',fmt(q[4]),'元'],['低位含起订',fmt(q[5]),'元'],['起订占用',fmt(extra),'元']],
   '较本组合原用料增减 '+fmt(q[7])+' 元',
   '套件及净增共 '+fmt(q[9])+' 元，含起订占用共 '+fmt(q[10])+' 元。先核探测覆盖、协议和夹持标定，性能相当再比总成本。促销未核，不更新主表。',true)
  if(+sel('targetShow'))rows('价格与型号依据 · 仅第一条进入主表','target-sources')
  else rows('当前方案 · 增减相对原用料','targets',list)
  return
 }
 plot(heading,i===1?origin:'XL–650 / D24',i===1?'点击表格中的核对原页，可查看国内渠道和制造商资料。':'预算和质量均为软件阶段估算，采购前应以实际供货资料复核。',bars(k,unit))
 report(title,stats,msg,note,true)
}
function review(){
 const a=data('risks').find(v=>v[0]===sel('gate')),i=+sel('scope')
 let s=txt(51,60,a[0]+'　'+a[1],25,'#193f40','start',700)
 const wrap=(str,maxline)=>{
  const lines=[];let line='',n=0
  for(const ch of str){const w=ch.charCodeAt(0)>255?1:.58;if(w+n>maxline){lines.push(line);line='';n=0}line+=ch;n+=w}
  return lines.concat(line)
 }
 s+=rect(51,89,613,65,'#d4e7e1')+txt(74,129,'软件　'+a[2],18,'#07554b','start',700)+txt(375,129,'制造　'+a[3],18,'#934b0d','start',700)
 s+=txt(51,201,'继续放行所需证据',16,'#234c4b','start',700)
 wrap(a[4],29).forEach((line,j)=>s+=txt(51,240+30*j,line,19))
 s+=txt(51,385,'docs/SIM24/'+a[5]+'.csv',14,'#366360')
 plot('风险与验证条件','不连接真实执行器','下表允许筛选和导出。完整证据随离线评审包保存。',tags(s))
 report('制造审查',[['风险项',data('risks').length],['采购状态','未采购'],['材料实测','待验证'],['制造放行','否']],'软件评审版 · 禁止直接投产','双路供电许可、止跌执行件、破断与折弯寿命、散热、刀路和采购条件仍须逐项复核。',true)
 rows(['制造风险','实物适配条件','版本沿革','外部锁存链'][i],['risks','interfaces','revisions','power-faults'][i])
}
let recoverySim=new Recovery24()
function recovery(){
 const q=recoverySim,p=q.pwr,live=q.route!=='断开',lock=p.stage==='lock',on=p.command.enable
 const hot='#ae471d',safe='#00665c',dim='#557375'
 $('authorize').disabled=p.stage!=='off'
 $('failurePower').disabled=lock
 $('interrupt').disabled=!on
 $('wait14').disabled=$('acknowledge').disabled=!lock
 $('disconnect').disabled=!lock||q.isolated
 let g=txt(49,49,'电池路径与触点回读',21,'#183d44','start',700)+txt(671,48,q.isolated?'电池已隔离':!q.battery?'电池失联':'电池已接入',15,q.battery?hot:dim,'end')
 const drawLine=(a,b,c,d,v)=>'<path d="M'+a+' '+b+' L'+c+' '+d+'" stroke="'+(v?hot:'#95aeaf')+'" stroke-width="3" fill="none"/>'
 const up=q.battery&&q.actual.K0
 g+=rect(49,119,106,56,q.battery?'#ffead7':'#dbe6e4')+txt(102,153,q.battery?'12.6 V':'已断开',17,q.battery?hot:dim,'middle',700)
 g+=drawLine(155,147,210,147,q.battery)+drawLine(266,147,327,147,up)+drawLine(327,100,327,194,up)
 for(const [k,x,y] of [['K0',210,147],['K1',389,100],['Kp',389,194]]){
    const closed=q.actual[k],weld=q.weld.includes(k)
    if(k!=='K0')g+=drawLine(327,y,x,y,up)+drawLine(x+56,y,508,y,live)
    g+=drawLine(x,y,x+56,y-(closed?0:22),closed&&(k==='K0'?q.battery:up))
    for(const u of [x,x+56])g+='<circle cx="'+u+'" cy="'+y+'" r="5" fill="'+(weld?hot:dim)+'"/>'
    g+=txt(x+28,y+26,k+'  '+(weld?'粘连':closed?'闭合':'断开'),14,weld?hot:dim,'middle',700)
 }
 g+=drawLine(508,100,508,194,live)+drawLine(508,147,556,147,live)
 g+=txt(482,182,'10 Ω',13,dim,'middle')
 g+=rect(556,119,115,56,q.volts>=1?'#ffead7':'#d4eae3')+txt(613,153,fmt(q.volts,2)+' V',17,q.volts>=1?hot:safe,'middle',700)
 g+=rect(49,248,622,63,lock?'#f8e6d5':'#d9ede7')+txt(71,287,p.state+'    /    '+(p.err||q.last),19,lock?hot:safe,'start',700)
 g+=txt(49,350,'动作许可    '+(q.motion?'已给出':'已撤销'),16,dim)+txt(273,350,'电池路径    '+q.route,16,live?hot:dim)+txt(672,350,'残压条件    '+(q.volts<1?'低于 1 V':'未满足'),16,q.volts>=1?hot:dim,'end')
 g+=txt(50,387,'仿真时钟    '+fmt(q.ms/1000,3)+' s        /        最近操作    '+q.last,14,dim)
 plot('供电与机械臂联合演练','1 ms 电源模型　·　20 ms 动作模型','仅供软件复核。14 秒快进只用于观察电压变化。实际设备必须独立隔离并确认无电。',tags(g))
 const hint=on?'选择故障并注入，比较动作许可和电池路径。':lock?live?'许可已撤销，电池仍有通路。可先快进观察，再模拟隔离排故。':!q.isolated?'路径已断，仍要模拟隔离排故。':q.volts>=1?'还有残压，可先试着请求复位，再快进查看变化。':'请求复位后应保持静止。重启需要新授权。':'授权转肩后再注入故障。新建演练会清空本次记录。'
 report('供电故障恢复',[['母线电压',fmt(q.volts,3),'V'],['左肩位置',fmt(q.arms[0].angle,3),'°'],['触点粘连',q.weld.length,'个'],['驱动许可',on?'允许':'撤销']],q.last,hint,lock)
 rows('本轮操作与事件','exercise',q.log.slice().reverse(),null,recordHeader)
}
const pages={elastic:()=>inspectD({data,rows,report,plot,fmt,sel}),assembly,strength,fall,gauge,magnet,guard,recovery,wear,fit,power,board,track,orders,energy,cost,review}
function refresh(changed=''){
 if(current==='elastic'){
   const i=+sel('brPanel')
   if(changed==='brPanel'){
     history.replaceState(null,'','#'+Object.keys(inspectLinks)[i])
     $('brTable').value='0'
   }
   if(changed.startsWith('br'))$('search').value=''
   $('brSource').closest('label').hidden=i!==8||+sel('brTable')!==0
   $('brSupplier').closest('label').hidden=i!==6||+sel('brTable')!==0
   const names=[['27 组边界','独立积分复核','瞬态限值'],['阻尼分组','曲线采样','极值检查'],['轴系扭转','摇臂窗口','销键承载'],['18 条配组','尺寸输入','支承垫'],['循环换算','永久压痕','疲劳假设'],['重量分布','七组上限','零件各族'],['29 条渠道及对照','6 种成本情景','61 项整机预算'],['96 单回放','偏角拒抓','间距扣减'],
     ['15 种在华渠道','型号与排除','整机预算'],['载荷与时限','135 个反例','最差参数搜索'],['空程分解','长圆孔热胀','温差与齿隙'],
     ['限力位置','扭矩选配','阻尼扰动'],['同单计时','插值间距','倾角对照'],['27 种电池条件','8 小时热负荷','左右线圈'],['分臂复查','20 万单投影','时程统计'],...themesP3.map(q=>q[3])]
   if(!data("BR/damper/p3-summary").length)for(const idx of [23,24,25])names[idx]=names[idx+4]
   $('brFault').closest('label').hidden=i!==26
   for(const [idx,item] of [...$('brTable').options].entries())item.textContent=names[i][idx]
   $('brCase').closest('label').hidden=i!==0
   for(const id of ['brTrace','brCurve'])$(id).closest('label').hidden=i!==1
 }
 if(current==='gauge'){
  const preset=+sel('gPreset')
  if((!changed||changed==='gPreset')&&preset>=0){
   const values=data('W35-gauge')[preset].slice(1,9).map(Number)
   for(const [j,[id,,,,,,scale]] of gaugeInputs.entries())$('g_'+id).value=values[j]/scale
   $('gk').value=String(values[7])
   $('skewWear').value=data('W35-gauge')[preset][20]
  }else if(changed==='gk'||changed==='skewWear'||changed.startsWith('g_'))$('gPreset').value='-1'
  for(const el of document.querySelectorAll('[type=range]'))$(el.id+'Out').textContent=el.value+' '+el.dataset.unit
  if(changed==='gView')$('search').value=''
 }
 if(current==='assembly'){
  const part=+sel('part')
  if(changed==='part'||changed==='brMode'){
   for(const [key,v]of Object.entries({release:0,arm:0,slide:0,opening:100,explode:0,headPan:0,headTilt:0}))$(key).value=v
   $('subject').value=part===11?'5':'0'
   if(changed==='part')$('brMode').value='0'
   history.replaceState(null,'','#'+(part===13?Object.keys(cadLinks)[+sel('brMode')]:part===12?'loom':'assembly'))
  }
  if(changed==='arm'&&+sel('arm'))$('slide').value=0
  if(changed==='slide'&&+sel('slide'))$('arm').value=0
  for(const id of ['release','cutaway'])$(id).closest('label').hidden=part!==10
  for(const id of ['headPan','headTilt'])$(id).closest('label').hidden=part!==11&&part!==0
  if(['headPan','headTilt'].includes(changed)&&+sel('subject')<5)$('subject').value='5'
  for(const id of ['arm','slide','opening'])$(id).closest('label').hidden=part>=10
  $('subject').closest('label').hidden=part===10||part===12
  $('explode').closest('label').hidden=part===12
  $('loomMode').closest('label').hidden=part!==12
  for(const key of ['loomFocus','loomTable'])$(key).closest('label').hidden=part!==12||+sel('loomMode')>1
  if(changed==='loomMode'&&+sel('loomMode')===1&&sel('loomFocus')==='port')$('loomFocus').value='J13'
  if(sel('loomFocus')==='port'&&changed==='loomFocus')$('loomMode').value='0'
  if(changed==='part'||changed.startsWith('loom'))$('search').value=''
  for(const o of $('subject').options)o.hidden=part!==0&&part!==11&&+o.value>=5
  $('arm').disabled=![0,2,4,7,8].includes(part)
  $('slide').disabled=![0,4,5,6].includes(part)
  $('opening').disabled=![0,4,6].includes(part)
  for(const id of ['brMode','brLog'])$(id).closest('label').hidden=part!==13
  if(part===13){
    const n=+sel('brMode')
    if(['brMode','part'].includes(changed))$('brLog').value=String([0,6,7,4,11,15,18,27,28,29,30,31][n])
    $('subject').closest('label').hidden=true
    for(const [key,visible] of [['arm',[0,1,2,11].includes(n)],['slide',[0,3,4,7,8,9,11].includes(n)],['opening',[0,10,11].includes(n)],['headPan',[0,5,6,11].includes(n)],['headTilt',[0,5,6,11].includes(n)]]){
     $(key).closest('label').hidden=!visible
     $(key).disabled=!visible
    }
    if(changed.startsWith('br'))$('search').value=''
  }else for(const id of ['headPan','headTilt'])$(id).disabled=false
  for(const el of document.querySelectorAll('[type=range]'))$(el.id+'Out').textContent=el.value+' '+el.dataset.unit
 }
 if(current==='board'){
  if(changed==='pinView'&&[2,3].includes(+sel('pinView')))$('boardId').value='control'
  if(changed==='boardId'&&sel('boardId')!=='control'&&[2,3].includes(+sel('pinView')))$('pinView').value='0'
 }
 if(current==='magnet')$('metal').disabled=![0,1,4,5].includes(+sel('magData'))
 if(current==='cost'){
  if(changed==='money'){
   $('search').value=''
   history.replaceState(null,'','#'+linkCost(sel('money')))
  }
  for(const [key,mode]of Object.entries(wireFields))$(key).disabled=$(key).closest('label').hidden=+sel('money')!==mode
  if(changed in wireFields)$('search').value=''
  $('route').disabled=$('route').closest('label').hidden=+sel('money')!==10
  for(const id of ['kitAlt','laserCost','changeCost','targetShow'])$(id).disabled=$(id).closest('label').hidden=+sel('money')!==12
  $('origin').closest('label').hidden=+sel('money')>=10
  $('phase').closest('label').hidden=+sel('money')>=10
  $('origin').disabled=![1,9].includes(+sel('money'))
  $('phase').disabled=![0,7].includes(+sel('money'))
 }
 if(current==='power'){
  const mode=+sel('measure')
  const fields={pre:[2],event:[0,1],studyDetail:[3],devicePack:[4],deviceAmp:[4],filterItem:[5],filterView:[5],backId:[6],failCap:[7],failType:[7],failI:[7],powerParts:[8],powerGroup:[9],...extraFields}
  for(const [id,modes] of Object.entries(fields))$(id).disabled=$(id).closest('label').hidden=!modes.includes(mode)
  if(mode===7&&sel('failType').length===2){$('failI').value='11';$('failI').disabled=true}
  if(mode===13){
    const b=$('secondC')
    for(const o of b.options)o.disabled=o.value===sel('firstC')
    if(b.value===sel('firstC'))b.value='无'
    $('fault2').disabled=b.value==='无'
   }
   if(changed==='measure'){
   $('search').value=''
   history.replaceState(null,'','#'+studyURL(mode))
  }
 }
 if(current==='energy'){
  const heat=[0,2].includes(+sel('thermalTable'))
  $('ambient').disabled=!heat;$('scenario').disabled=heat;$('capacity').disabled=heat
 }
 if(current==='wear'){
  const mode=+sel('care')
  for(const key of ['sideForce','pulses','horizon','swapTable'])$(key).closest('label').hidden=mode!==6
  if(mode===6)$('wearItem').value='C02'
  for(const option of $('wearItem').options)option.disabled=mode===5&&!['W11','C02'].includes(option.value)
  if(mode===5&&!['W11','C02'].includes(sel('wearItem')))$('wearItem').value='W11'
  $('wearItem').disabled=[1,4,6].includes(mode)
  $('factor').disabled=[2,3,4].includes(mode)
 }
 document.querySelector('.workspace').classList.toggle('driveLab',current==='assembly'&&sel('part')==='13')
 showVariants()
 pages[current]()
 if(['fall','gauge'].includes(current))$('note').textContent='旧轴与固定柔度对照。24D 请查“组合防坠”。'+$('note').textContent
 if(['guard','orders','cost','review'].includes(current)&&!$('note').textContent.includes('24D'))$('note').textContent='D24.10 基线，24D 改型单列。'+$('note').textContent
}
const entryPlus={guard:'p3guard',assembly:'p3',fall:'p3fall',strength:'tubefe',fit:'tubefit',wear:'p3life',cost:'p3buy',orders:'p3route',energy:'p3energy'}
const entryD={guard:'logicD',assembly:'br12',fall:'restoreD',strength:'torque',fit:'matchD',wear:'usageD',cost:'buyD',orders:'routeR6',energy:'energyD'}
const screenD=['fall','fall','strength','fit','wear','assembly','cost','orders','cost','fall','fit','fall','orders','energy','wear',...themesP3.map(q=>q[1])]
function navigate(k){history.replaceState(null,'','#'+k);setTab(k)}
let selectedP3=false
function showVariants(){
 const isExtra=current==='elastic',active=isExtra?screenD[+sel('brPanel')]:current
 const currentD=isExtra||active==='guard'&&guardD||(active==='assembly'&&sel('part')==='13')
 const bar=$('variants'),primary=entryD[active]
 if(primary)selectedP3=isExtra?+sel('brPanel')>=15:current==='assembly'&&sel('part')==='13'&&+sel('brMode')>=7
 const alt=selectedP3
 $('pluslinks').hidden=!alt
 $('revision').textContent=alt?'24D-P3':'24D-R6'
 for(const a of document.querySelectorAll('.topnav a[href*="variant="]')){
   const link=new URL(a.href)
   link.searchParams.set('variant',alt?'P3':'R6');a.href=link
 }
 bar.hidden=!primary
 if(primary){
  const mode=alt?'2':String(+!currentD)
  if(bar.dataset.active!==active||bar.dataset.mode!==mode){
   bar.dataset.active=active;bar.dataset.mode=mode
   bar.innerHTML=['P3 试装','24D-R6','D24.10'].map((v,k)=>[v,[2,0,1][k]]).map(([v,i])=>'<button type="button" data-v="'+(i===2?entryPlus[active]:i?active:primary)+'" aria-pressed="'+(mode===String(i))+'">'+v+'</button>').join('')
  }
 }
 if(isExtra){
  $('eyebrow').textContent='SIM 24　 /　 '+$('revision').textContent+'　'+tabs[active]
  for(const el of $('tabs').children)el.setAttribute('aria-current',String(el.dataset.tab===active))
 }
 for(const a of $('jumps').querySelectorAll('a'))a.classList.toggle('selected',a.hash===(location.hash||'#br12'))
}
$('variants').onclick=e=>{const v=e.target.dataset.v;if(v)navigate(v)}
function setTab(k){
 if(!k)k='br12'
 if(k==='t8'||k==='t9')selectedP3=true
 guardD=k==='logicD'
 if(guardD)k='guard'
 gate=dualGates[+guardD];events24=dualEvents[+guardD]
 const ext=Object.hasOwn(inspectLinks,k)?inspectLinks[k]:null
 const dView=Object.hasOwn(cadLinks,k)?cadLinks[k]:null
 if(ext!==null)k=screenD[ext]
 if(dView!==null)k='assembly'
 const powerView=studyLinks[k]
 if(typeof powerView==='number')k='power'
 const cables=k==='loom'
 if(cables)k='assembly'
 const subview=costLinks[k]
 if(typeof subview==='string')k='cost'
 if(!Object.hasOwn(tabs,k))k='assembly'
 current=ext!==null?'elastic':k
 const isCAD=k==='assembly'&&ext===null
 for(const el of $('tabs').children)el.setAttribute('aria-current',String(el.dataset.tab===k))
 $('eyebrow').textContent='SIM 24　 /　 '+String(Object.keys(tabs).indexOf(k)+1).padStart(2,'0')+'　'+tabs[k]
 if(ext!==null)$('eyebrow').textContent='SIM 24　 /　 24D-R6'
 $('controls').innerHTML=controls[current]()
 if(dView!==null){
   $('part').value='13'
   $('brMode').value=String(dView)
   $('brLog').value=String([0,6,7,4,11,15,18,27,28,29,30,31][dView])
 }
 if(ext!==null)$('brPanel').value=String(ext)
 if(cables)$('part').value='12'
 $('jumps').hidden=!['energy','assembly','cost','power','magnet','fall','gauge','orders','review','fit','guard','wear','strength'].includes(k)
 if(k==='power'&&powerView)$('measure').value=String(powerView)
 if(k==='cost'&&subview)$('money').value=subview
 $('search').value=''
 $('plot').hidden=isCAD
 $('cad').hidden=$('hud').hidden=$('homeView').hidden=!isCAD
 if(k==='recovery'){
  for(const [id,key] of Object.entries({authorize:'start',interrupt:'interrupt',disconnect:'service',acknowledge:'acknowledge',wait14:'wait'})){
   $(id).onclick=()=>{recoverySim[key](sel('failurePower'));recovery()}
  }
  $('repeat').onclick=()=>{recoverySim=new Recovery24();$('search').value='';recovery()}
 }
 if(current==='guard'){
  $('inject').onclick=inject
  $('reset').onclick=()=>{
   gate.io={...(guardD?new FixtureD():new Guard24()).io}
   const ok=gate.reset();events24.push(['人工复位',ok?'已复位，等待授权':'拒绝复位',0,0]);guard()
  }
 }
 refresh()
}
$('homeView').onclick=()=>viewer.reset()
$('controls').oninput=e=>refresh(e.target.id)
$('tabs').innerHTML=Object.entries(tabs).map(([k,t])=>`<button data-tab="${k}" type="button">${t}</button>`).join('')
$('tabs').onclick=e=>{
 const k=e.target.dataset.tab
 if(k)navigate((selectedP3?entryPlus:entryD)[k]||k)
}
$('version').textContent=d.release?'软件评审版':'回放进行中 · 阶段数据'
window.onhashchange=()=>setTab(location.hash.slice(1))
if(new URLSearchParams(location.search).has('cpu')){
 for(const a of document.querySelectorAll('header a[href*="24.html"]')){const u=new URL(a.href);u.searchParams.set('cpu','1');a.href=u}
}
setTab(location.hash.slice(1))

// In a local preview, show only complete records from this very replay.
// The immutable offline release deliberately ignores progress files.
if(!d.release&&d.snapshotSource&&/^https?:$/.test(location.protocol)){
 const syncProgress=async()=>{
  if(document.hidden||location.hash!=='#pickup')return
  try{
   const res=await fetch('./sim24/progress31.mjs',{cache:'no-store'})
   if(!res.ok)return
   const {sources,rows}=JSON.parse((await res.text()).replace(/^export default /,'')),k='BR/damper/p31-snapshot',old=d[k].slice(1)
   if(sources!==d.snapshotSource||!Array.isArray(rows)||rows.length<=old.length||rows.length>99)return
   if(!rows.every(q=>Array.isArray(q)&&q.length===12&&q.every(x=>typeof x==='string'||Number.isFinite(x))))return
   const map=new Map(rows.map(q=>[q[0]+'/'+q[1],q.map(String)]))
   if(map.size!==rows.length||old.some(q=>JSON.stringify(map.get(q[0]+'/'+q[1]))!==JSON.stringify(q)))return
   d[k]=[d[k][0],...map.values()]
   if(location.hash==='#pickup'&&$('brPanel')?.value==='27'&&sel('brTable')==='0')refresh()
  }catch{ /* Retain the verified static snapshot when the monitor is offline. */ }
 }
 syncProgress()
 setInterval(syncProgress,15000)
 window.addEventListener('hashchange',syncProgress)
}