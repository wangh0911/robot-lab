from balance import *
# Quantity x planning target, then separate stress prices. No orders.
items=[
(0,'E02','乐鑫 ESP32-S3-DevKitC-1-N8R8 v1.1',1,58,85,'原主控可复用'),
(0,'T07/S08','DFRobot FIT0403',4,119,145,'国内商城标价'),
(0,'E03','DFRobot DRI0041',4,99,125,'国内商城标价'),
(0,'IO','74HC595×2 / 165×3 / 缓冲与电平转换',1,45,80,'逻辑料预估'),
(0,'ADC','ADS1115 ×3 / PCA9685 / 调理',1,68,115,'原型参考含非国产芯片'),
(0,'CTRL','控制底板 PCB 与连接器',1,75,135,'打样估计'),
(0,'保护','常闭急停 / 失电释放 / 看门狗 / 保护',1,135,230,'接口待核'),
(1,'P01–06/P08','国产铝板激光切割与折件',1,245,410,'合板排料 自行去毛刺'),
(1,'P07/P12','型材与柱料及攻丝',1,95,165,'自制钻模'),
(1,'T01–03','POM 轮坯与车槽',1,245,435,'共十件 同批车削'),
(1,'T04–13','钢轴套与异径联轴器',1,110,220,'含轴向保持件'),
(1,'T08','国产 72 宽履带及配对齿圈',2,135,235,'节距齿形待匹配'),
(1,'E01','成品 3S 约60Wh 电池含保护与充电器',1,210,325,'包络与重量待核'),
(1,'E04','DC/DC 与分配滤波',1,68,135,'含独立舵机支路'),
(2,'W05/G10','新永泰 JGA12-N20-12300 298比',4,28,45,'接口及扭矩待测'),
(2,'S03','国产 6900-2RS',4,9,20,'10×22×6'),
(2,'S05/S06/S10','国产 249-3M-9 及 16/48 齿轮',2,44,90,'孔径按轴配套'),
(2,'S11','助力簧盒与独立保持',2,90,200,'目标价 须打样'),
(2,'A/S','双片摇臂与支承板轴套',2,88,155,'左右共图'),
(2,'W','薄壁腕管与两倍率滑轮绳组',2,94,180,'分段止挡待试配'),
(2,'G','双向丝杠导杆及夹指齿轮',2,114,210,'成套加工目标'),
(2,'反馈','双臂位移力传感及限位',2,82,155,'含夹持力调理'),
(3,'H11','LDROBOT LD19',1,295,480,'保留国产雷达'),
(3,'H05','国产相机板与双轴舵机',1,145,295,'影像传输另核'),
(3,'H06','显示及音频',1,80,150,'不含云端费用'),
(3,'传感','姿态与前后距离传感及转接',1,92,155,'接口预算'),
(4,'H/C','PA-CF 打印件与 ABS 盖板',1,150,310,'自有打印设备'),
(4,'C05','国产 6015 12V 风扇及导热绝缘',1,39,78,'实装风量待测'),
(4,'J','动力信号线与护套接插件',1,98,180,'预留压接耗材'),
(4,'F','紧固件垫圈及锁止辅料',1,60,115,'按包预估')]
stage=['电控','底盘','双臂','感知','联装']
budget=[['阶段','图号','品名','数量','目标单价','偏高单价','目标小计','偏高小计','依据']]
for i,k,name,n,lo,hi,note in items:budget.append([stage[i],k,name,n,lo,hi,n*lo,n*hi,note])
save('budget.csv',budget)
sums=[[s,*[sum(r[c]for r in budget[1:] if r[0]==s)for c in [6,7]]]for s in stage]
print(sums,sum(x[1]for x in sums),sum(x[2]for x in sums))
save('phases.csv',[['阶段','目标元','偏高元'],*sums])
pins=[
('4/5','D1 ENA/B','履带左/右 PWM','LEDC 0/1'),
('6/7','D2 ENA/B','肩左/右 PWM','LEDC 2/3'),
('15/16','D3 ENA/B','腕左/右 PWM','LEDC 4/5'),
('17/18','D4 ENA/B','爪左/右 PWM','LEDC 6/7'),
('11/12/13','U1/U2 74HC595','SER/SRCLK/RCLK','共16位方向'),
('9/10/14','U3–U5 74HC165','低有效装载/CLK/Q','24位故障与限位'),
('39/40','T07-L','编码器 A/B','移位到3.3V'),
('41/42','T07-R','编码器 A/B','移位到3.3V'),
('8/48','I²C','SDA/SCL','3.3V 400kHz'),
('47','RUN_REQUEST','总使能申请','硬件下拉及硬联锁'),
('21','STOP_NC','常闭急停辅助触点','开路为停'),
('1/2','H11','预留 TX/RX','雷达数据层待接'),
('43/44','UART0','TX/RX','USB转串口 115200')]
used=[int(x)for r in pins for x in r[0].split('/')]
assert len(used)==len(set(used)) and not set(used)&{0,3,19,20,35,36,37,45,46,38}
save('pins.csv',[['GPIO','接口','信号','要求'],*pins])
motors=['左履带','右履带','左肩','右肩','左伸腕','右伸腕','左夹爪','右夹爪']
nets=[['通道','负载','驱动','输出','PWM','IN正位','IN反位','过流位','负限位','正限位']]
for i,name in enumerate(motors):
 nets.append([i,name,'D'+str(i//2+1),'AB'[i%2],[4,5,6,7,15,16,17,18][i],2*i,2*i+1,12+i,2*i-4 if i>=2 else '-',2*i-3 if i>=2 else '-'])
save('channels.csv',nets)
analog=[['地址','A0','A1','A2','A3'],['0x48','左肩角','左腕行程','左开口','左夹持力'],['0x49','右肩角','右腕行程','右开口','右夹持力'],['0x4A','电池电压','驱动温度','前距','后距'],['0x40','CH0 水平','CH1 俯仰','PCA9685','50Hz']]
save('i2c.csv',analog)
def rows(k):return list(csv.reader((out/(k+'.csv')).open(encoding='utf-8-sig')))
wires=[['编号','走向','线制建议','含余量长mm','依据']]
for r in rows('harness')[1:]:
 wires.append([r[0],r[1],{'J01':'动力2芯','J02':'信号干线','J03':'风扇2芯'}.get(r[0],'动力2芯+反馈4芯分束'),r[5],'路径预算'])
for arm in ['L','R']:
 for key,n,line,length in [('J08','肩至腕','动力对+传感支路',385),('J09','腕至爪','动力对+柔性信号束',437),('J11','限位回传','6对常闭回路',860),('J12','位置与力','屏蔽信号束',880)]:
  wires.append([key+'-'+arm,n,line,length,'活动预留'])
wires.extend([['J10','头部回转','舵机与相机分束',238,'活动预留'],['J13','急停及联锁','两组独立回路',430,'待路径验证'],['J14','LD19','供电与串口',480,'待路径验证']])
save('loom.csv',wires)
# DC loop budget. Cable resistance at 60 C, two connector pairs in each loop.
length={r[0]:float(r[3])/1000 for r in wires[1:]}
rho=.0175*(1+.00393*40)
def R(key,area):return 2*length[key]*rho/area+.020
loops=[['路况','电源V','主干A','支路','截面mm2','支路A','主干压降V','支路压降V','驱动端母线V','负载估计V','线束与触点损耗W','判断']]
for name,total,motor in [('巡航',4,1),('并发限制假设',12,1.95),('堵转故障',18,7)]:
 for source in [12.6,11.1,10.5]:
  for branch,area,amps in [('J07',.5,motor),('J05',.5,motor),('J09-L',.25,.9)]:
   main=total*R('J01',1.5)
   local=amps*R(branch,area)
   if branch=='J09-L':local+=amps*R('J08-L',area)
   bus=source-main
   status='欠压停机' if bus<10.2 else '过流停机' if motor>1.95 else '压降超5%' if main+local>.05*source else '压降预算内'
   loops.append([name,source,total,branch,area,amps,*[round(x,4)for x in (main,local,bus,bus-local,total*main+amps*local)],status])
save('drop.csv',loops)
d={k:rows(k)for k in ['mass','FE','thermal','transmission','D21导航','D21配送汇总','road','budget','phases','sweep','ligament','harness','channels','pins','i2c','loom','firmware','steps','drop']}
assert all(r[1]=='PASS'for r in d['firmware'][1:]) and len(d['firmware'])>=26
d['wires']=json.loads((site/'harness.json').read_text(encoding='utf8'))
d['cycle']=rows('cycle')
d['oldMass']=11.126232416725;d['sums']=sums

p=read('spec.json')['parts']
cuts=[['图号','零件','毛坯或端面mm','材料','专用加工要求']]
for k,r in p.items():
 if not r['make']:continue
 note='按同图号 STEP 核孔位与基准'
 if 'pocket'in r:
  hub,rim,web=r['pocket']
  note=f'双面同轴车槽 内径{hub} 外径{r["size"][0]-2*rim} 单面深{(r["size"][2]-web)/2} 腹板{web}'
 if 'skin'in r:note='周边6宽框与1.2蒙皮 以STEP识别内侧及凸台'
 if k=='P08':note='2 mm 平板配P12柱'
 if k=='P12':note='两端面中心各一孔4.2深17 拟M5有效深12'
 if k=='G08':note='中心开16×46长圆窗 避让横置驱动'
 if k=='S01':note='电机6孔按PCD31配作 槽中心行程5'
 if k=='G05':note='左右旋导程2 芯轴包络 螺母和牙型未冻结'
 cuts.append([k,r['name'],' × '.join(str(round(a,4))for a in r['size']),r['material'],note])
save('operations.csv',cuts)
derate=[['环境℃','有效风量CFM','托板导热','80℃对应耗散W','75℃对应耗散W','状态']]
for r in d['thermal'][1:]:
 if r[0]!='24':continue
 t,w,q,s=map(float,(r[1],r[2],r[3],r[9]))
 cap=lambda limit:round((limit-t)*w/(s-t),2)
 derate.append([t,q,r[-1],cap(80),cap(75),'风量故障' if q==0 else '超过预警' if s>=80 else '余量不足5℃' if s>=75 else '预算内'])
save('derating.csv',derate)
limits=[['负载g','弹簧倍率','峰值所需电机Nm','单指需求N','结论']]
for g in [0,75,150,250,350,500]:
 for scale in [0,.9,1,1.1]:
  m=[r for r in d['transmission'][1:]if int(r[0])==g and float(r[3])==.45]
  peak=max(abs(float(r[4])*fac-scale*float(r[5]))/(3*.86)for r in m for fac in [1,1.5])
  clamp=float(m[0][7])
  limits.append([g,scale,round(peak,5),clamp,'预算内' if peak<=.88 and clamp<=5 else '超预算'])
save('spring.csv',limits)
# Interface netlist. The suffix .p denotes a board terminal, not an IC package pin.
links=[['网络','始端','终端','条件或用途']]
def link(n,a,b,scope):links.append([n,a,b,scope])
for i,name in enumerate(motors):
 board='D'+str(i//2+1)+'.p'
 route=['J07','J06','J04','J05','J08-L','J08-R','J09-L','J09-R'][i]
 for j,signal in enumerate(['EN','FWD','REV']):
  source='S3.IO'+str(nets[i+1][4]) if not j else '595.Q'+str(2*i+j-1)
  key='B'+str(i)+'_'+signal
  link(key,source,key+'.IN','3.3V 控制侧')
  link(key+'_OUT',key+'.OUT',board+str(7+3*(i%2)+j),'经缓冲'+('及硬联锁' if not j else ''))
 for j in [0,1]:
  link('M'+str(i)+('AB'[j]),board+str(3+2*(i%2)+j),route+'.M'+'AB'[j],name+' 极性校准')
 link('TRIP'+str(i),'CMP'+str(i)+'.FAULT','165.D'+str(12+i),'外置快速比较器 同步硬件禁止')
 if i>1:
  for j in [0,1]:link('LIMIT'+str(2*i-4+j),name+('上限'if j else '下限'),'165.D'+str(2*i-4+j),'常闭断线为1')
for i in range(1,5):
 for pin,key in [(1,'VM'+str(i)),(2,'PGND'),(13,'REF5')]:
  link(key,'PDU.'+key,'D'+str(i)+'.p'+str(pin),'分路保护 或参考电平')
for a,*channels in analog[1:4]:
 for i,k in enumerate(channels):link(k,'AFE.'+k,a+'.A'+str(i),'0.25–3.00 V')
for pin,u,v,why in pins[4:]:link(v,'S3.IO'+pin,u,why)
for name,a,b in [('PACK','E01+','F0.IN'),('BUS','F0.OUT','PDU.IN'),('ARM','PDU.AUX','K1.NC_LOOP'),('VACT','K1.OUT','PDU.ACT'),('VLOG','PDU.LOG','E04.IN'),('RUN','联锁.OUT','EN_GATE + SERVO_OE反相'),('REFRESH','S3.IO13','外部看门狗'),('TRIP','比较器或门','联锁.FAULT')]:link(name,a,b,'见 E–00')
save('netlist.csv',links)
# Same bill across all options. Sensitivity only, no assumptions about existing stock.
targets=sum(r[1]for r in sums)
scenarios=[['情景','基础元','预备率','预留后元','距5000余量元']]
for key,x in [('目标',targets),('偏高',sum(r[2]for r in sums)),('若已有主控与雷达',targets-58-295),('外协机械项加价25%',targets+.25*sum(row[6]for row in budget[1:] if row[1] in ['P01–06/P08','P07/P12','T01–03','A/S','W','G','H/C']))]:
 for r in [0,.08,.10]:
  cash=math.ceil(x*(1+r)-1e-8)
  scenarios.append([key,x,r,cash,5000-cash])
save('scenarios.csv',scenarios)
d['netlist']=links;d['scenarios']=scenarios
js('data',d)
