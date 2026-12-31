"""Separate mainland purchasability evidence, pricing, and procurement approval.
Only reads saved public-source references. No cookies, accounts or orders.
"""
from balance import *
from decimal import Decimal as D
from collections import Counter
def rows(k):
 with (out/(k+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
# Drawing submission, product sale and reference manuals are different forms of evidence.
ref=set("MCU11 DGM MSHIP SMCD B02D RXD STLD LASD PTECH TTECH DTECH MTECH DTECH2 FTECH WTECH ZREF DRVD 40STD E180D".split())
removed=set('SBL CUMT'.split())
reserve=set('NOLD B69I LEESPR C1 C1D LD14 TOFT FSRT DEPTH UBEC'.split())
order=set('MCU FIT DRI LAS CAM B68 CTL CTLM CTLQ REF DRV DRVQ SW F10 F5 F3 TV FLY SCH ZD CAP J2 J4 K1 ADC PWM 595 165 INA TOF IMU VOICE SER ZH PRE BLD BUCK BOOST MAG MICRO FSR LED AMP QH QL DCOIL ZCOIL DRV110 DRV110Q'.split())
custom=set('BELT WORM GEAR BAT DISC SPR CNC SHIM ROPE LIFT COILSPR DT4 40CR'.split())
# One primary path per budget line. Store follow-up evidence and blanks separately.
def run():
 chan={r[0]:r for r in rows('channels')}
 items=rows('budget')
 used={k:[v[0]for v in items if k in v[5].split()]for k in chan}
 assert len(items)==50
 table=[['编号','型号或规格','品牌类别','国内渠道或资料','证据用途','涉及主表项号','页面单价元','采购前必须核对','网页']]
 def role(k):
  if k in removed:return '排除或反例'
  if k in ref:return '资料与规则'
  if k=='VERIFY':return '供货未核'
  if k in reserve:return '仅作备选'
  if k in order:return '可查商品或规格'
  if k in custom:return '国内加工或材料'
  return '厂商与系列线索'
 for k,r in chan.items():
  if k!='VERIFY':assert r[-1].startswith(('https://','http://')),(k,r)
  table.append([k,*r[1:4],role(k),' '.join(used[k]),r[5],r[6],r[-1]])
 save('domestic.csv',table)
 from onshore import review
 review(table, rows('quote-split'), save)
 plan=[['项号','内容','数量','预算中位元','核对状态','优先核实','首要缺口','其他依据','国内入口','采购状态']]
 extra={
 '01':'锁定乐鑫 N16R8、v1.1 版与双排 22 针。v1.0 的 GPIO48 与 XL22 的 SCL 冲突。',
 '02':'按 XL22 完整贴件表复核。加工入口只证明服务范围，未确认带料、焊接和检测。',
 '03':'实际接线、制动模式、回灌路径、峰值和持续电流均需验收。',
 '07':'同料号可向立创核价。单独按得捷人民币订购需先核最低订购金额。',
 '08':'须为 TC4420CPA 非反相 PDIP。排除后缀不同的封装或反相型号。核得捷门槛。',
 '09':'桑德斯南京可追溯原厂，须 DO-201AD 轴向版，拒用 C36499371 贴片。核得捷起订额。',
 '14':'必须补齐两个独立切断通道、预充、熔焊反馈、强制断开触点及独立比较器料号。',
 '15':'只接受带保护的成品包配套充电器。需要尺寸、额定能量、放电、回灌和合规文件。',
 '17':'厂家页面给出堵转，不代表 0.88 N·m 可持续，需核轴、轮毂与温升。',
 '19':'P13 孔距、H13 跨梁、H14 端塞，提供立柱内角实测图并验螺纹与防松。',
 '23':'制动开关、轴长及输出端配合须确认，真实负载下测启动和减速温升。',
 '24':'210 比 1 和 298 比 1 不可混发。厂家功率与转矩标注须书面确认。',
 '29':'REB18 / 40LE 仅系列及尺寸确认。需要转子、成品后缀、响应和动态制动数据。',
 '31':'E10 仍是模块方案，两片 DRV110PWR 有参考价，仍需比较器定型、电流标定、异常关断与热验证。',
 '36':'W35-C 为按图组合件，磁材、绕线、套筒、末端、锁舌和回位簧成对验证。',
 '38':'位置、夹持力、锁舌和失电确认分别需要器件、标定、失效诊断及通道分配。',
 '39':'国内渠道存在两个雷达版本。按本体标签、针序、孔位与数据帧核实，配件单不能代替铭牌。',
 '40':'联网拍摄板仅支持单目路线。真实 RGB-D 识别另核深度来源、算力、电源和总质量。',
 '41':'反馈舵机不得换为无反馈版本。实测安装、负载、堵转和供电瞬态。',
 '48':'逐个核对壳体端子、线径、插拔、锁扣与工具，不把同间距当作可配对。',
 '50':'分批运费、耗材与工装预算。未包含代工人工、认证、重开模和临时增项。'}
 for row in items:
  k,_,_,name,n,src,kind,low,mid,high,via,note,url=row
  head,*rest=src.split()
  assert head not in ref|removed|reserve
  if kind=='标价':state='标价待核实发'
  elif head=='VERIFY':state='费用预留'
  elif kind=='定制' or head in custom:state='需出图或定制'
  elif 'VERIFY' in rest:state='组合项未定型'
  else:state='需核型号与报价'
  plan.append([k,name,n,mid,state,head,extra.get(k,note),' '.join(rest),url,'未下单'])
 save('qualification.csv',plan)
 G=[['订购情景','台数','得捷用量元','假定起订额元','差额元','单台用料中位元','需准备合计元','摊至每台元','说明']]
 cost=D(rows('stage')[-1][2])
 dig=sum(D(q[4])for q in rows('quote-split')if q[1]in('CTLQ','DRVQ','FLY'))
 assert dig==D('55.08')
 for count in (1,2,3,5,6,10):
  total=cost*count;line=count*dig;delta=max(D(0),D('300')-line)
  G.append(['单独人民币订单',count,line,300,delta,cost,total+delta,round((total+delta)/count,2),'仅表示需要覆盖的金额。差额不得视为零件耗用或要求购买无关物料。'])
 G.append(['国内另询同料号',1,dig,'待核','待核',cost,'待报价','待报价','立创 LM393P、TC4420CPA 和桑德斯原厂轴向 SB10100。未取得小单报价，不预扣差额。'])
 save('cash.csv',G)
 print('Domestic',len(chan),Counter(r[4]for r in plan[1:]),'one unit',G[1][6])
if __name__=='__main__':run()
