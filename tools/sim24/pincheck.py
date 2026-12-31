"""XL22 connector rows against ESP32-S3-DevKitC-1-N16R8 v1.1.
The footprint and exported symbols are checked independently of the C++ declarations.
No external connection or serial I/O.
"""
from balance import *
from hashlib import sha256
def rows(n):return list(csv.reader((out/(n+'.csv')).open(encoding='utf-8-sig')))[1:]
def check():
 fw=root/'firmware/sim24'
 pin=[r for r in rows('control/pins')if r[0]=='A1']
 symbols=[r for r in rows('control/verified')if r[0]=='A1']
 assert len(pin)==len(symbols)==44
 j1=['3V3','3V3','RST',4,5,6,7,15,16,17,18,8,3,46,9,10,11,12,13,14,'5V','GND']
 j3=['GND',43,44,1,2,42,41,40,39,38,37,36,35,0,45,48,47,21,20,19,'GND','GND']
 design=dict(zip(range(4,8),['PWM0','PWM1','PWM2','PWM3']))
 design.update(dict(zip(range(15,19),['PWM4','PWM5','PWM6','PWM7'])))
 design.update({8:'SDA',9:'LOAD',10:'CLK_IN',11:'DATA',12:'CLK',13:'LATCH',14:'SENSE',
                43:'TX',44:'RX',1:'LTX',2:'LRX',42:'RB',41:'RA',40:'LB',39:'LA',48:'SCL',47:'RUN',21:'STOP'})
 data=[['脚号','排针','功能','XL22 网络','横坐标mm','纵坐标mm','核对','约束说明']]
 for n,gp in enumerate(j1+j3):
  j=n%22;slot=('J1.'if n<22 else 'J3.')+str(j+1)
  id=str(n+1);r,=[r for r in pin if r[1]==id];s,=[s for s in symbols if s[1]==id]
  assert s[2]==slot and abs(float(r[2])-(35.57 if n<22 else 58.43))<1.e-6 and abs(float(r[3])-(3.8+j*2.54))<1.e-6
  actual='NC'if r[-1].startswith('NC_')else r[-1]
  expect=design.get(gp,gp if gp in ('3V3','5V','GND')else 'NC')
  assert r[-1]==s[3] and actual==expect,(r,slot,actual,expect)
  reason='供电和 USB 回流待核'if gp in ['3V3','5V','GND']else '空置' if actual=='NC' else '只核网络，未测电平'
  if gp in (35,36,37):reason='八线存储器保留，必须空置'
  if gp==38:reason='v1.1 板载 RGB，保持空置'
  if gp==48:reason='本版 SCL。v1.0 板载 RGB 占用，禁止混装'
  if gp in (0,3,45,46):reason='启动绑带脚，不接负载'
  if gp in (19,20):reason='原生 USB，不分配给驱动'
  if gp in (39,40,41,42):reason='编码器输入，不得同时使用外部 JTAG'
  if gp in (43,44):reason='UART0 调试与外接通信互斥'
  if gp==47:reason='运行许可须外部默认拉低。检查程序无执行器输出'
  if gp==21:reason='停止反馈。硬件停机路径须独立'
  data.append([id,slot,'GPIO'+str(gp) if isinstance(gp,int) else gp,actual,r[2],r[3],'一致',reason])
 save('pins24.csv',data)
 pinset=','.join(str(i) for i in design)
 (fw/'src/pins24.h').write_text('#pragma once\n// Derived from pins24.csv. Audit values only.\nstatic constexpr unsigned char reviewedPins[] = {'+pinset+'};\nstatic_assert(sizeof reviewedPins == '+str(len(design))+', "pin inventory changed");\n',encoding='ascii')
 print('XL22 v1.1',len(pin),'positions.',len(design),'logic assignments. Header generated.')
if __name__=='__main__':check()
