"""P5, flat printed service covers. All dimensions in mm. Local u forward, v up."""
import sys,itertools,struct,math,csv,json
from pathlib import Path
from collections import Counter
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sim19'))
from solid import *
from OCP.gp import gp_Ax1,gp_Dir
from OCP.BRepExtrema import BRepExtrema_DistShapeShape
from OCP.ShapeUpgrade import ShapeUpgrade_UnifySameDomain
D=root/'docs/SIM26'
D.mkdir(exist_ok=True)
def save(key,h,data):
 with (D/(key+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f);w.writerow(h.split(','));w.writerows(data)
def read(path):
 r=STEPControl_Reader();assert r.ReadFile(str(path))==IFSelect_RetDone;r.TransferRoots();return r.OneShape()
def join(items):
 b=BRep_Builder();s=TopoDS_Compound();b.MakeCompound(s)
 for item in items:b.Add(s,item)
 return s
def clean(o):
 op=ShapeUpgrade_UnifySameDomain(o,True,True,False);op.Build();return op.Shape()
def flip(o):
 t=gp_Trsf();t.SetRotation(gp_Ax1(gp_Pnt(0,0,0),gp_Dir(1,0,0)),math.pi)
 return BRepBuilderAPI_Transform(o,t,True).Shape()
def opposite_print(o):
 # Mirror v on the bed so that the 180-degree installation turn preserves the upper notch.
 t=gp_Trsf();t.SetMirror(gp_Ax2(gp_Pnt(0,0,0),gp_Dir(0,1,0)))
 return BRepBuilderAPI_Transform(o,t,True).Shape()
def gap(a,b):
 m=BRepExtrema_DistShapeShape(a,b);assert m.IsDone();return m.Value()
def prism(path,thickness,z=0):
 return move(section(path,thickness),(0,0,z+thickness/2))[0]
def clip(a,b):return BRepAlgoAPI_Common(a,b).Shape()
def skin(t=.8,rim=4.8,ribs=4):
 # Preserve 298 x 156 outer face, 4 mm flange depth and shoulder cutout.
 plate=cut(box(298,156,4,0,0,2),box(298-2*rim,156-2*rim,5,0,0,t+2.5))
 # 1.6 mm bond land, 1.2 x 2.4 ribs. All continuous with first layer.
 for o in [box(18,152,1.6,18,0,.8)]+[box(296,1.2,2.4,0,y,1.2)for y in ([-24,24] if ribs else [])]+[box(1.2,132,2.4,x,12,1.2)for x in ([-58.3,-4.1] if ribs==4 else [])]:
  plate=BRepAlgoAPI_Fuse(plate,o).Shape()
 return clean(cut(plate,box(53,134,10,-31.2,13,2)))
def halves(p,g=.4,sample=False):
 # Offset both slopes along their normals, avoid undersizing the clearance.
 ytop=18 if sample else 80
 shapes=[]
 for sign,edge in [(-1,-155),(1,155)]:
  d=sign*g/2;path=[(edge,-ytop),(14+d,-ytop)]
  for y in ([0] if sample else [-49,0,49]):
   for x,w in ((14,6),(22,9)):
    offset=w+d*math.hypot(1,3/8)+(x-14+d)*3/8-(x-14)*3/8
    path.append((x+d,y-offset))
   path.extend([(x,2*y-v)for x,v in reversed(path[-2:])])
  path.extend([(14+d,ytop),(edge,ytop)])
  if sign==1:path.reverse()
  shapes.append(clean(clip(p,prism(path,10,-2))))
 assert abs(gap(*shapes)-g)<1e-5,(gap(*shapes),g)
 return shapes
def stl(o,name):
 # Independent binary mesh audit: closed oriented edges and positive volume.
 g=mesh(o);v=np.asarray(g['pos'],dtype=float).reshape(-1,3);v-=v.min(axis=0)
 faces=v[np.array(g['idx']).reshape(-1,3)]
 edges=Counter();total=0
 with (D/(name+'.stl')).open('wb')as f:
  f.write(b'XL650 P5 / mm / CAD ONLY'.ljust(80,b' ')+struct.pack('<I',len(faces)))
  for a,b,c in faces:
   n=np.cross(b-a,c-a);norm=np.linalg.norm(n);assert norm>1.e-8
   total+=a.dot(n)/6
   for p,q in [(a,b),(b,c),(c,a)]:edges[tuple(p),tuple(q)]+=1
   f.write(struct.pack('<12fH',*(n/norm),*a,*b,*c,0))
 assert all(n==1 and edges[b,a]==1 for (a,b),n in edges.items()),name
 assert abs(total-volume(o))<.1,(name,total,volume(o))
 return [name,*np.round(v.max(axis=0),3),len(faces),round(total,3),round(total*.00105,4)]
def panels():
 ref=read(root/'docs/SIM24/parts/C03.step')
 assert abs(volume(ref)-54450)<.001
 forms=[];files=[];world={};patch={};summary=[];old=2*volume(ref)*.00105
 for t,ribs in [(.8,0),(.8,2),(1,2),(.8,4)]:
  parts=halves(skin(t,ribs=ribs))
  net=sum(volume(p)for p in parts)*.0021
  forms.append([t,ribs,round(net,4),round(net+3,4),round(old-net-3,4)])
 save('variants','面厚mm,每侧筋数,两侧材料g,含拼接预留g,相对旧件减重g',forms)
 for code,sign in [('C03',1),('C08',-1)]:
  for j,p in enumerate(halves(skin())):
   k=code+('-A' if j==0 else '-B')
   printable=p if sign==1 else opposite_print(p)
   files.append(stl(printable,k))
   local=move(printable if sign==1 else flip(printable),(0,0,-2*sign))[0]
   assert intersection(local,box(53,134,10,-31.2,13,0))<1.e-6
   assert intersection(local,read(root/('docs/SIM24/parts/'+code+'.step')))>0.80*volume(local)
   patch[k]=dict(mesh(local),color='148984' if j==0 else 'f6af47')
   placed=move(local,(157*sign,266,0),'x')[0];world[k]=placed
   export(D/(k+'.step'),local,1)
   prop=GProp_GProps();BRepGProp.VolumeProperties_s(placed,prop)
   summary.append([k,round(volume(p)*.00105,6),*prop.CentreOfMass().Coord()])
 for g in [.2,.4,.6]:
  a,b=halves(box(46,32,1.6,18,0,.8),g,True)
  pair=join([a,move(b,(5,0,0))[0]])
  files.append(stl(pair,'fit-'+str(round(g*100))))
 for side in ['A','B']:
  a,b=[r for r in summary if r[0].endswith(side)]
  assert abs(a[2]+b[2])<1.e-5 and abs(a[3]-b[3])+abs(a[4]-b[4])<1.e-5
 export(D/'P5-covers.step',join(world.values()),4)
 save('print','零件,长mm,宽mm,高mm,三角面,体积mm3,ABS估重g',files)
 save('moments','图号,质量g,Xmm,Ymm,Zmm',summary)
 new=sum(x[1]for x in summary)+3
 # 1.5 g per side allowance at each seam. Only the side panels change.
 data=dict(old=old,new=new,delta=(new-old)/1000,sy=(sum(r[1]*r[3]for r in summary)+3*266-old*263.1441322314)/1e6,sz=(sum(r[1]*r[4]for r in summary)+3*18-old*4.5553719008)/1e6)
 print(data,files,flush=True)
 for k,v in [('shell26',patch),('mass26',data)]: (root/'web'/(k+'.mjs')).write_text('export default '+json.dumps(v,separators=(',',':')),'utf8')
 return world
def assembly(world):
 original=read(root/'docs/SIM24/BR/damper/tube/XL650-24D-P3.step')
 it=TopExp_Explorer(original,TopAbs_SOLID);neighbours=[];seen=0;gone=0
 while it.More():
  p=it.Current();it.Next();seen+=1
  x,y,z,u,v,w=bounds(p)
  if u<154 or x>160:
   if u<-160 or x>-154:continue
  if v<187 or y>345 or z>150 or w< -150:continue
  if abs(volume(p)-54450)<.001 and abs(w-z-298)<.01:
   gone+=1;continue
  neighbours.append((seen,p,[x,y,z,u,v,w]))
 assert gone==2,(seen,gone)
 rows=[]
 for k,p in world.items():
  r=bounds(p)
  for i,q,b in neighbours:
   if any(r[j+3]+1<b[j] or b[j+3]+1<r[j] for j in range(3)):continue
   d=gap(p,q);vol=intersection(p,q)if d<1.e-5 else 0
   rows.append([k,i,round(d,5),round(vol,6)])
 for (k,p),(j,q) in itertools.combinations(world.items(),2):
  rows.append([k,j,round(gap(p,q),5),round(intersection(p,q),6)])
 save('fit','零件,邻件或原STEP序号,距离mm,交叠mm3',rows)
 print('solids',seen,'pairs',len(rows),'overlap',[r for r in rows if r[3]>1e-5],flush=True)
 assert len(rows)>6 and max(r[3]for r in rows)<1.e-5
if __name__=='__main__':
 import numpy as np
 world=panels()
 if '--quick' not in sys.argv:assembly(world)
