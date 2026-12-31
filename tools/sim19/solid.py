"""SIM19 parametric assembly kernel, units mm. +X left, +Y up, +Z forward."""
import sys,csv,json,math
from pathlib import Path
from math import pi,sin,cos,sqrt,atan2,radians,degrees
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'tmp/cad15'))
out=root/'docs/SIM19'
site=root/'web/sim19'
for folder in (out/'parts',site):folder.mkdir(exist_ok=True,parents=True)
from OCP.gp import gp_Pnt,gp_Ax2,gp_Dir,gp_Trsf
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox,BRepPrimAPI_MakeCylinder,BRepPrimAPI_MakePrism
from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform,BRepBuilderAPI_MakePolygon,BRepBuilderAPI_MakeFace
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common,BRepAlgoAPI_Cut,BRepAlgoAPI_Fuse
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRep import BRep_Builder,BRep_Tool
from OCP.TopoDS import TopoDS_Compound,TopoDS
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID,TopAbs_FACE,TopAbs_REVERSED
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.STEPControl import STEPControl_AsIs,STEPControl_Writer,STEPControl_Reader
from OCP.IFSelect import IFSelect_RetDone
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopLoc import TopLoc_Location
from OCP.gp import gp_Vec
def volume(shape):
 prop=GProp_GProps()
 BRepGProp.VolumeProperties_s(shape,prop)
 return abs(prop.Mass())
def bounds(s):
 b=Bnd_Box()
 BRepBndLib.AddOptimal_s(s,b,False,False)
 return [f() for p in (b.CornerMin(),b.CornerMax())for f in [p.X,p.Y,p.Z]]
def box(w,h,t,x=0,y=0,z=0):
 return BRepPrimAPI_MakeBox(gp_Pnt(x-w/2,y-h/2,z-t/2),w,h,t).Shape()
def cyl(d,h,x=0,y=0,z=0):
 return BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(x,y,z-h/2),gp_Dir(0,0,1)),d/2,h).Shape()
def cut(a,b):
 op=BRepAlgoAPI_Cut(a,b)
 assert op.IsDone()
 return op.Shape()
def section(pts,t):
 path=BRepBuilderAPI_MakePolygon()
 for u,v in pts:path.Add(gp_Pnt(u,v,-t/2))
 path.Close()
 return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(path.Wire()).Face(),gp_Vec(0,0,t)).Shape()
def circuit(wheels,offset=0):
 # Ordered extremal circles in the (forward, vertical) plane.
 angles=[]
 for i,(x,y,r) in enumerate(wheels):
  X,Y,R=wheels[(i+1)%len(wheels)]
  angles.append(atan2(Y-y,X-x)-math.asin((R-r)/math.hypot(Y-y,X-x)))
 pts=[]
 for i,(x,y,r) in enumerate(wheels):
  a,b=angles[i-1],angles[i]
  while b<=a:b+=2*pi
  n=math.ceil((b-a)*22)
  for j in range(n+1):
   t=a+(b-a)*j/n
   pts.append((x+(r-offset)*sin(t),y-(r-offset)*cos(t)))
 return pts
def move(shape,xyz,axis='z',angle=0):
 a=radians(angle);c=cos(a);s=sin(a)
 # u, v, normal, as column vectors
 rows={'z':[[c,-s,0],[s,c,0],[0,0,1]],'x':[[0,0,-1],[s,c,0],[c,-s,0]],'y':[[c,-s,0],[0,0,-1],[s,c,0]]}[axis]
 matrix=[v for row,t in zip(rows,xyz)for v in (*row,t)]
 tr=gp_Trsf();tr.SetValues(*matrix)
 return BRepBuilderAPI_Transform(shape,tr,True).Shape(),matrix
def export(name,shape,n):
 assert BRepCheck_Analyzer(shape).IsValid(),name
 wr=STEPControl_Writer()
 assert wr.Transfer(shape,STEPControl_AsIs)==IFSelect_RetDone
 assert wr.Write(str(name))==IFSelect_RetDone
 rd=STEPControl_Reader()
 assert rd.ReadFile(str(name))==IFSelect_RetDone
 rd.TransferRoots();s=rd.OneShape()
 assert BRepCheck_Analyzer(s).IsValid(),name
 it=TopExp_Explorer(s,TopAbs_SOLID)
 i=0
 while it.More():i+=1;it.Next()
 assert i==n,(name,i,n)
 return s
def mesh(s):
 BRepMesh_IncrementalMesh(s,.09,False,.25,False)
 xyz=[];ix=[]
 exp=TopExp_Explorer(s,TopAbs_FACE)
 while exp.More():
  face=TopoDS.Face(exp.Current());loc=TopLoc_Location()
  tri=BRep_Tool.Triangulation_s(face,loc);start=len(xyz)//3
  for i in range(1,tri.NbNodes()+1):
   p=tri.Node(i).Transformed(loc.Transformation())
   xyz.extend([round(p.X(),4),round(p.Y(),4),round(p.Z(),4)])
  for i in range(1,tri.NbTriangles()+1):
   a,b,c=tri.Triangle(i).Get()
   if face.Orientation()==TopAbs_REVERSED:b,c=c,b
   ix.extend([start+a-1,start+b-1,start+c-1])
  exp.Next()
 return dict(pos=xyz,idx=ix)
def dump(path,data):path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
def table(path,headers,rows):
 with path.open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(headers.split(','));w.writerows(rows)
def intersection(a,b):
 op=BRepAlgoAPI_Common(a,b)
 assert op.IsDone()
 return volume(op.Shape())
def check(solids,labels):
 checks=0;hits=[];bb=[bounds(x) for x in solids]
 for i,a in enumerate(bb):
  for j,b in enumerate(bb[:i]):
   if any(min(a[k+3],b[k+3])-max(a[k],b[k])<1e-5 for k in range(3)):continue
   checks+=1
   v=intersection(solids[i],solids[j])
   if v>1e-4:hits.append([labels[i],labels[j],round(v,6)])
 return checks,hits
def part_shape(d):
 kind=d['kind'];s=d['size']
 if kind=='round':
  dia,bore,t=s
  shape=cyl(dia,t)
  if bore:shape=cut(shape,cyl(bore,t+2))
 elif kind=='belt':
  return cut(section(circuit(d['profile']),s[2]),section(circuit(d['profile'],d['depth']),s[2]+2))
 else:
  w,h,t=s;shape=box(w,h,t)
  if kind=='tube':
   a=d['wall'];shape=cut(shape,box(w-2*a,h-2*a,t+2))
 for x,y,dia,*slot in d['holes']:
  span=slot[0] if slot else 0
  for u in ([-span/2,span/2] if span else [0]):shape=cut(shape,cyl(dia,t+2,x+u,y))
  if span:shape=cut(shape,box(span,dia,t+2,x,y))
 return shape
