import {bars,chart,tags} from './chart24.mjs'
import {checkP3} from './faultsP3.mjs'
export const themesP3=[["bearingFit","fit","支承漂移与偏心",["七种结构","槽隙试配","加载挠曲"]],["clutchP","fall","进口限矩器试装",["境内入口","元件假设","附加摩擦"]],["p3fall","fall","P3 全失助力",["五组对照","空程试扫","销槽选择"]],["tubefe","strength","管壁接触与弯曲",["三维应力","接触区明细","二维压环对照"]],["tubefit","fit","夹爪装配公差",["孔轴与温差","压扁上界","中座漏装"]],["tubedrive","strength","夹爪驱动与握持",["四种减速比","夹力选配","夹力明细"]],["p3weight","assembly","P3 整机称重",["构型对比","七组上限","离散估算"]],["p3buy","cost","P3 采购与费用",["国内渠道","组合预算","64 项全账"]],["p3route","orders","P3 全屋配送",["时间与电量","间距下界","偏角拒抓"]],["p3energy","energy","P3 续航与温升",["续航范围","八小时热负荷","左右线圈"]],["p3life","wear","P3 耐久维护",["导孔磨损","阻尼寿命","分臂占空"]],["p3guard","guard","P3 试装联锁",["故障注入","承载试配","管材与游隙"]],["pickup","orders","P3.1 抓取复测",["逐单复测","P3.0 失败对照","旧版放置轨迹"]]]
themesP3.push(['p31power','energy','44 单能耗复核',['续航范围','八小时热负荷','分路线耗能']],['p31wear','wear','44 单磨损复核',['滑孔磨量','计次复检','腕绳与传动']])
themesP3.push(['slip31','orders','盒子沿指滑动',['同阶段对照','旧版原始轨迹','本轮逐单记录']])
export function showPlus({q,render,plot,report,title,i,j,sel,rows,N,max,min,sum}){
 const hist=(rows,u='',threshold)=>bars(rows.map(([name,x,z])=>[name,+x,z||N(x,2)]),u,threshold)
 const box=(text,a,message,note,keys,warn=true)=>{report(text,a,message,note,warn);render(title,keys)}
 if(i===30){
   const a=q('probe-slip'),w=550/22,fmt=v=>N(+v,2)
   const lines=a.map((r,k)=>{
    const y=49+k*54
    return '<text x="21" y="'+(y+16)+'" font-size="15" fill="#23474b">'+r[0]+'</text>'+[3,4].map((n,b)=>{
     const width=Math.max(.5,Math.abs(r[n])*w),v=y+16*b,c=b?'#00786f':'#ad5625'
     return '<rect x="88" y="'+v+'" rx="4" width="'+width+'" height="12" fill="'+c+'"/><text x="'+(96+width)+'" y="'+(v+11)+'" font-size="13" fill="'+c+'">'+fmt(r[n])+'</text>'
    }).join('')
   }).join('')
   plot('第 12 单 · 盒子送到书房','橙色 P3.0　/　绿色 P3.1','条长为沿指偏位绝对值，标签保留方向，单位 mm。取各动作结束帧。松爪以后不再使用随机器人撤退的指间中心来评价落点。',tags(lines))
   box('偏位从哪一步开始',[['旧版提起',fmt(a[1][3]),'mm'],['新版提起',fmt(a[1][4]),'mm'],['旧落点误差',fmt(a[5][7]),'mm'],['新落点误差',fmt(a[5][8]),'mm']],'旧版在提起过程中发生明显滑移','新版同时修改接触摩擦和计时。两条独立路线的物体初态也会积累差异，仍需实物摩擦与夹力试验。',['probe-slip','p30-drop','probe-orders'])
 }else if(i===28){
  const a=q('probe-range'),t=q('probe-thermal24'),b=a.find(v=>v[0]==='中值假设'&&+v[1]===1&&+v[2]===.11)
  plot('44 单样本的续航推算','容量剩余 100%　/　12.5 kg 包络','按 8 + 12 + 12 + 12 单顺序循环。保留 20% 电量，负载跌至 10.2 V 提前停车。结果是能耗外推。',hist(a.filter(x=>+x[1]===1).map(x=>[x[0]+' '+x[2]+' Ω',x[6]]),'分钟'))
  box('44 单电量与温升',[['中值续航',N(b[6],1),'分钟'],['推算完成',b[4],'单'],['均功率',N(q('probe-energy').find(x=>x[0]==='中值假设'&&x[1]==='合计')[10]),'W'],['热超限',t.filter(r=>r.at(-1)==='需锁停').length+' / '+t.length]],b.at(-1),'热模型允许补电。阻力偏高、风路受堵和无节能保持均存在超限。未计 T9。',['probe-range','probe-thermal24','probe-energy'])
 }else if(i===29){
  const a=q('probe-maint'),w=q('probe-wear')
  plot('滑孔直径磨耗的敏感性','44 单循环　/　假设单臂偏用','曲线取前 1000 单，按无维护状态外推。5 µm 预警线另留 1 µm 量测误差。实际卡涩立即停用。',hist(w.filter(x=>+x[1]===1000).map(x=>[x[0],+x[9]]),'µm',5))
  box('44 单磨耗外推',[['中值首检前',a[1][1],'单'],['中值更换前',a[1][2],'单'],['高磨首检前',a[2][1],'单'],['中值更换',a[1][4],'次']], '20 万单包含多次换件','按孔径增量 2 µm 检查、4 µm 换件，保留 5 µm 无维护越界对照。全部使用假设材料参数。',['probe-wear','probe-maint','probe-revs'])
 }else if(i===15){
   const t=q('runout').filter(x=>+x[1]===13.4),j=t[2],g=t.at(-1),a=q('otl-align')
   plot('齿轮中心距的最差偏移','13.4 N　/　目标 ≤ 7 µm','原耳板间隙和悬伸引起的偏移会耗尽齿隙余量。J 增加配磨铜套，P2 用独立轴承托住小齿轮。',hist(t.map(x=>[x[0],x[10]]),'µm',7))
   box('支承与轴心位置',[['原耳',N(t[0][10]),'µm'],['J 配磨',N(j[10]),'µm'],['P2 配磨',N(g[10]),'µm'],['联合试配',a.filter(v=>v.at(-1)==='两项内').length+' / '+a.length]],
     '仅靠减小轴孔差仍可能超限','叠加孔隙、径跳、轴承倾斜、装配与受力变形。R6 在理想中心距下得到的结果附带条件。P2/P3 仍须实测两轴偏心和带载侧隙。',['runout','otl-align','posts'])
 }else if(i===16){
   const s=q('r6-supply'),loss=q('otl-loss'),p=q('otl-test')
   plot('限矩器的初始扭矩','卷筒轴　/　单位 mN·m','图中为各档标称值。R6 原窗口为 54.12 至 57.72 mN·m。OTLP6 按新条件复算，同时保留原窗口的拒绝。',hist(s.map((x,i)=>[['欧利晶 500A','TOK 50W-1','TOK 60W','TOK 70W-1','TOK 40W'][i],x[4]]),'mN·m',54.12))
   box('进口件的中国渠道',[['候选',s.length,'档'],['初始范围','44.1–53.9','mN·m'],['独立角点',sum(p,4)],['附加矩超界',loss.filter(x=>x.at(-1)==='拒绝').length+' / '+loss.length]],
    '未取得温漂、寿命和低速接合曲线','欧利晶上海与 TOK 在华办事处为询价入口。P3 按出厂差、额外 ±3% 和 ±1 mN·m 复算。离合槽、密封阻力与径向承载仍须确认。',['r6-supply','otl-test','otl-loss'])
 }else if(i===17){
   const a=q('tube-compare'),p=a[3],w=a[4]
   plot('突然失电后的握持需求','150 g 上限　/　每指限制 5 N','各构型采用独立质量表。短空程结果为 0.14 mm，末项为 P3 放宽至 0.20 mm 的反例对照。',hist(a.map(x=>[x[0],x[13],N(x[13],3)]),'N',5))
   box('P3 失电捕获',[['角点',p[4]],['搜索',p[5]],['单指峰值',N(p[13],3),'N'],['放宽后余量',N(w[14],3),'N']],
    '0.20 mm 的余量不足，仍取 0.14 mm','每种方案另做保留极值的步长复算。0.20 mm 在动力学样本内未触碰 5 N，加入夹持松弛和测量偏差后出现滑移。保留原先的收腕速度限值。',['tube-compare','tube-gap','tube-slot-max'])
 }else if(i===18){
   const a=q('tube-3d-max'),z=q('tube-3d')
   plot('导杆接触区等效应力','304 管　/　壁厚取 0.72 mm','三维线弹性模型比较 10°、15°、25° 的接触半角。图示 1 至 4 mm 带宽。压力沿管轴扩散，单截面压环对照更严。',chart([10,15,25].map(y=>[y+'°',a.filter(r=>+r[3]===y&&+r[2]===48&&+r[0]===.125).map(t=>[+t[4],+t[10]])]),{xu:'接触带宽 / mm',yu:'等效应力 / MPa',level:130}))
   box('导杆三维有限元',[['算例',z.length],['应力峰值',N(max(a,10),2),'MPa'],['中座完好',N(max(a,6),3),'mm'],['漏装挠曲',N(max(a,8),3),'mm']],
    '单杆全载　·　接触宽度仍需检测','按圆周谐波和轴向、径向单元计算，峰值为滑块附近。130 MPa 为本轮筛查线。椭圆度、焊缝和支承局部接触未建模。',['tube-3d-max','tube-3d','tube-crush'])
 }else if(i===19){
   const a=q('tube-block-max'),m=a[2]
   plot('夹爪孔轴最差组合','每组 '+m[1]+' 个端点组合','细长孔补偿导杆间距误差，端板保留 1 mm 盲孔挡肩。温差、平行差与磨耗共同占用每指 1 mm 的压紧行程。',hist(a.map(x=>[x[0],x[11],N(x[11],3)]),'mm',1))
   box('G03 / G04 配套修整',[['未磨越界',a[0][2]+' / '+a[0][1]],['选配越界',m[2]+' / '+m[1]],['剩余插入',N(m[10],2),'mm'],['磨 10 µm 越界',a[3][2]]],
    '限制在 10–45 ℃ 的试配区间','管径取 4.997 至 5.000 mm，滑孔 5.046 至 5.050 mm。控制孔径磨耗含测量误差不超过 6 µm，不能用普通管坯尺寸代替配磨结果。',['tube-block-max','tube-crush','tube-bend'])
 }else if(i===20){
   const t=q('tube-motor'),a=t.filter(x=>+x[1]===60&&x[3]==='试配'),p=q('tube-pad-max')
   plot('夹爪电机的可用转矩','Tr8×2 双向传动　/　60 rpm','按原厂功率与转速反算并折减。虚线为试配需求。1000 比 1 的转速不足，不列为装机候选。',hist(a.slice(0,3).map(x=>[x[0]+' ∶ 1',x[7]]),'mN·m',+a[1][8]))
   box('G10 与指面摩擦',[['210 比 1 余量',N(a[0][9]),'mN·m'],['298 比 1 余量',N(a[1][9]),'mN·m'],['全程开合单向',a[1][10],'秒'],['握持拒绝',p[1][3]+' / '+p[1][2]]],
    '夹爪按 298 比 1，卷扬仍为 210 比 1','导向摩擦 0.06 至 0.09 仅作选配假设。指面摩擦至少 0.50，传感与超调误差合计 ≤0.18 N。电机目录的单位、热态输出均待确认。',['tube-motor','tube-pad-max','tube-pads'])
 }else if(i===21){
   const t=q('otl-mass').filter(r=>+r[1]===150),s=q('tube-mass')
   plot('分组称重上限加 150 g','含电池　/　整机目标 12.5 kg','每条显示剩余克数。P2 加入独立支承后超过目标，P3 使用管状导杆。所有采购件和线束仍须分组称重。',hist(t.map(x=>[x[0],+x[5]/1000,x[6]+' g 余']),'kg',12.5))
   box('P3 质量复核',[['空载',N(s[0][2],3),'kg'],['载 150 g',N(s[2][2],3),'kg'],['分组上限余',t.at(-1)[6],'g'],['空载 P95',N(s[0][7],4),'kg']],
    s[2][8]+' / 100000 个带载样本超 12.5 kg','样本采用假设的分族相关分布，未代表产线比例。采购件、传感器、胶层及活动线束的余重不能重复使用。',['otl-mass','tube-weigh','tube-mass'])
 }else if(i===22){
   const a=q('tube-cost'),v=q('tube-supply')
   plot('在中国采购的预算','人民币　/　未下单','先核安全、功能和性能，等效时选采购、适配和维护总成本较低者。国产优先，进口件须有中国境内供应渠道。',hist(a.slice(0,4).map(x=>[x[0],x[2]]),'元'))
   box('P3 报价复核',[['按耗工作值',N(a[0][2]),'元'],['增量',N(a[0][6]),'元'],['含整包及起订',N(a[3][2]),'元'],['新增线索',v.length]],
    '总价不设上限　·　仍有未报价项','限矩器和阻尼器共用 E3，两种电机共用第 24 项。SKF 零价只作询价。外置校准工装另核。在华渠道不代表现货、原产地或性能合格。',['tube-supply','tube-cost','tube-budget'])
 }else if(i===23){
   const p=q('p3-summary').at(-1)
   if(!p)return showPlus({q,render,plot,report,title:'抓取复测',i:27,j,sel,rows,N,max,min,sum})
   const g=q('r6-time'),a=q('p3-time')
   plot('同单回放所用时间','夹爪 60 rpm　/　收腕 6 mm/s','P3 和 R6 使用相同的语音授权文本序列，分别运行物理引擎。超出 260 秒只允许按收腕有效行程补时。',chart([[g.length?'R6':'24D',(g.length?g:a).map((x,k)=>[k+1,+x[g.length?4:3]])],['P3',a.map((x,k)=>[k+1,+x[4]])]],{xu:'任务序号',yu:'时间 / s',level:260}))
   box('P3 全屋配送',[['完成',p[1]+' / 96'],['插值净空',N(p[14]),'mm'],['P95 落点',N(p[12]),'mm'],['最少余时',N(p[9]),'s']],
    p[2]+' 杯 / '+p[3]+' 盒　·　'+p[11]+' 次礼让','相机依赖虚拟深度，姿态和握持为房间模型。没有实测接触力或语音识别率。另保留偏转 21° 主动拒抓。',['p3-time','p3-path','p3-yaw'],false)
 }else if(i===24){
   const a=q('p3-range'),t=q('p3-thermal24'),b=a.find(v=>v[0]==='中值假设'&&+v[1]===1&&+v[2]===.11)
   if(!b)return showPlus({q,render,plot,report,title:'44 单能耗',i:28,j,sel,rows,N,max,min,sum})
   plot('P3 连续负荷与电池内阻','容量剩余 100%　/　含转弯与升降','按 12.5 kg 载荷包络，用实际任务记录估算。容量留 20% 与端电压 10.2 V 按先到者停车。',hist(a.filter(x=>+x[1]===1).map(x=>[x[0]+' '+x[2]+' Ω',x[6]]),'分钟'))
   box('P3 电量与温升',[['中值续航',N(b[6],1),'分钟'],['完成',b[4],'单'],['均功率',N(q('p3-energy').find(x=>x[0]==='中值假设'&&x[1]==='合计')[10]),'W'],['温度越界',t.filter(r=>r.at(-1)==='需锁停').length+' / '+t.length]],
     b.at(-1),'八小时按可补电的连续工况。实际热阻、容量、线压降和电机效率需另测。',['p3-range','p3-thermal24','p3-coil'])
 }else if(i===25){
   const a=q('p3-service'),w=q('tube-wear'),v=q('p3-usage')
   if(!w.length||!a.length)return showPlus({q,render,plot,report,title:'44 单磨损',i:29,j,sel,rows,N,max,min,sum})
   const b=a.filter(r=>r[0]==='合计'&&+r[2]===7.8&&+r[3]===.5)
   plot('滑块孔径的磨耗外推','按 96 单行程循环　/　保留测量余量','按单臂最不利偏用，重载只计接触末段。横向偏移、污染和缺油另作敏感性。',hist(w.filter(r=>+r[1]===10000).map(x=>[x[0],+x[9],N(x[9],2)]),'µm',5))
   box('P3 维护与复检',[['腕部首检',min(b,9),'单'],['磨耗限制',6,'µm'],['量测余量',1,'µm'],['循环投影',v.at(-1)[0],'单']],
     '到期以磨量、检测或计次最早为准','行程换算没有验证二十万次实物寿命。中间支承和盲孔缺失都要停用。新件应重测粗糙度、摩擦和夹力。',['tube-wear','p3-service','p3-usage'])
 }else if(i===26){
   const f=checkP3(+sel('brFault')),a=q('tube-guard'),{reason,low,high,hold,wear}=f
   const val=x=>Number.isFinite(x)?N(x,2):'缺失'
   plot(f.name,reason?'模拟拒绝':'条件内　/　未授权行驶','夹持下界扣除读数误差和保压衰减，过夹上界加上总误差。读数缺失直接拦截。',hist([['防滑设计值',hold],['夹持下界',low],['过夹上界',high]].filter(x=>Number.isFinite(x[1])),'N',5))
   box('P3 故障注入',[['夹持下界',val(low),'N'],['过夹上界',val(high),'N'],['磨耗含误差',val(wear),'µm'],['异常拦截',sum(a,2)+' / '+a.length]],
    reason||'仅满足软件试配条件','更改故障选择，复核当前边界。此处不会发送指令，继电器、实时采样和制动响应仍待验证。',['tube-guard','tube-pad-max','tube-block-max'],!!reason)
 }
else if(i===27){
   const a=q('p31-snapshot').filter(r=>r[0].startsWith('beam')),old=q('p30-cases'),t=q('p30-drop')
   const ok=a.filter(r=>r[10]==='通过'),stopped=a.length-ok.length
   const metric=x=>x.filter(r=>r[8]!=='').map(r=>+r[8])
   const b=old.slice(0,4).map((r,i)=>[['跨房混合','连续送盒','连续送杯','人机交叉'][i]+' · '+a.filter(x=>x[0]===r[0]).length+' 单',Math.max(0,...metric(a.filter(x=>x[0]===r[0])))])
   if(j===2&&t.length){
     const part=t.filter(r=>+r[17]<150&&+r[1]>+t.at(-1)[1]-50)
     plot('旧版书房第 12 单','最后 50 秒　/　物体距收货点 150 mm 内','物体与指间中心分别取距目标的水平距离。只读刚体位置用于误差诊断。',chart([['物体',part.map(r=>[+r[1],+r[17]])],['指间中心',part.map(r=>[+r[1],+r[18]])]],{xu:'时间 / s',yu:'误差 / mm',level:20}))
   }else plot('各路线最大落点误差','连续订单　/　阶段快照','P3.0 在混合路线第 8 单超时，盒子路线第 12 单落点超差。P3.1 按实际开合行程计时，接触摩擦取选配值 0.50。',hist(b,'mm',20))
   report('P3.1 逐单复核',[['已记录',a.length+' / 96'],['通过',ok.length],['中止',stopped],['最窄间距',N(min(a,9),1),'mm']],
    stopped?'保留失败记录，暂停放行':a.length<96?'连续任务未完成':'已取得全程记录，另查重放一致性',
    '判定要求落点 ≤20 mm、无接触、释放四次、插值间距为正。路线独立初始化，单条路线内不重置物品。排除偏角测试。',true)
   if(j===2&&!t.length)return rows('暂待旧版轨迹 · 先列原始结果','BR/damper/p30-cases')
   render(title,['p31-snapshot','p30-cases','p30-drop'])
 }
}
