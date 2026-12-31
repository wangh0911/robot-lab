from design import *
from OCP.gp import gp_Ax1
from OCP.BRepExtrema import BRepExtrema_DistShapeShape
def spin(obj,pt,axis,a):
 if a==0:return obj
 tr=gp_Trsf()
 tr.SetRotation(gp_Ax1(gp_Pnt(*pt),gp_Dir(*axis)),radians(a))
 return BRepBuilderAPI_Transform(obj,tr,False).Shape()
def pose(e,obj,angle,slide,gap,pan,tilt):
 j=e['joint']
 if j=='fixed':return obj,None
 if e['id'] in ('W32','W33','W37','W41') and slide:
  obj=spin(obj,(0,378,sqrt(288**2-84**2)+8),(1,0,0),-degrees(slide/8))
  return spin(obj,(0,382,0),(1,0,0),-angle),('drum',slide,angle)
 if e['id']=='W38' and slide:
  tr=gp_Trsf();tr.SetTranslation(gp_Vec(0,0,1.1));obj=BRepBuilderAPI_Transform(obj,tr,False).Shape()
  return spin(obj,(0,382,0),(1,0,0),-angle),('pawl',angle)
 if e['id']=='W36' and slide:
  obj=move(cyl(.8,111+slide),(218*e['side'],322.5-slide/2,sqrt(288**2-84**2)),'y')[0]
  return spin(obj,(0,382,0),(1,0,0),-angle),('tether',slide,angle)
 if j in ('head','yaw'):
  if j=='head':obj=spin(obj,(0,535,0),(1,0,0),-tilt)
  return spin(obj,(0,0,0),(0,1,0),pan),(j if tilt else 'yaw',pan,tilt)
 x,y=0,0
 if j.startswith('finger'):x=int(j[6:])*(gap-128)/2
 if j=='hand' or j.startswith('finger'):y=-slide
 if j.startswith('stage'):y=-slide*int(j[-1])/3
 if x or y:
  tr=gp_Trsf();tr.SetTranslation(gp_Vec(x,y,0));obj=BRepBuilderAPI_Transform(obj,tr,False).Shape()
 return spin(obj,(0,382,0),(1,0,0),-angle),(x,y,angle)
def sweep():
 rows=[];conflicts=[];seen=set()
 poses=[(a,0,g,0,0) for a in [0,10,20,30,40,50,60,65]for g in [66,128]]
 poses+=[(0,y,g,0,0)for y in [20,50,80,110,140,170,189,205,218] for g in (66,76,100,128)]
 poses+=[(a,0,128,p,t)for a in [0,65]for p in [-95,-75,-45,0,45,75,95]for t in [-45,-25,0,20,35]]
 # Coupled shoulder, wrist and head extrema. Keep the original 122 poses for comparison.
 poses.extend((a,y,g,p,t)for a in [5,15,25,35,45,55,65]for y in [73,146,218]for g in (66,104,128)for p,t in [(-95,-45),(-45,35),(0,0),(45,35),(95,-45)])
 for state in poses:
  shapes=[];keys=[];boxes=[];calls=0;hits=0
  for i,(s,e) in enumerate(zip(solids,entries)):
   obj,key=pose(e,s,*state)
   bb=bounds(obj) if key else static[i]
   for j,b in enumerate(boxes):
    if key==keys[j] or any(min(bb[k+3],b[k+3])-max(bb[k],b[k])<1e-5 for k in range(3)):continue
    pair=(i,j,key,keys[j])
    if pair in seen:continue
    seen.add(pair);calls+=1
    vol=intersection(obj,shapes[j])
    if vol>1e-4:
     conflicts.append([*state,e['tag'],entries[j]['tag'],vol]);hits+=1
   shapes.append(obj);boxes.append(bb);keys.append(key)
  rows.append([*state,round(max(b[4] for b in boxes),3),round(min(b[1] for e,b in zip(entries,boxes)if e['id']=='G01'),3),calls,hits])
 table(out/'sweep.csv','肩角deg,伸腕mm,净开口mm,转头deg,俯仰deg,最高mm,最低指尖mm,新增精查对,新增交叠对',rows)
 table(out/'sweep-hits.csv','肩角deg,伸腕mm,净开口mm,转头deg,俯仰deg,零件A,零件B,公共体积mm3',conflicts)
 print('SWEEP',len(rows),len(seen),len(conflicts),conflicts[:8],flush=True)
 return rows,conflicts
# Harness centerlines, including smoothed right-angle corners. Endpoint offsets are for connectors.
paths=[
 ('J01','电池至配电',4,12,[(102,134,52),(102,147,52),(102,147,86),(102,242,86),(33,242,86),(33,242,-30),(33,224,-30)]),
 ('J02','主控至头部',2,9,[(-78,230,0),(-78,267,0),(0,267,0),(0,463,0)]),
 ('J03','配电至排风',2,9,[(45,225,-35),(45,302,-35),(0,302,-35),(0,302,-133)]),
 ('J04','左肩供电',3,7,[(86,222,-31),(121,222,-31),(121,222,-13),(169,222,-13),(169,222,-31)]),
 ('J05','右肩供电',3,9,[(-25,240,-62),(-134,240,-62),(-134,218,-62),(-134,218,-31),(-173,218,-31)]),
 ('J06','右驱动',3,10,[(-62,229,58),(-62,229,86),(-99,229,86),(-99,145,86),(-99,145,-132),(-66,145,-132),(-66,92,-132),(-66,92,-146)]),
 ('J07','左驱动',3,10,[(-43,249,52),(-43,249,86),(-105,249,86),(-105,155,86),(-105,155,-135),(66,155,-135),(66,92,-135),(66,92,-149)]),
 ('J08','配电至回灌板',4,9,[(4,243,45),(-20,243,45),(-20,243,-34)]),
 ('J09','第一泄放支路',3,9,[(-87,286,-37),(-87,286,57),(-46,286,57),(-46,286,97)]),
 ('J10','冗余泄放支路',3,9,[(-50,293,-54),(-50,293,28),(38,293,28),(38,293,98)]),
 ('J11','双闸控制至左肩',2,8,[(73,282,-69),(73,308,-69),(99,308,-69),(99,308,-21),(99,324,-21)]),
 ('J12','双闸控制至右肩',2,8,[(30,287,-59),(30,321,-59),(-92,321,-59),(-92,321,-22)]),
 ('J13','雷达后柱至顶部插座',3,12,[(0,430,-198),(0,622,-198),(0,622,-26)]),
]
def roundpath(pts,r):
 import numpy as np
 P=np.array(pts,float)
 U=np.diff(P,axis=0);l=np.linalg.norm(U,axis=1);U=U/l[:,None]
 points=[pts[0]]
 for i,p in enumerate(P[1:-1]):
  a,b=U[i:i+2]
  assert abs(a@b)<1e-8 and l[i]>=r*(1 if i==0 else 2) and l[i+1]>=r
  c=p-r*a+r*b
  for t in np.linspace(0,pi/2,9):
   v=(c-r*cos(t)*b+r*sin(t)*a).tolist()
   if math.dist(points[-1],v)>.001:points.append(v)
 points.append(pts[-1])
 return points
def wirecheck():
 from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge
 cables=[];prev=[];rows=[]
 for key,label,diameter,R,pts in paths:
  line=roundpath(pts,R);length=0;clear=1000;closest='';collisions=set()
  edges=[]
  for a,b in zip(line,line[1:]):
   length+=math.dist(a,b)
   if math.dist(a,b)<.00001:continue
   edge=BRepBuilderAPI_MakeEdge(gp_Pnt(*a),gp_Pnt(*b)).Edge()
   bb=bounds(edge)
   for tag,shape,bx,r in [(e['tag'],s,bd,0)for e,s,bd in zip(entries,solids,static)]+prev:
    if any(max(bb[i]-bx[i+3],bx[i]-bb[i+3])>diameter/2+r+min(clear if clear>0 else 1,30)for i in range(3)):continue
    q=BRepExtrema_DistShapeShape(edge,shape)
    assert q.IsDone()
    d=q.Value()-diameter/2-r
    if d<0:collisions.add(tag)
    if d<clear:clear=d;closest=tag
   edges.append((key,edge,bb,diameter/2))
  prev+=edges
  print('WIRE',key,round(clear,2),closest,collisions,flush=True)
  rows.append([key,label,diameter,R,round(length,2),math.ceil(length*1.15+30),round(clear,3),closest,' '.join(sorted(collisions))])
  cables.append(dict(key=key,name=label,d=diameter,r=R,path=line,gap=clear,length=length,part=closest))
 table(out/'harness.csv','编号,走向,外径mm,弯曲半径mm,轴线长mm,预留长mm,最小净距mm,最近零件,冲突',rows)
 dump(site/'harness.json',cables)
if __name__=='__main__':
 build()
 static=[bounds(x)for x in solids]
 if '--wire' in sys.argv:wirecheck()
 else:sweep()
