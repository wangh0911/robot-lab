"""XL650-24K positive torque transfer and anti-rotation cage.
Local round-part +z points inboard on either side. The key blocks and their own
pockets are explicit. Nominal clearances are for CAD. Functional fit is gauged.
"""
from solid import *
from math import sqrt
from OCP.gp import gp_Ax1
# key, shaft, hub, length, width, slot floor R, centre along shaft local z,
# housing centre x or y, service Nm, hub bearing screening allowable MPa
keys=[
 ('K01','S04','B06',7.8,3,3.195,64,114,4.12,210),
 ('K02','S04','S10',11.8,3,3.195,5,173,5.3,130),
 ('K03','S04','A02',24,3,3.195,-40,218,5.3,130),
 ('K04','B04','B05',7.8,2,2.795,-8.5,114,1.3,210),
 ('K05','B04','B07',4.3,2,2.795,8,97.5,1.3,210),
 ('K06','S07','S19',2.9,2,2.795,26,336,.255,210),
 ('K07','T04','T01',32,3,3.20,-16.5,190,.88,12)]
def modify_parts(catalog,plate,shaft,grid,amber,teal):
 for k,sh,h,l,w,b,z,x,*_ in keys:
  plate(k,h+' 传力平键',w-.006,w,l,[],material='钢',color=amber)
  catalog[sh].setdefault('keyways',[]).append([k,w,b,z,l+.10])
  catalog[h]['keyseat']=[k,w,b,w+b+.14]
 shaft('K08','轮缘止转圆柱销',2.49,0,11.8,material='钢',color=amber)
 for k in ['S06','S10']:catalog[k]['splitPins']=[[round(19.495*cos(radians(q)),6),round(19.495*sin(radians(q)),6),2.50] for q in [30,150,270]]
 catalog['S19'].update(name='键接摩擦盘')
 # 4 tie rods bind the floating pressure stack. Bow spring reaction closes in the cage.
 catalog['S21']['holes']+=grid(9.9,11.3,2.7)
 catalog.pop('S22')
 plate('S22','预压锁紧顶座',26,29,4,grid(9.9,11.3,2.7)+[[0,0,8.6]],color=teal)
 catalog['S17']['holes']+=[[u,15,2.3]for u in (-7,7)]
 shaft('S25','导向拉栓光杆',2.48,0,22,material='钢',color=amber)
 shaft('S26','抗转定位套',4,2.3,3,material='钢',color=teal)
 shaft('S27','抗转螺钉光杆',1.99,0,12,material='钢',color=amber)
 # Direct spindle / ring fixed together. Worm and shaft are regions of one turned part.
def machine(k,d):
 s=d['shape']
 for _,w,r,z,l in d.get('keyways',[]):
  s=cut(s,box(w,5,l,0,r+2.5,z))
 if 'keyseat' in d:
  _,w,r,top=d['keyseat']
  # The shaft key is clocked vertically at home. A02 holes keep the arm clock angle.
  cutter=box(w+.012,top,d['size'][2]+4,0,top/2,0)
  if k=='A02':
   tr=gp_Trsf()
   tr.SetRotation(gp_Ax1(gp_Pnt(0,0,0),gp_Dir(0,0,1)),atan2(84,sqrt(288**2-84**2)))
   cutter=BRepBuilderAPI_Transform(cutter,tr,True).Shape()
  s=cut(s,cutter)
 for x,y,h in d.get('splitPins',[]):s=cut(s,cyl(h,16,x,y))
 if k=='S22':
  for z in (-7,7):s=cut(s,move(cyl(2.1,34),(0,z,0),'x')[0])
 return s
def attach(s,add,cat):
 for k,sh,h,l,w,b,z,x,*_ in keys:
  if sh=='S07':add(k,173*s,x,-31.2+b+w/2,'y')
  else:
   Y,Z={'S04':(382,0),'B04':(349.2,0),'T04':(65,-165)}[sh]
   add(k,x*s,Y+b+w/2,Z,'x',joint='shoulder' if sh=='S04' else 'fixed')
 for z,y,_ in cat['S10']['splitPins']:add('K08',173*s,382+y,z,'x',joint='shoulder')
 for x in [-9.9,9.9]:
  for z in [-11.3,11.3]:add('S25',173*s+x,341,-31.2+z,'y')
 for z in [-7,7]:
  add('S26',187.5*s,350,-31.2+z,'x')
  add('S27',186*s,350,-31.2+z,'x')
def flip(k,x,d,obj,mat):
 if x<0 and k in ('S04','T04','B04'):
  for i in (0,2,4,6,8,10):mat[i]*=-1
  tr=gp_Trsf();tr.SetValues(*mat)
  obj=BRepBuilderAPI_Transform(d['shape'],tr,True).Shape()
 return obj,mat
