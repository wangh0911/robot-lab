"""Install two W35-C cartridges at the unchanged external interfaces.
Static STEP round trip, stroke against both sets of fixed hardware and tooth phase.
"""
from design import *
from balance import save
from cartridge import assemble
from OCP.BRepExtrema import BRepExtrema_DistShapeShape
from OCP.gp import gp_Ax1
from math import sqrt,radians
def main():
 build()
 keep=[(e['tag'],s,bounds(s))for e,s in zip(entries,solids)if e['id']not in ('W35','W38')]
 before=read_before()
 assert len(keep)==403 and not before['hits']
 output=[['行程mm','侧','插装件数','外部细查','相交数','槽轮相位数','轮舌最小间隙mm','最小导向间隙mm']]
 install=[['代号','侧','Xmm','Ymm','Zmm','备注']]
 shape=TopoDS_Compound();b=BRep_Builder();b.MakeCompound(shape)
 for _,s,_ in keep:b.Add(shape,s)
 for step in range(12):
  stroke=step/10
  sub=assemble(stroke)
  for side in (1,-1):
   c=next(e['mat'] for e in entries if e['side']==side and e['id']=='W35')
   xx,yy,zz=c[3],c[7],c[11]-9
   new={k:move(s,(xx,yy,zz))[0]for k,_,s,*_ in sub}
   n=0;collisions=[]
   for k,s in new.items():
    if step==0:
     b.Add(shape,s)
     install.append([k,side,xx,yy,round(zz,7),'子件原坐标统一平移，替换W35、W38'])
    bb=bounds(s)
    for tag,ss,a in keep:
     if any(min(a[i+3],bb[i+3])-max(a[i],bb[i])<1e-5 for i in range(3)):continue
     n+=1
     vol=intersection(s,ss)
     if vol>1e-4:collisions.append((k,tag,vol))
   wheel=next(s for k,s,_ in keep if k==('W33-1'if side==1 else'W33-2'))
   dog=new['W38-C']
   angles=[0]if step<7 else [j*7.5/24 for j in range(25)]
   gaps=[]
   for a in angles:
    t=gp_Trsf();t.SetRotation(gp_Ax1(gp_Pnt(0,yy,zz-12),gp_Dir(1,0,0)),radians(a))
    w=BRepBuilderAPI_Transform(wheel,t,False).Shape()
    gaps.append(BRepExtrema_DistShapeShape(dog,w).Value())
   liner=BRepExtrema_DistShapeShape(new['C02'],dog).Value()
   assert not collisions and min(gaps)>.0001 and liner>.008,(step,side,collisions,min(gaps),liner)
   output.append([stroke,side,len(new),n,len(collisions),len(angles),round(min(gaps),6),round(liner,6)])
  print('stroke',stroke,output[-1],flush=True)
 save('W35-C/install.csv',install);save('W35-C/sweep.csv',output)
 restored=export(out/'XL650-24C.step',shape,len(keep)+len(install)-1)
 assert abs(volume(shape)-volume(restored))<.01
 assert abs(bounds(restored)[4]-bounds(restored)[1]-650)<.01
 print('restored',len(keep)+len(install)-1,bounds(restored),flush=True)
def read_before():return json.loads((out/'spec.json').read_text(encoding='utf-8'))
if __name__=='__main__':main()
