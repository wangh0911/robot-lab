"""Build a standalone evidence table from saved results. Release mode fails closed."""
from balance import *
from life import modes
from hashlib import sha256
from collections import Counter
import sys
preview='--preview'in sys.argv
def sheet(k):
 with (out/(k+'.csv')).open('r',encoding='utf-8-sig')as io:return list(csv.reader(io))
def evidence():
 gates=[['风险编号','对象','软件结论','采购或制造','仍需确认','证据'],
 ['R01','24D 肩部全失助力','条件通过','阻断','原轴弹性假设已推翻。S04-G、双窗臂和托座成套使用。完全收腕，单肩≤0.35°/s，综合回差 0.024～0.069 mm。S18 摩擦下限 0.118496 N·m，须核油污和衰退。','BR/damper/cases'],
 ['R02','失电制动器','条件通过','阻断','瑞迪 REB18 / 40LE 需全订货号、转子配图、动态矩和断电实测。24D 采用假设外形与修订轮毂，未获接口确认。','brake-energy'],
 ['R03','R6 腕部独立止跌','模型候选','阻断','24D 原阻尼方案在 150 g 有 135 个角点握持越界。R6 限收腕 6 mm/s、放绳空程≤0.14 mm、锚端刚度 7～9 N/mm、阻尼 12～24 N·s/m。另核 9.7 ms 释放及 0.55～10.613 ms 捕获窗口。','BR/damper/r6'],
 ['R04','安全绳与限力阻尼','原厂数据不足','阻断','Ø0.8 绳与锚头须核卷绕、伸长和拉脱。TOK TD62 缺全速温漂和限力数据。单向 75～115 N·s/m、6.6～7.4 N 需卷筒侧限矩，尚缺集成结构。','BR/damper/clamp'],
 ['R05','过载与并发','故障锁停','禁止','载荷上限150 g。肩动先收腕，双肩坐实才许单腕动作。支点、背隙、回位、阻尼和动态抓持要实测。行走时须另核冲击。','BR/damper/dynamic-summary'],
 ['R06','装配互换性','须选配','阻断','24D 另查18条公差链。R6 的128个配组角点过线，分项最坏余量约2.81 μm。热态和磨耗会改变空程，整条绳路实测优先。','BR/damper/r6-lost'],
 ['R07','轻量化与结构','条件通过','待称重','P3 空机名义 12,282.89 g，7组上限合计 12,335 g。薄壳、传力座、轴系和胶接另核，HL3 加强件另增约 33.8 g。','BR/damper/weigh'],
 ['R08','可换件与耐久','需要维护','阻断','导套单面到 2 µm 停用。24D 总侧隙上限 22 µm，偏置≤38.18 µm。阻尼器 3 万等效循环暂停复检，另核压垫永久变形与齿根疲劳。','BR/damper/life'],
 ['R09','行走与越障','限工况','待验证','仿真25与30 mm以0.88 N·m短时上限为前提。须实测连续矩、打滑、脱带和低压峰流。','track'],
 ['R10','肩部及腕部驱动','需降额','待验证','先核210比1的N20电机样本、轴长、卷筒效率和实际电压。单片机失效时须能独立停止。','n20'],
 ['R11','主板及线束','原生规则内','阻断','三板规则检查完成。L20 固定段已扫 437 姿态。端接、活动回环与载流待核。须排除主负断线时诊断地旁路。','kicad'],
 ['R12','泄放与总电隔离','故障锁停','阻断','双断时 T8B 无法吸能。T9 独立支路在延迟、开路和高阻反例下过压。T7 仍有三处短路超压。两侧诊断并地可掩盖主负断线。分侧隔离仍须独立核回线、粘连、过流和断电。禁止单凭 PG 放行。','power-faults'],
 ['R13','多触点粘连','仍能带电','禁止','双故障可保留电源路径。须独立物理隔离并确认无电。不可凭停车或计时判断。','weld'],
 ['R14','热与续航','需降额','待验证','P3.1 热模型 6/11 组需锁停。确认电池、保持功耗和装机风量。测高温起动、堵风与热开关，实测校准前不承诺运转时长。','thermal24'],
 ['R15','视觉和导航','仅仿真','阻断','虚拟深度相机不等于DFR0975单目。SEN0547标题及配送清单不一致。须实测畸变、深度、弱光及错抓。','camera'],
 ['R16','夹持与复抓','仅仿真','待验证','P3.0 出现夹爪超时和落点过界。P3.1 引入行程监控，96 单仿真最大偏差 6.39 mm。仿真夹爪为运动学指尖，需验证力反馈、柔性垫和限流。对倒置、遮挡及偏转超过15°的盒子保持拒抓。','grasp'],
 ['R18','退磁与驱动','条件通过','阻断','E10 需独立限时、检测及退磁回路。双高侧粘连时会退回慢续流，10 ms 释放条件不成立。实测剩磁、死区和失电后净力。','E10/drop'],
 ['R19','定制绕组','仅截面排线','阻断','13 层 408 匝。漆径 0.226 mm 时理想线间距 5.2 µm。85℃ 热态电阻仅余 0.056 Ω，须核引线、接头与批次。','W35-coil'],
 ['R20','雷达托臂和串口','限工况','阻断','偏重 3g 余 1.69 mm，4g 可能接触。核托架、蠕变和 230400 或 921600 波特率。J13 需测启动电流与端电压，存在低压反例。','head-load'],
 ['R21','驱动轮与电控托板','有条件减重','阻断','T01 仅分析腹板平面应力。轮齿、轮缘、键槽、偏载和蠕变待核。P05 须四点支承。少一支点的3g反例挠度超过1.5 mm。','P05-FE'],
 ['R22','主控版次与接线','脚本通过','待核版本','指定 ESP32-S3-DevKitC-1-N16R8 v1.1。早期版 RGB 使用 GPIO48，与控制板时钟网冲突。核实发货版次、供电互斥和外接上拉。','pins24'],
 ['R23','单片机安全监测','仅软件自检','阻断','主机执行旧版64项、24D增量76项与R6增量38项，S3 仅交叉编译。实机无分极与在线连续性凭据。还需核硬线、回读及最坏响应，禁止将自检当作执行器许可。','BR/damper/native6'],
 ['R24','单台资金占用','待核订购条件','待询价','得捷人民币单的最低订购金额可能高于单台三项用量。核其它境内渠道和同一项目合单条件，不为满足门槛采购无关器件。','cash'],
 ['R17','境内供应与选型','待核性能','待询价','P3 按耗中值 8995.24 元，不设总价上限。先核安全、功能、性能，等效时优选总成本低的方案。国产优先，进口须有境内渠道。核实型号、批次、税运、起订和交期。','BR/damper/landed']]
 gates[1:]=sorted(gates[1:],key=lambda r:r[0])
 save('risks.csv',gates)
 changes=[['版本','范围','核心改动','结论或限制'],
 ['SIM 23','前代风险','已有辅助机构失去助力后，下落超出10 mm项目目标','须重构'],
 ['D24.2','数字样机','双路泄放与肩部被动拖曳','腕部独立止跌未定'],
 ['D24.3','腕部','收绳鼓、弹簧驱动棘爪与止跌器','试装'],
 ['D24.4','装配','补充抗转和固定接口','轴向框在连续取送中出现偏转误拒'],
 ['D24.5','传力','增设正向传力键、销、紧固件','指端离地空间不足'],
 ['D24.6','耐久候选','28 mm指端，留出名义15 mm净高','考察原视觉与双帧修正'],
 ['D24.7','控制时序','双帧顶面测角、升降前绷绳和退爪确认、低压联锁、国内采购依据','未含W35-C配组门限'],
 ['D24.8','配组联锁','W35-C磁路、导向及锁舌配组，更新52项联锁，双侧替换与止跌扫描','更新头部前的对照'],
 ['D24.9','头部试装','扩大雷达安装外廓、校核头部俯仰与挠度、核对国内渠道与协议差异','后柱根座原支承条件偏乐观'],
 ['D24.10','原装配基线','跨梁固定至后立柱，重做转台支承、后柱双肋、托板和轮芯轻量化','软件评审版，禁止直接投产'],
 ['D24.10 复核','计量和维护','收紧 15 项读数，单面磨损、导套侧隙、偏置和回差到限即停用。复核进口件国内渠道','沿用同一版机械结构，制造与采购保持未放行'],
 ['D24.10 电路复核','T4 / T5 / T6','在副本上验证分级门限、滤波网络与低门压功率管，原三板和用料合计保持不变','T6 为试验件。新料号的差价、重量、散热以及实物故障处置另核'],
  ['D24.10 故障复核','诊断假设与 T7','123 组四路诊断对照。T7 比较 36 只 0603 阵列、开短路等效类与背面间距','增加焊点与返修难度。现有信号不足以证明故障覆盖，试验不授予许可'],
  ['D24.10 L20','固定线路与采购','20 路固定线及后盖候选，端接资料与回灌电路联算','固定走线纳入24D，端接、屏蔽和回线隔离仍待核'],
  ['24R / RS','轴系与支承','三维扭转重做，开槽空心轴、肩座、双窗摇臂和可换垫','旧固定扭角假设偏小，限位时冲击可造成脱手'],
  ['24D','失电角点复核基线','加单向阻尼、传力支架和轻量头壳。复查国内供货、18条新公差及全屋回放','只供软件评审。阻尼限力、主制动、热态释放与实称未验，保持禁购和禁造'],
  ['24D-P3.1','当前试配','中心支承、夹爪导管配磨、60 rpm 行程计时和停滞监控。保留 P3.0 两个失败场景。','压紧力、传动摩擦、温升、寿命与动态制动实测待补'],
  ['T9','星点就地耗能','独立检测、功率支路、迟滞及电感续流。保留慢响应、开路和高阻失效。','行为模型，独立供电、短接、SOA、热阻、体积及采购均未定'],
  ['T8B','独立观测试验','负线、电流及双侧差分信号，另查监测失效。','仅虚拟测试，未集成至主板或总预算'],
  ['24D-R6','限速对照','收腕≤6 mm/s，实测空程≤0.14 mm，锚端缓冲和齿隙配组。全屋限速回放另列。','阻尼曲线、限力结构、托垫和主制动未定型，未获制造许可'],
  ['24D + HL3','头壳备选','增加八片内肋并比较35种布置','另增33.78 g，未计入24D-R6整机、主预算或回放']]
 save('revisions.csv',changes)
 rows=[['组别','文件标识','版本','单数','完成','未完成','末次状态','说明']]
 ranks={'final':'D24.2','guarded':'D24.3','stress':'D24.3','life':'D24.4','release':'D24.5','prove':'D24.6','align':'D24.6','accept':'D24.7','seal':'D24.8','angle':'D24.8','post':'D24.9','check':'D24.9','beam':'D24.10','yaw':'D24.10'}
 for path in sorted(out.glob('run*.csv')):
  tag=path.stem[3:]
  series=next((k for k in ranks if tag.startswith(k)),'')
  jobs=sheet(path.stem)[1:]
  if not jobs:continue
  count=sum(a[10].startswith('配送完成') for a in jobs)
  group='定型回放' if tag in [a[0]for a in modes]else '历次对照'
  note='后跨梁传力，轮芯与电控托板减重' if series=='beam' else '大外廓雷达、俯仰净空、W35-C 与最终联锁' if series=='post' else 'W35-C配组联锁' if series=='seal' else '新时序与角度修正' if series=='accept' else '角度修正，旧时序' if series=='align' else '保留失败，不并入定型统计'
  if tag in ('yawp81_2','yawm121_2','yawp211_2'):note={'yawp81_2':'+8°','yawm121_2':'−12°','yawp211_2':'+21°'}[tag]+' 初始偏转，D24.10 独立试验'
  if tag in ('checkp81_2','checkm121_2','checkp211_2'):note={'checkp81_2':'+8°','checkm121_2':'−12°','checkp211_2':'+21°'}[tag]+' 初始偏转，D24.9 独立试验'
  if tag in ('anglep81_2','anglem121_2','anglep211_2'):note={'anglep81_2':'+8°','anglem121_2':'−12°','anglep211_2':'+21°'}[tag]+' 初始偏转，独立试验'
  if tag in ('p81_2','m121_2','p211_2'):note={'p81_2':'+8°','m121_2':'−12°','p211_2':'+21°'}[tag]+' 初始偏转，旧时序'
  rows.append([group,tag,ranks.get(series,'D24.6'),len(jobs),count,len(jobs)-count,jobs[-1][10],note])
 save('history.csv',rows)
 return gates
def render():
 gates=evidence()
 d={'release':not preview,'mass':read('balance.json')}
 for k in ('loom/return/pins loom/return/threshold loom/return/window loom/return/screen loom/return/test loom/return/summary loom/return/variation loom/compare loom/other loom/L20-pass loom/L20-cut loom/L20-segments loom/market loom/spools loom/baskets loom/replace loom/bearing loom/laser loom/flex loom/spring loom/force loom/winding loom/pulses/summary loom/pulses/groups loom/pulses/test recheck targets target-sources tune/test tune/bounds tune/design tune/parts tune/kicad switches/test damping/test damping/kicad damping/parts stable/test stable/cases stable/kicad stable/parts stable/pads stable/references observer/cases observer/summary observer/frames observer/compare observer/bounds triple/kicad triple/test triple/summary triple/pairs triple/parts triple/nominal triple/placement triple/references triple/pads BOM kicad kicad-netlist kicad-faults kicad-before recovery T01-FE P05-FE fields pins24 native flash24 build24 cash imports vendor-orders domestic qualification head-sweep head-load head-holes head-ports W35-spring W35-linkage E10/drop E10/peak E10/plain E10/TVS_short E10/both_short E10/all_short W35-coil W35-wound W35-cost W35-refine C02-pack C02-exchange fit-plan fit-links fit-service bands W35-gauge W35-catch W35-budget W35-field W35-selected W35-strength W35-C/sweep W35-C/components W35-C/assembly weights part-index FE drive-joints harness coupled dog-phase dog-trace aged-fall interlock sequence wrist-sequence track tolerance maintenance wear flex fatigue guide-care shims service missions camera grasp history power-faults prechargeTrace bleed weld energy range thermal24 thermal-trace airflow risks interfaces stage budget channels quote-split mass-study weigh-in alternates revisions board-review spice/test spice/trip').split():d[k]=sheet(k)
 for folder,keys in (('BR','twist windows rest/seat pad drive gear fit fit-input set fatigue mass'),
                     ('loom/t9','results '+' '.join('T9_'+t+'_R_05_1_126_11_000_100-trace'for t in 'HFQLOW')),
                     ('loom/t8','test active ready summary steps witness gain blind sha'),
                     ('BR/damper','probe-slip probe-files probe-orders probe-energy probe-range probe-thermal24 probe-wear probe-maint probe-revs p30-proof p30-cases p30-drop p31-snapshot weigh loads inventory contact counter routes rating cg panels visual market cases dynamic-summary dynamic-trace extremes quadrature screen life mass families cost extras budget ribs diaphragms dynamic-step pin bias bias-grid footprint native nav yaw replay shaft path recheck landed clamp clamp-pair speed-table cap-test corner-test kernel fix135 reversal r6 hunt-r6-trials r6-orders r6-path r6-yaw r6-files r6-sources fixed260 native6 r6-mass r6-cg r6-weigh r6-families r6-inventory r6-diff r6-gears r6-lost r6-chain r6-heat r6-slot r6-home r6-contact r6-wire r6-envelope r6-moments r6-grid hunt-revised-fail r6-energy r6-range r6-thermal24 r6-coil r6-service r6-usage r6-time r6-summary r6-supply otl-envelope otl-test otl-mass otl-play otl-align otl-loss otl-moment runout posts journal-envelope journal-mount journal-pose bridge-mount bridge-pose bridge-envelope tube-envelope tube-inventory tube-mount tube-pose tube-wires tube-moments tube-weigh tube-families tube-mass tube-cg tube-supply tube-stock tube-cost tube-budget tube-block-max tube-bend tube-ring tube-crush tube-3d tube-3d-max tube-motor tube-compare tube-pads tube-pad-max tube-slot-max tube-gap tube-force tube-L200-force p3-summary p3-time p3-orders p3-path p3-yaw p3-files p3-sources p3-energy p3-range p3-thermal24 p3-coil p3-service p3-usage tube-guard tube-wear')):
  for k in keys.split():
   n=folder+'/'+k
   d[n]=sheet(n) if not preview or (out/(n+'.csv')).is_file() else [['等待本轮结果']]
 d['W35-strength'].extend([r[:13]for r in d['W35-refine'][1:]])
 d['orders']=[['序列',*sheet('runbeam48_2')[0]]]
 for tag,n,_ in modes:
  if preview and not (out/('run'+tag+'.csv')).exists():continue
  r=sheet('run'+tag)[1:]
  if preview:
   done=next((int(q[3])for q in d['missions'][1:]if q[0]==tag),0)
   r=r[:done]
  if not preview:
   assert len(r)==n and all(q[10].startswith('配送完成') and float(q[8])<=20 and int(q[7])==0 and float(q[9])>0 for q in r),tag
  d['orders'].extend([[tag,*x]for x in r])
 d['sweep']=[len(sheet('sweep'))-1,sum(int(r[7])for r in sheet('sweep')[1:])]
 d['rotors']=sheet('rotors') if (out/'rotors.csv').exists() else []
 d['graphs']={}
 for p in sorted(q for sub in ('spice','tune','switches','damping','stable','triple')for q in (out/sub).glob('*.csv') if q.with_suffix('.cir').is_file()):
  r=sheet(p.parent.name+'/'+p.stem)[1:]
  # Preserve local peaks of both voltage and both currents in each chunk.
  keep={0,len(r)-1}
  for l in range(0,len(r),max(1,len(r)//100)):
   for idx in (1,4,5,6):
    subset=range(l,min(l+max(1,len(r)//100),len(r)))
    keep.update([op(subset,key=lambda j:float(r[j][idx]))for op in (min,max)])
  assert p.stem not in d['graphs'],p.stem
  d['graphs'][p.stem]=[[round(float(r[j][n]),6)for n in [0,1,4,5,6]]for j in sorted(keep)]
 pictures={}
 for key in ('control','dist','power'):
  pictures[key]=[(out/key/(dict(control='XL22',dist='XP24',power='XR24')[key]+tail+'.svg')).read_text('utf-8-sig')for tail in ('','-nets')]
  d[key]=read(key+'/board.json')
  d[key+'Pins']=sheet(key+'/verified')
 if not preview:
  B=lambda k:d['BR/damper/'+k][1:]
  assert len(B('nav'))==96 and len(B('yaw'))==3 and len(B('path'))==99
  assert len(B('recheck'))==14 and all(r[-1]=='逐字节相同' for r in B('recheck'))
  assert len(B('r6'))==8 and sum(int(x[3])for x in B('r6')if x[2]=='瞬态条件内')==1048576
  assert len(B('r6-files'))==21 and all(q[-1]=='逐字节相同'for q in B('r6-files'))
  assert len(B('r6-orders'))==len(B('r6-path'))==96 and len(B('r6-yaw'))==3 and len(B('landed'))==15
  assert len(B('native6'))==38 and all(x[3]=='1'for x in B('native6'))
  assert len(B('r6-contact'))==437 and len(B('r6-diff'))==26 and len(B('r6-inventory'))==530
  assert len(B('r6-chain'))==256 and len(B('r6-energy'))==15 and len(B('r6-time'))==96
  assert len(B('p3-orders'))==len(B('p3-path'))==96 and len(B('p3-files'))==28 and all(q[-1]=='逐字节相同' for q in B('p3-files'))
  assert len(B('p3-time'))==96 and len(d['loom/t8/test'])==263 and len(d['loom/t8/witness'])==151
  assert len(B('native'))==76 and all(r[3]=='1'for r in B('native'))
  assert len(B('budget'))==61 and len(B('market'))==29 and len(B('footprint'))==544
  assert len(d['orders'])==97 and sum(int(q[3])for q in d['missions'][1:])==96
  assert len(d['head-sweep'])==162 and min(float(r[2]) for r in d['head-sweep'][1:])>9
  assert len(d['rotors'])==145 and len(sheet('rotor-hits'))==1
  assert len(sheet('interference'))==len(sheet('sweep-hits'))==1
  assert d['sweep'][0]==437 and all(int(q[-1])==0 for q in sheet('sweep')[1:])
  assert len(d['spice/test'])==36 and len(sheet('precharge'))==2161
  assert len(d['W35-catch'])==433 and all(not int(r[8]) and float(r[11])<10 and float(r[14])>0 for r in d['W35-catch'][1:] if r[-1]in('设计范围内','边界停用'))
  assert len(d['W35-C/sweep'])==25 and (out/'XL650-24C.step').is_file()
  assert len(d['interlock'])>=71 and len(d['power-faults'])>=40
  assert d['mass']['total'][0]<12.5 and len(d['BOM'])==151
  assert len(d['grasp'])==109 and len(d['camera'])==121
  assert all(r[13]=='落在窗口' for r in d['tolerance'][1:] if r[3]=='选配')
  assert max(float(q[6])for q in d['dog-phase'][1:]if q[-1]=='许可窗口')<10
  assert all(float(q[4])<1e-5 for q in d['FE'][1:])
  assert len(d['pins24'])==45 and len(d['native'])==65 and all(r[3]=='1'for r in d['native'][1:])
  assert len(d['fields'])==6 and len(d['T01-FE'])==145 and len(d['P05-FE'])==41
  assert len(d['C02-pack'])==3 and len(d['C02-exchange'])==82
  assert len(d['fit-plan'])==39 and all(r[12]=='条件内' for r in d['fit-plan'][1:])
  assert len(d['fit-links'])==8 and len(d['fit-service'])==7
  assert len(d['bands'])==115 and len(d['W35-gauge'])==14
  assert sum(r[13]=='覆盖原区间' and r[3]=='1' for r in d['bands'][1:])==23
  assert len(d['imports'])==21 and sum(r[2]=='境内型号页'for r in d['imports'])==16
  for name,count in [('tune',91),('switches',86),('damping',185),('stable',310)]:
   assert len(d[name+'/test'])==count+1 and all(len(x)==len(d[name+'/test'][0])for x in d[name+'/test'])
  for name,size in [('tune',160),('damping',166),('stable',192)]:
   check=d[name+'/kicad'][1]
   assert int(check[2])==size and not any(map(int,check[4:8]))
   for file,digest in sheet(name+'/inputs')[1:]:
    assert sha256((root/file).read_bytes()).hexdigest()==digest,file
  assert len(d['targets'])==37 and len(d['recheck'])==15
  assert len(d['vendor-orders'])==3 and d['vendor-orders'][2][6]=='0'
  assert len(d['qualification'])==51 and all(r[-1]=='未下单'for r in d['qualification'][1:])
  assert len(d['kicad'])==4 and all(not any(map(int,r[4:10]))for r in d['kicad'][1:])
  assert len(d['kicad-netlist'])==443 and len(d['kicad-faults'])==17
  assert len(d['recovery'])==11 and all(r[5]=='拒绝复位'and r[8]=='否' for r in d['recovery'][1:])
  for code,file,digest in sheet('kicad-input')[1:]:
   assert sha256((root/file).read_bytes()).hexdigest()==digest,file
  assert len(d['stage'])==7 and len(d['budget'])==51 and len(d['channels'])>70
 if preview:
  track=site/'progress31.mjs'
  if track.exists():d['snapshotSource']=json.loads(track.read_text('utf8').removeprefix('export default '))['sources']
 js('pictures',pictures)
 js('data',d)
 print('Embedded results',len(d['graphs']),'traces,',len(d['orders'])-1,'orders,',len(gates)-1,'risks')
def seal():
 from kitfiles import inputs
 files=[root/n for n in inputs()]
 save('manifest.csv',[['文件','字节','SHA256']]+[[p.relative_to(root).as_posix(),p.stat().st_size,sha256(p.read_bytes()).hexdigest()]for p in sorted(set(files))])
 print('P3.1 + T9',len(set(files)),'files')
if __name__=='__main__':
 render()
 if not preview and '--seal'in sys.argv:seal()
