from balance import *
# Budget ranges are planning reserves, not live marketplace quotations.
parts=[
(1,'E02','ESP32-S3-DevKitC-1-N8R8',1,45,95,'主控及扩展底板另核'),
(1,'T07','Pololu 4756',1,420,620,'首台驱动与编码器'),
(1,'E03a','Pololu 2991 G2 18v17',1,155,285,'单路驱动板'),
(1,'台架','急停与保护及限流测试电源预留',1,180,480,'若已有设备可扣减'),
(2,'T07','Pololu 4756',1,420,620,'第二侧复用首台电机'),
(2,'E03a','Pololu 2991 G2 18v17',1,155,285,'第二侧'),
(2,'T08','98 宽履带配对试制',2,180,460,'节距与内齿未冻结'),
(2,'T01–06','轮组与钢轴加工',1,680,1680,'含车槽与轴套'),
(2,'T12/13','6 转 10 联轴器与防松件',2,30,90,'包络与扭矩待核'),
(2,'P','铝板立柱及纵梁加工',1,680,1550,'小批量外协'),
(2,'E01','3S 约 60 Wh 成品电池与匹配充电器',1,220,480,'保护和持续放电未冻结'),
(2,'E04','电源变换与配电和线束',1,180,420,'含保险与接插件'),
(3,'S08','Pololu 4756',2,420,620,'左右肩'),
(3,'E03b','Pololu 2991 G2 18v17',2,155,285,'肩驱动需独立限流'),
(3,'W05/G10','Pololu 3044 HPCB 12V',4,185,295,'双腕与双爪'),
(3,'E03c','Pololu 4037 DRV8876',4,45,105,'微电机一对一'),
(3,'S03','SKF 61900-2RS1',4,22,65,'肩部轴承'),
(3,'S10','Gates 249-3M-9',2,38,110,'83 齿'),
(3,'S05/S06','3M 16T 与 48T 轮配对',2,68,155,'轴孔及轮毂定制'),
(3,'S11','助力卷簧盒及保持机构',2,130,380,'需台架测曲线'),
(3,'A/S','摇臂和肩部加工',2,190,460,'含夹紧轴套与支座'),
(3,'W','伸缩管及双倍率绳组',2,230,510,'含滑轮与端锚'),
(3,'G','双向丝杠导杆及夹指加工',2,240,540,'含同步齿轮'),
(3,'反馈','位置和力反馈及行程开关',2,85,225,'闭环控制预留'),
(4,'H11','LDROBOT LD19',1,300,590,'含转接板'),
(4,'H05','相机云台显示及音频组件',1,230,630,'相机板与执行器待选'),
(4,'H','头部支架与雷达托臂',1,150,410,'含转轴'),
(4,'传感','IMU 和前后距离与接触传感器',1,120,320,'低位补盲'),
(5,'C05','Noctua NF-A6x15 FLX',1,115,195,'无减震垫'),
(5,'C','罩壳制作与检修件',1,260,620,'含风道和导热垫'),
(5,'通用','M3/M4/M5 紧固件及线卡',1,95,245,'含标签与护口')]
stage=['台架','底盘','双臂','感知','联装']
budget=[['阶段','图号','品名','数量','单价低','单价高','小计低','小计高','备注']]
for i,k,name,n,lo,hi,note in parts:budget.append([stage[i-1],k,name,n,lo,hi,n*lo,n*hi,note])
save('budget.csv',budget)
sums=[[s,*[sum(r[c]for r in budget[1:] if r[0]==s)for c in [6,7]]]for s in stage]
print(sums,sum(x[1]for x in sums),sum(x[2]for x in sums))
save('phases.csv',[['阶段','低值元','高值元'],*sums])
def rows(k):return list(csv.reader((out/(k+'.csv')).open(encoding='utf-8-sig')))
d={k:rows(k)for k in ['mass','FE','thermal','transmission','D20导航','D20配送汇总','road','budget','phases','sweep','ligament','harness']}
d['baseline']=list(csv.reader((root/'docs/SIM19/BOM.csv').open(encoding='utf-8-sig')))
d['oldMass']=19.323223
d['sums']=sums
assert len(d['D20配送汇总'])==12 and len(d['road'])==100
js('data',d)
p=read('spec.json')['parts']
cuts=[['图号','零件','毛坯或端面mm','材料','专用加工要求']]
for k,r in p.items():
 if not r['make']:continue
 note='按同图号 STEP 核孔位与基准'
 if 'pocket'in r:
  hub,rim,web=r['pocket']
  note=f'双面同轴车槽 内径{hub} 外径{r["size"][0]-2*rim} 单面深{(r["size"][2]-web)/2} 腹板{web}'
 if 'skin'in r:note='周边6宽框与1.6蒙皮 以STEP识别内侧及凸台'
 if k=='P08':note='双侧铣深8.75 留2.5腹板及端部螺孔实心区 内角刀具圆角待定'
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
  limits.append([g,scale,round(peak,5),clamp,'预算内' if peak<=.98 and clamp<=5 else '超预算'])
save('spring.csv',limits)
