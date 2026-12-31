"""48-position spring-inserted radial dog. W32/W33/W37/W41 rotate as one unit.
W35 cavity reserves a release mechanism and return spring, W42 a take-up spring.
"""
from solid import *
from math import radians
def parts(c,plate,shaft,amber,teal):
 pts=[];pitch=2*pi/48
 for n in range(48):
  for a,r in [(-.039,11),(-.039,10.25),(.039,10.25),(.039,11)]:
   pts.append([r*cos(n*pitch+a),r*sin(n*pitch+a)])
 c['W33'].update(name='48 槽止跌轮',edge=pts,make=True,material='钢')
 c['W35'].update(name='弹簧锁舌导座及退爪器')
 shaft('W37','止跌传力销',1.99,0,21,material='钢',color=amber)
 plate('W38','径向止跌锁舌',6.6,4,2.8,[],material='钢',color=amber)
 c['W38']['edge']=[[-3.3,-.27],[-2.4,-.27],[-1.35,-2],[3.3,-2],[3.3,2],[-1.35,2],[-2.4,.27],[-3.3,.27]]
 shaft('W39','退爪器隔套',3.2,2.2,2,material='钢',color=teal)
 shaft('W40','退爪器安装杆',1.98,0,9,material='钢',color=amber)
 shaft('W41','收绳簧转盘',15,5.04,3,material='铝合金',color=teal)
 shaft('W42','收绳平簧仓',19,5.20,4,material='卷簧组件',make=False,color=teal)
 for k in ['W32','W33','W41']:c[k]['holes']=[[0,v,2]for v in (-5.12,5.12)]
 c['W31']['holes']+=[[13.5,4+v,2.20]for v in (-5,5)]
def machine(k,d):
 s=d['shape']
 if k=='W33':
  s=cut(section(d['edge'],3),cyl(5.02,6))
  for u,v,r in d['holes']:s=cut(s,cyl(r,6,u,v))
 if k=='W38':s=section(d['edge'],2.8)
 if k=='W35':
  s=cut(s,box(3.1,4.15,10,5,0,-5))
  for y in (-5,5):s=cut(s,move(cyl(2.10,7),(6,y,-7.5),'x')[0])
 return s
def attach(arm,tip):
 for v in [-5.12,5.12]:arm('W37',0,378+v,tip+8,joint='stage0')
 arm('W38',9,378,tip+8+13.7,joint='stage0')
 for v in [-5,5]:
  arm('W39',14,378+v,tip+21.5,joint='stage0')
  arm('W40',12,378+v,tip+21.5,joint='stage0')
 arm('W41',-9,378,tip+8,joint='stage0')
 arm('W42',-12.8,378,tip+8,joint='stage0')
