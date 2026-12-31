"""Mechanical interface shared by the two DFRobot-hosted vendor drawings.
Nominal fit envelope only: the supplier did not specify all cast details.
Axes +Z forward, Y up, X across. Beam centres assume the plan view on LD19 p.7.
"""
from solid import *
from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse
centres=[(-23.40,8.525),(23.40,8.525),(0,-23.395)]
def set_head(c):
 c['H09']['size']=[40,183.7,10]
 # 2.5-mm Al. Slots in underside cord routing are not mounting holes.
 edge=[[-20,-111.5],[20,-111.5],[20,22],[31,41],[31,99],[21,111.5],[-21,111.5],[-31,99],[-31,41],[-20,22]]
 c['H10'].update(size=[62,223,2.5],edge=edge,
        holes=[[x,z+72,1.60]for x,z in centres]+[[x,-106,3.4]for x in [-11,11]]+[[0,y,15]for y in [-70,-35,0]])
 c['H11'].update(kind='plate',size=[54,34.8,46.29],name='LD19 / STL-19P 安装包络',bosses=centres)
def machine(k,d):
 s=d['shape']
 if k=='H10':s=BRepAlgoAPI_Common(s,section(d['edge'],5)).Shape()
 if k=='H13':s=BRepAlgoAPI_Common(s,section(d['edge'],12)).Shape()
 if 'boltCross'in d:
  x,y,z,dia=d['boltCross']
  s=cut(s,move(cyl(dia,24),(x,y,z),'x')[0])
 if k=='H14':
  s=cut(s,cyl(3.3,12,0,0,-5.0))
  for x in [-1,1]:
   for y in [-1,1]:
    s=cut(s,section([(x*6.4,y*7.65),(x*7.65,y*6.4),(x*10,y*6.4),(x*10,y*10),(x*6.4,y*10)],22))
 if k=='H09':
  s=cut(s,box(18,140,18))
  for h in (-70,70):s=cut(s,cyl(18,18,0,h))
  for x in [-11,11]:
   for sign in [-1,1]:
    # Insert seats with flat bottom 7.5 deep. Lower row offset towards the H12 footprint.
    s=cut(s,move(cyl(4.2,8),(x,sign*(183.7/2-3.5),0),'y')[0])
 if k=='H11':
  def fuse(a,b):return BRepAlgoAPI_Fuse(a,b).Shape()
  def post(x,z,r,h,y):return move(cyl(r*2,h),(x,y,z),'y')[0]
  # 38.59 housing, 35.29 rotating window, 54 x 46.29 installed footprint.
  # Ear thickness, back connector clearance and shoulder shape are provisional.
  s=box(38.59,22.2,38.59,0,-6.30,0)
  s=fuse(s,post(0,0,35.29/2,12.6,11.1))
  for x,z in centres:
   if x:bridge=box(6,3.40,7.2,20.4*(1 if x>0 else -1),-15.70,z)
   else:bridge=box(7.2,3.4,6,0,-15.70,-20.395)
   s=fuse(s,bridge);s=fuse(s,post(x,z,3.6,3.4,-15.70))
   s=cut(s,post(x,z,1.25,7,-15.7))
   # 4.46 top clearance shown as a recess envelope. No unverified countersink angle.
   s=cut(s,post(x,z,2.23,2,-14.20))
 return s
def mount(c,plate,ink,silver):
 from copy import deepcopy
 c['P13']=deepcopy(c['P07']);c['P13'].update(name='后支柱带横孔',boltCross=[0,0,-103.5,3.4])
 c['H09'].update(size=[34,183.7,15],holes=[],window=[18,140],name='后柱双肋架')
 c['H10']['holes'][3:5]=[[x,-101.5,3.4]for x in (-11,11)]
 c['H12']['holes']=[[0,-7,17],[0,15,16]]+[[x,-22.5,3.4]for x in (-11,11)]
 c['H12']['holes']+=[[x,z+16,3.6]for x in (-14,14)for z in (-6,6)]
 # Straight bridge ends overhang the 18-mm posts by < 1 mm inside the lid recess.
 edge=[[0,-11],[19,-11],[34,-6],[123,-6],[135,-9],[151.5,-9]]
 edge=edge+[[x,-y]for x,y in reversed(edge)]
 edge=edge+[[-x,y]for x,y in reversed(edge)if x!=0]
 plate('H13','雷达后跨梁',303,22,9,[[x,z,2.5]for x in (-14,14)for z in (-6,6)]+[[x,0,4.5]for x in (-144,144)],edge=edge,color=silver)
 plate('H14','后柱端塞',15.3,15.3,20,[],color=ink,boltCross=[0,0,5,3.4],thread=[3.3,11])
 c['C04']['holes']+=[[x,z-135,3.6]for x in (-14,14)for z in (-6,6)]+[[x,-135,10]for x in (-144,144)]
 for k,dia in [('C04',3.6),('H01',3.6),('P04',2.5)]:
  c[k]['holes']+=[[x,z,dia]for x in [-33,33]for z in [-33,33]]
 c['H01']['pocket']=[32,4,4]
 c['H01']['holes']+=[[x,z,22]for x,z in [(-40,0),(40,0),(0,-40),(0,40)]]
 from math import sin,cos,pi
 c['T01']['holes']+=[[round(32.5*cos(pi*i/3),5),round(32.5*sin(pi*i/3),5),22]for i in range(6)]
 c['P05']['holes']+=[[-48,-33,33,30],[-45,48,22,24],[-50,90,16,48],[-70,-90,18,69],[36,-78,34,49],[104,-22,26],[34,24,22,45],[-35,9,32],[-107,-25,21],[-90,50,16,15],[-108,10,15]]

