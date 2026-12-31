import {themesP3,showPlus} from './panelsPlus24.mjs'
import {faultsP3} from './faultsP3.mjs'
import {bars,chart,tags,txt,rect,esc} from './chart24.mjs'
export const driveAngles=['24D-R6 整机','肩轴与制动器','双窗摇臂与托座','单向放绳机构','剖开外壳看齿轮','轻量头壳与轴套','可选的头壳加强筋',...["J · 铜套与原耳","P2 · 双支承座","P2 · 限矩器剖开","P3 · 轻量夹爪","P3 · 650 mm 整机"]]
export const cadLinks={br12:0,shoulder:1,seat:2,drum:3,gears:4,skin:5,ribs:6,journal:7,p2:8,limiter:9,gripP3:10,p3:11}
const key='BR/damper/'
export const fieldsD=[
 ['整机称重','r6-weigh'],['变更零件','r6-diff'],['全机质量明细','r6-inventory'],['装配检查','r6-contact'],['座与支架碰撞对照','counter'],
 ['固定线束余距','r6-wire'],['肩轴扭转','/twist'],['摇臂窗口','/windows'],['托座三维有限元','/rest/seat'],['弹性垫选配','/pad'],
 ['传动校核','/drive'],['齿轮参数','r6-gears'],['支架与轴孔','/fit'],['原厂点值对照','rating'],['角度与重心','r6-cg'],
 ['屏面与壳体','panels'],['装配对照','visual'],['国内供货','market'],['肋片比较','ribs'],['肋片装配','diaphragms'],['61 项预算','budget'],['预算差异','extras'],['齿面间距','r6-home'],['调距选配','r6-chain'],['每臂载荷','r6-moments'],['24D 结构基准','loads'],['24D 变动对照','contact'],
 ...[["支承漂移","runout"],["支承座与外段","bridge-mount"],["限矩器空程","otl-play"],["导杆三维应力","tube-3d-max"],["P3 七组上限","tube-weigh"],["P3 装配复算","tube-pose"],["P3 变更件","tube-mount"],["P3 重心条件","tube-cg"],["P3 导杆配磨","tube-block-max"],["P3 电机选择","tube-motor"],["P3 新增渠道","tube-supply"],["P3 全部实例","tube-inventory"],["P3 轴承标价","tube-stock"],["P3 预算","tube-budget"]]
]
export const dControls=toggle=>toggle('brMode','观察位置',driveAngles)+toggle('brLog','下方明细',fieldsD.map(q=>q[0]))
const real=k=>k.startsWith('/')?'BR'+k:key+k
export function assemblyD(ctx,renderer){
 const {data,rows,report,plot,fmt,sel}=ctx
 const i=+sel('brMode'),a=+sel('arm'),w=+sel('slide')
 const on=+sel('explode')>0,Q=k=>data(real(k))
 const mass=Q('r6-mass')[0],layers=Q('r6-contact'),clear=Q('counter').filter(q=>q[0]==='移孔'),T=Q('/twist')
 const st=Q('/rest/seat').filter(q=>q[1]==='1.2'),gear=Q('r6-gears')[2]
 const g=Q('dynamic-summary').slice(1)
 const total=(z,j)=>z.reduce((v,r)=>v+(+r[j]),0)
 const ext=(z,j,fn=Math.max)=>fn(...z.map(r=>+r[j]))
 const rib=Q('ribs').find(x=>x[0]==='8'&&x[1]==='18'&&x[2]==='27.377778'&&x[3]==='104.4'&&Number(x[4])===2&&+x[5]===1330)
 const list=[
  ['小砾 · 24D-R6 数字样机',[['含电池',fmt(mass[2],3),'kg'],['带物 150 g',fmt(Q('r6-mass')[2][2],3),'kg'],['含走线',544,'实体'],['空载 P95',fmt(mass[7],3),'kg']],
   '650 mm　·　轻量头壳 / 双窗臂 / 单向阻尼',
   '房间已采用 R6 限速和选配几何，保留 24D 的质量参数。切换位置查看托座、开槽肩轴和齿轮。限力结构与锚端为性能要求，未定型。'],
  ['S04-G · 空心肩轴',[['轴径',11.99,'mm'],['通孔',6,'mm'],['中段扭柔度',fmt(T.at(-4)[4],3),'mrad/Nm'],['轴承',4,'件']],
   '61901 与 6901 同尺寸候选　·　禁止混装旧件',
   '开槽轴与键、承座、轴承和压盖须成套更换。肩动限制 0.35°/s。制动器按参考轮廓，安装图与动态额定值未定。'],
  ['RS1 · 可换支承垫',[['无载间隙',.04,'mm'],['试算载荷',650,'N'],['座体峰值',fmt(ext(st,12),1),'MPa'],['双窗增重',19.69,'g']],
   a?'离座姿态，禁止伸腕':'先双肩坐实，再允许单腕操作',
   '展示内侧摇臂，外片隐藏。座体按两孔固定及全背贴合计算。压垫、局部挠曲、回弹及预扭矩需要组合验证。'],
  ['D03 · 单向阻尼',[['24D 增重',fmt(total(Q('loads').filter(q=>+q[2]!==0),5),1),'g'],['移孔余距',fmt(ext(clear,4,Math.min),1),'mm'],['角点峰速',fmt(ext(Q('r6'),5)*.8*60/(2*Math.PI*7.8),2),'rpm'],['原抽样',total(g,1),'组']],
   '转动伸腕滑块，观察安全鼓与输出齿轮',
   'TOK TD62 是询价候选。模型要求阻尼限力，原厂 30 rpm 的点值未覆盖故障转速，内置离合与径向承载仍待验证。'],
  ['D01 / D02 · 齿轮副',[['伸腕',w,'mm'],['名义中心距',gear[0],'mm'],['重合度',fmt(gear[5],3)],['齿数比','12 ∶ 15']],
   '浅橙齿轮反向转动，减速比按 0.8 折算',
   'R6 调距 0.042 mm、齿宽 3.50 mm。横销与 W37 成组配磨，W32 / W41 开径向长圆孔。齿根圆角、回卷阻力和冲击寿命未核。'],
  ['H05 · 轻量化头壳',[['壳体',91.14,'g'],['显示窗',25.05,'g'],['薄壁',.8,'mm'],['合计减重',199.7,'g']],
   '两侧轴套定位　·　保留摄像头与原外廓',
   '含 8 g 零散连接预留。显示面板、胶层和轴向保持仍需核对。薄板计算只覆盖规定跨度，未计跌落和敲击。'],
  ['HL3 · 头壳内肋选项',[['片数',8,'片'],['肋深',18,'mm'],['增重',fmt(rib[11],2),'g'],['挠度',fmt(rib[8],3),'mm']],
   '2 N 局部按压　·　仅显示内肋和轴套',
   '35 种布置，420 组工况。按简支蒙皮和单肋估算，较低模量 1,330 MPa。未验证胶接、维护空间和冲击。此选项未计入 24D 主账和全屋回放。'],
   ['J · 可换铜套',[['衬套',4,'件'],['外径',7,'mm'],['支承宽',2.8,'mm'],['配磨漂移',4.83,'µm']],
    '原耳板扩孔，支承靠两端铜套定位','原耳孔侧隙使齿距漂移超出目标。配磨状态只作试算，压装收缩、侧倾和磨后间隙仍须核验。'],
   ['P2 · 独立支承',[['轴承外径',21,'mm'],['装配件',564,'实体'],['带物',fmt(Q('bridge-envelope')[0][5]/1000,3),'kg'],['分组上限超',39,'g']],
    '支座与阻尼器沿卷筒轴向排布','实际轴承径向游隙、密封阻力未定。试装把小轮支承从长悬伸轴移到独立座，安全鼓的机械止跌路径保留。'],
   ['P2 · 限矩器与传力爪',[['限矩器孔径',6,'mm'],['原厂标称',49,'mN·m'],['选配空程',fmt(Q('otl-play')[4][9],3),'mm'],['磨后对照',fmt(Q('otl-play')[5][9],3),'mm']],
    '拉动分解滑块，检查轴承与铜套','剖去壳体、耳板和外罩。橙色件按欧利晶 OTLP6-500A 外部轮廓试装，内部结构和滑摩转矩待核。'],
   ['P3 · 可换管状导杆',[['开度',sel('opening'),'mm'],['直径',5,'mm'],['壁厚',.8,'mm'],['减重',fmt((Q('bridge-envelope')[0][4]-Q('tube-envelope')[0][4]),1),'g']],
    '一孔定位、一孔补偿，盲孔限制轴向窜动','每侧两根 185.5 mm 管导杆，共四根。配磨、端板与滑块共同计重。转动模型观察中座，漏装会增大挠度。'],
   ['小砾 · P3 试装',[['含电池',fmt(Q('tube-mass')[0][2],3),'kg'],['额载',150,'g'],['含走线',564,'实体'],['称重余量',15,'g']],
    '650 mm　·　独立支承与管状导杆','P3 按额定 83 rpm 档的夹爪电机设计，房间按 60 rpm 仿真。尚需复核选配精度、空程、密封力矩及指垫摩擦。']
 ]
 const [title,metrics,message,note]=list[i]
 const tag=i>=10?'24D-P3':i>=8?'24D-P2':i===7?'24D-J':'24D-R6'
 plot(driveAngles[i],renderer+'　·　'+tag,on?'零件按观察方向分开显示，回到 0% 检查装配位置。':'装配检查覆盖 '+layers.length+' 个离散姿态。传动齿形单独复核，线束在 L20 页显示。',null)
 report(title,metrics,on?'分解视图 · 尺寸按装配状态':message,note,i===3)
 const [caption,k]=fieldsD[+sel('brLog')]
 rows(tag+'　·　'+caption,real(k))
}

export const inspectLinks={elastic:0,impact:1,torque:2,matchD:3,drumlife:4,weightD:5,buyD:6,routeD:7,vendorD:8,restoreD:9,playD:10,clampD:11,routeR6:12,energyD:13,usageD:14,...Object.fromEntries(themesP3.map(([key],n)=>[key,15+n]))}
const panels=['下落能量与托座','失电瞬态曲线','肩轴柔度与摇臂','装配及配组','磨损和复查','重量波动','国内供货核价','24D 全屋对照','轴承与境内仓','R6 防坠复核','R6 绳路空程','限矩器选型','R6 全屋配送','R6 电耗温升','R6 分臂复查',...themesP3.map(q=>q[2])]
export const inspectControls=(toggle,opt,table)=>toggle('brPanel','验证主题',panels)+
  toggle('brCase','能量情景',table(key+'cases').map(q=>q[0]))+
  toggle('brTrace','曲线量',['单指需求','竖向下落','总绳力','托垫反力','相对速度','挠曲'])+
  toggle('brCurve','比较',['无阻尼与中位','全部四条','三档阻尼'])+
  toggle('brTable','记录',['本页数据','交叉检查','补充明细'])+
  toggle('brSource','轴承记录',['全部型号','肩轴 12×24×6','辅助 8×16×5','原页明确标注进口产地'])+
  toggle('brSupplier','筛选型号与渠道',['全部记录','国产优先与国内定制','国外品牌 · 国内可查（含对照）','需询价','有参考价','排除与技术资料'])+
  toggle('brFault','模拟条件',faultsP3.map(v=>v[0]))
export function inspectD({data,rows,report,plot,fmt,sel}){
 const i=+sel('brPanel'),j=+sel('brTable')
 const q=s=>data(real(s)),render=(name,arr,mask=null)=>rows(name,real(arr[j]),q(arr[j]),j===0?mask:null)
 const max=(z,k)=>Math.max(...z.map(r=>+r[k])),min=(z,k)=>Math.min(...z.map(r=>+r[k])),sum=(z,k)=>z.reduce((t,r)=>t+Number(r[k]),0)
 const N=(x,d=2)=>x===''?'—':fmt(x,d)
 const lines=q('cases'),stats=q('dynamic-summary'),f=stats.slice(1),title=panels[i]
 if(i>=15)return showPlus({q,render,plot,report,title,i,j,sel,rows,N,max,min,sum})
 if(i===0){
  const n=+sel('brCase'),a=lines[n],ok=a[12]==='条件内',failed=a[1]===''
  const z=[...new Set([n,0,1,3,4,6,18])].filter(k=>lines[k][1]!==''),u=a[0]
  plot('指端下落上界','24D　·　150 g 设计档',
   '虚线为 10 mm。数字是按给定储能和柔度计算的预算。时窗、握持、支承或反馈不成立时，不用下落数字判定安全。',
   bars(z.map(k=>[lines[k][0]+(n===k?'　· 当前':''),+lines[k][1],fmt(lines[k][1],3)]),'mm',10))
  report(u,[['上界',failed?'不成立':N(a[1],3),failed?'':'mm'],['行程余量',failed?'—':N(10-a[1],3),failed?'':'mm'],['传动需求',N(a[2],3),'Nm'],['支承反力',N(a[3],1),'N']],
   ok?'只在给定条件内 · 不发实机许可':'拒绝 · '+a[12],
   '腕部动作要求双肩坐实，转肩前须完全收腕。全失主动助力时，计算不计蜗杆自锁和独立制动器收益。托座或常压片失效需另判。',!ok)
  render(title,['cases','quadrature','screen'],[0,1,2,3,4,7,8,9,10,11,12])
 }else if(i===1){
  const idx=+sel('brTrace'),m=+sel('brCurve'),[col,unit,level]=[[10,'单指需求 / N',5],[2,'下移 / mm',10],[8,'绳力 / N',20.205],[7,'托座 / N'],[4,'相对速度 / mm/s',200],[5,'弯曲 / mm']][idx]
  const trunk=q('dynamic-trace')
  const series=['无阻尼','低限','中位','高限'].flatMap((n,k)=>{
   if(m===0&&![0,2].includes(k)||m===2&&!k)return []
   return [[['阻尼丧失','75 N·s/m','95 N·s/m','115 N·s/m'][k],trunk.filter(z=>z[0]===n).map(z=>[+z[1],col===8?+z[8]+Math.abs(z[9]):+z[col]])]]
  })
  plot('失电后 120 毫秒','24D　·　150 g　/　腕长 218 mm',
   '曲线选用一组相同初值，右侧汇总所有工况。入槽未满足时，后段曲线只是强行接住的反例。加速度按联动计算，不以重力常数代替。',chart(series,{xu:'时间 / ms',yu:unit,level}))
  report('放绳阻尼与止跌',[['带阻尼',sum(f,1),'组'],['无阻尼拒绝',stats[0][2]+' / '+stats[0][1]],['单指峰值',N(max(f,9),3),'N'],['最大离座',N(max(f,15)*1000,1),'µm']],
   '旧抽样留档 · 扩展角点发现 135 组超限',
   '请查看“R6 防坠复核”。此处仅展示原试验，另抽 '+q('extremes').length+' 项极值，6,144 个独立分层样本仍属软件试验。',true)
  render(title,['dynamic-summary','dynamic-trace','extremes'])
 }else if(i===2){
  const z=q('/twist'),m=z.filter(q=>q[1]==='键中'),a=q('/windows').filter(q=>q[3]==='0.85')
  plot('轴系扭转对照','键中心跨距 45 mm　·　P2',
   '相同 3.222 Nm 载荷，只比较肩轴扭角。旧整条路径的固定假设为 1.4 mrad，原轴自身已超过该值。整套传动仍须测量。',
   bars(m.map(q=>[q[0],q[5],N(q[5],3)]),'mrad',1.4))
  report('双窗摇臂与开槽轴',[['旧轴扭角',N(m[0][5],3),'mrad'],['新轴扭角',N(m.at(-1)[5],3),'mrad'],['原孔局部峰',N(a[0][7],1),'MPa'],['双窗峰值',N(a[1][7],1),'MPa']],
   '原长孔与旧轴不沿用','旧方案只留作对照。托点静载 650 N，平面应力结果未含螺栓滑移、侧向弯曲和尖角实际接触。')
  render(title,['/twist','/windows','/drive'])
 }else if(i===3){
  const z=q('/fit'),a=z.filter(q=>q[2]==='散装'),b=z.filter(q=>q[2]==='选配'),good=b.filter(q=>q.at(-1)==='条件内')
  plot('散装公差越界','每条独立模拟 10 万组',
   '仅列散装时越界样本较多的八项。相同尺寸链的角点是判据，均匀抽样百分比只用于比较敏感度。',
   bars(a.slice().sort((x,y)=>y[11]-x[11]).slice(0,8).map(r=>[r[0]+'　'+r[1],r[11]/1000]),'%'))
  report('新增公差链',[['最差角点',sum(z,5)],['散装越界',a.filter(q=>q.at(-1)!=='条件内').length,'条'],['选配条件内',good.length+' / '+b.length],['垫层组合',q('/pad').length]],
   '定位销与传力键按实测配磨','应力、垫层回弹和综合回差要一起验收。单个零件合格并不能证明总成可用。',true)
  render(title,['/fit','/fit-input','/pad'])
 }else if(i===4){
  const z=q('life'),a=z.filter(r=>r[2]==='7.8'&&r[3]==='1'),u=q('/set'),t=q('/fatigue')
  plot('阻尼器循环换算','单臂全程　·　卷绕半径 7.8 mm',
   '按目录口径，正反各一整转计一次。使用条件与目录试验不同，三成和七成节点为软件安排的复查点。',
   bars(a.map(r=>[r[0]+'　·　循环折算 ×'+r[4],r[6]]),'单'))
  report('连续配送与耐久',[['最早等效值',min(a,6),'单'],['三成观察',min(a,7),'单'],['压痕超界',u.filter(q=>q.at(-1)==='重选').length+' / '+u.length],['需复核疲劳',t.filter(q=>q.at(-1)==='复核疲劳').length+' / '+t.length]],
   '按实测行程、扭矩和磨耗提前停用','未获得指定温度下的黏度曲线和寿命分布。原有导带及锁舌保养要求仍然有效。',true)
  render(title,['life','/set','/fatigue'])
 }else if(i===5){
  const z=q('r6-mass'),r=q('/mass')[0],a=z[0],grams=sum(q('r6-weigh'),2)
  plot('超出 12.5 kg 的重量情景','每组 100,000 次',
   '同一零件族的质量完全相关，不同族独立抽样。加入采购实重前，只能做重量敏感度比较。',
   bars([['原版空载',data('mass-study')[0][8]/1000],['加零位托座',r[8]/1000],...z.map(q=>['R6　'+q[0],q[8]/1000])],'%'))
  report('重量余量',[['空载',N(a[2],3),'kg'],['带物',N(z[2][2],3),'kg'],['空载 P95',N(a[7],3),'kg'],['分组上限',grams,'g']],
   '实称分组收口后仍需整机复秤','显示窗、薄壁和阻尼器附件含估重。七组上限与 150 g 载荷合计 '+(grams+150)+' 克，不能拿名义值承诺量产。',true)
  render(title,['r6-mass','r6-weigh','r6-families'])
 }else if(i===6){
  const z=q('market'),a=q('cost'),b=a[0]
  plot('国内采购费用对照','人民币　·　只查价',
   '从原预算扣除重叠项目，增量定制和起订差额另列。型号后缀、交期、分装和产地以实际供货凭据为准。',
   bars(a.slice(0,6).map(q=>[q[0],q[2],N(q[2])]),'元'))
  report('中国境内渠道',[['备查记录',z.length],['改型中位',N(b[2]),'元'],['低位',N(b[1]),'元'],['较原中位增减',N(b[11]),'元']],
   '国外品牌可走国内渠道 · 未下单','功能性能优先，不设总价上限。阻尼器、制动器和精配加工未取得完整报价。原版 6900 与 24D 肩轴不配套。',true)
  if(!j){
    const match=[()=>true,r=>['国产优先','国内定制'].includes(r[4]),r=>r[4]==='国外品牌',r=>r[6]==='询价',r=>!!r[9],r=>/排除|资料/.test(r[6])][+sel('brSupplier')]
    rows('国内供货核价 · 候选与排除原因',real('market'),z.filter(match))
  }else render(title,['market','cost','budget'])
 }else if(i===8){
  const v=q('landed'),a=v.filter(h=>h[1]==='S03'),z=v.filter(h=>h[1]!=='S03')
  const h=a.find(v=>v[2].startsWith('HRB')),n=a.find(v=>v[2].startsWith('NTN'))
  const picks=(+sel('brSource')===1?a:+sel('brSource')===2?z:+sel('brSource')===3?v.filter(r=>['日本','泰国'].includes(r[5])):v)
  plot('轴承 · 国内渠道备选','元 / 单台用量　·　'+h[0]+' 页面记录',
    '主轴每机 4 件，小轴承 8 件。仓库位置与页面产地分别列出。密封、游隙、负载、真伪和起订量需复核。下方可打开原始渠道页。',
    bars(picks.slice().sort((a,b)=>a[9]-b[9]).slice(0,8).map(r=>[r[2],+r[9],N(r[9])]),'元'))
  report('境内采购与产地',[['备查型号',v.length,'种'],['网页列产地',v.filter(r=>r[5]!=='该页未列').length,'种'],['HRB 四件',N(h[9]),'元'],['换 NTN 加',N(n[10]),'元']],
    '允许进口 · 只列境内可查渠道','此处是页面快照。中国仓不等于中国制造，价格和库存需另行确认。部分型号只适合尺寸对照。每次只修改一项预算。',true)
  if(j===0)rows('在国内查询型号 / '+picks.length+' 条',real('landed'),picks)
  else render(title,['landed','market','budget'])
 }else if(i===9){
  const v=q('r6'),s=q('fix135'),h=q('hunt-r6-trials'),peak=max(h,5)
  plot('断电时单指握持需求','上限 5 N　·　各组的最不利值',
    '原 24D 的 150 g 组合有 135 组超限。只缩短空程仍有 4 组超限。调整锚端后出现 5 个反向入槽反例，再限制收腕速度为 6 mm/s。',
    bars([['24D 失效样本',+s[0][9]],['仅缩短空程',+s[1][9]],['加锚端缓冲',+s[3][9]],['R6 独立角点',max(v,9)],['R6 连续搜索',peak]].map(([t,x])=>[t,x,N(x,3)]),'N',5))
  report('R6 收腕与缓冲',[['角点组合',sum(v,3)],['搜索样本',sum(h,2)],['单指峰值',N(Math.max(peak,max(v,9)),3),'N'],['角点下落',N(max(v,6),3),'mm']],
    '0 / '+(sum(v,3)+sum(h,2))+' 组拒绝 · 未做实物确认','角点按空载、75、90、150 g 及入槽早晚展开。锚端 7～9 N/mm、12～24 N·s/m，绳路总空程 ≤0.14 mm。位移与能量包络分别核对。',true)
  render(title,['r6','fix135','hunt-r6-trials'])
 }else if(i===10){
  const s=q('r6-lost'),a=q('r6-chain'),g=q('r6-gears')[2],raw=a.filter(v=>v[0]==='原规格')
  plot('绳端总空程','0.14 mm 上限　·　含量测余量',
   '配组按 14.148 mm 工作中心距、运行齿隙 0.025～0.050 mm 核算。牌号与孔径不能单独证明达标。温度、回程间隙、离合和磨损须合并实测。',
   bars(s.map(r=>[r[0],+r[13],N(r[13],4)]),'mm',.14))
  report('齿轮与销轴配组',[['散配越界',raw.filter(v=>v.at(-1)==='拒绝').length,'组'],['选配通过',a.filter(v=>v[0]!=='原规格'&&v.at(-1)==='条件内').length,'组'],['理论齿隙',N(g[2],4),'mm'],['分项余量',N(s[3][14]*1000,2),'µm']],
   '最高 0.1372 mm · 热态仍可超限','Ø1.4985 横销与 Ø1.995 传力销按实测选配。卷筒与转盘采用径向长圆孔，热胀后切向空程仍可能越界。',true)
  render(title,['r6-lost','r6-slot','r6-heat'])
 }else if(i===11){
  const c=q('clamp'),z=q('clamp-pair'),a=q('cap-test'),p=c[0],f=z.filter(r=>r.at(-1)!=='拒绝')
  plot('限力与两端效率','安全绳 6.6～7.4 N　·　试算窗口',
   '鼓半径 7.8～8.2 mm。装在阻尼轴且效率低至 0.90 时上下限倒置。优先验证卷筒侧限矩，并保持止跌传力独立。',
   bars([['小轮前 · 下限',+p[7]],['小轮前 · 上限',+p[8]],['阻尼轴 · 下限',+c[3][7]],['阻尼轴 · 上限',+c[3][8]]],'mN·m'))
  report('限矩与阻尼曲线',[['小轮前下限',N(p[7]),'mN·m'],['上限',N(p[8]),'mN·m'],['配组假设',f.length+' / '+z.length],['敏感性',sum(a,2),'组']],
   '尚缺集成限力结构和热态证据','TD62 仅作接口候选。配组试算不能代替限矩器、卷筒或锚头试验。原厂额定点、系统限力和故障峰速是不同指标。',true)
  render(title,['clamp','clamp-pair','cap-test'])
 }else if(i===12){
  const a=q('r6-orders'),t=q('r6-summary').at(-1),f=q('fixed260').at(-1)
  if(!t){plot('R6 限速配送','回放中','已留存不补时的 260 s 失败对照。',tags(''));report('重新计时',[],'等待完整日志','原版测试入口保留。');rows('固定时限对照',key+'fixed260');return}
  plot('跨房间配送逐单用时','相同的 96 条语音授权文本　·　秒',
   '虚线为原 260 秒上限。按已完成的收腕行程补时，每次授权少于 307 秒。停滞 1 秒锁停。首批对照第 3 单在 '+f[3]+' 秒停车。',
   chart([['24D',q('r6-time').map((r,i)=>[i+1,+r[3]])],['R6',a.map((r,i)=>[i+1,+r[4]])]],{xu:'任务序号',yu:'时间 / s',level:260}))
  report('R6 实际轨迹回放',[['成功',t[1]+' / 96'],['最窄下界',N(t[14],2),'mm'],['P95 落点',N(t[12],2),'mm'],['耗时增加',N(t[7],1),'%']],
    t[2]+' 杯 / '+t[3]+' 盒　·　'+t[11]+' 次礼让　·　'+N(t[9],2)+' 秒最小时限余量','保留 24D 仿真质量，比 R6 零件账高 0.286 g。每 20 ms 检查墙体、行人和随行物，扣除两帧间的移动余量。落点误差按房间坐标计。')
  render(title,['r6-time','r6-path','r6-yaw'])
 }else if(i===13){
  const a=q('r6-range'),z=q('r6-energy'),t=q('r6-thermal24'),b=a.find(r=>r[0]==='中值假设'&&+r[1]===1&&+r[2]===.11)
  if(!b){plot('R6 电耗','记录中','等候完整运动数据',tags(''));report('计算中',[],'整理占空','温度为模型估值。');rows('故障对照',key+'fixed260');return}
  plot('行驶与升降电耗','容量剩余 100%　/　0.11 Ω',
    '用 12.5 kg 负载上限及各方向的实录行程重放电耗。保留 20% 电量或 10.2 V 联锁，先到先停。未扣除制动能。',
    bars(a.filter(q=>+q[1]===1).map(r=>[r[0]+' '+r[2]+' Ω',+r[6],N(r[6],1)]),'分钟'))
  report('R6 续航与热负荷',[['单次模拟',N(b[6],1),'分钟'],['完成',b[4],'单'],['均功率',N(z.find(r=>r[0]==='中值假设'&&r[1]==='合计')[10]),'W'],['八小时越界',t.filter(r=>r.at(-1)==='需锁停').length+' / '+t.length]],
    '中值假设　·　'+b.at(-1),'室内连续负荷以循环播送任务计算，假设能补充电能。热阻和保持电流均未实测。低电压和高温以更早出现的限制为准。',true)
  render(title,['r6-range','r6-thermal24','r6-coil'])
 }else if(i===14){
  const a=q('r6-service'),u=q('r6-usage')
  if(!a.length){plot('寿命换算','回放中','基于逐侧腕程计算',tags(''));report('回放中',[],'等待左右腕数据','按更早到期的零件复查。');rows('目录换算',key+'life');return}
  const b=a.filter(r=>r[0]==='合计'&&+r[2]===7.8&&+r[3]===.5)
  plot('左右臂独立复查','半径 7.8 mm　/　目录循环取五成',
    '逐单累计两侧实际行程。实测寿命、维护复位与温漂需另行确认，单臂偏用会使另一侧的数据失去代表性。',
    bars(b.flatMap(r=>[[r[1]+'侧 · 首次复查',+r[9]],[r[1]+'侧 · 折算寿命',+r[10]]]),'单'))
  report('按使用量复查',[['左臂使用',b[0][5],'单'],['右臂使用',b[1][5],'单'],['先复查',min(b,9),'单'],['外推',u.at(-1)[0],'单']],
    '20 万单为重复行程换算','按正反各一圈为一个比较循环。实际寿命需要转速、完成角、换向、温升、止挡与冲击试验。20 万单未逐单运行刚体仿真。',true)
  render(title,['r6-service','r6-usage','r6-summary'])
 }else{
  const a=q('nav'),z=q('yaw')
  if(!a.length){plot('等待新日志','24D','原基线独立保留。',tags(''));report('回放中',[],'正在计算','数据待生成。');rows('间距投影',key+'replay');return}
  const y=a.map(r=>+r[8]).sort((a,b)=>a-b)
  plot('跨房配送逐单落点','24D　·　独立重跑',
   '每个点是一单，四组连续回放。另设 +8°、−12° 和 +21° 偏转对照，记录见交叉检查。',chart([['杯子',a.flatMap((r,i)=>r[2].includes('杯')?[[i+1,+r[8]]]:[])],['盒子',a.flatMap((r,i)=>r[2].includes('盒')?[[i+1,+r[8]]]:[])]],{xu:'配送序号',yu:'偏差 / mm',mode:'dot'}))
  report('全屋重跑',[['回放',a.length,'单'],['出行接触',sum(a,7)],['最小间距',N(min(a,9)),'mm'],['P95 落点',N(y[Math.ceil(y.length*.95)-1],3),'mm']],
   '仿真授权指令　·　'+N(sum(a,4),1)+' m','刚体房间采用 24D 质量、底盘代理外廓和虚拟联锁。柔性止跌单独计算。日志不代表实体实测。')
  render(title,['nav','yaw','path'])
 }
}

