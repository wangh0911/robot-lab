"""Optional offline geometry export, after node tools/assembly18.mjs.
Python 3.12 + cadquery-ocp-novtk 8.0.1.2.0. Does not run on the robot.
Local dimensions in mm. Body +X left, +Y up, +Z forward.
"""
import json
import sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'tmp/cad15'))
from OCP.BRep import BRep_Builder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder
from OCP.gp import gp_Pnt, gp_Vec, gp_Trsf, gp_Ax2, gp_Dir, gp_Quaternion
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPControl import STEPControl_AsIs, STEPControl_Writer, STEPControl_Reader
from OCP.TopoDS import TopoDS_Compound
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib

from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
from OCP.GProp import GProp_GProps
from OCP.BRepGProp import BRepGProp
import csv
rev=sys.argv[1] if len(sys.argv)>1 else 'L'
assert rev in ('B','L')
folder=root/'docs/SIM18'
source=folder if rev=='L' else root/'docs/SIM17'
spec=json.loads((source/'assembly.json').read_text('utf8'))
builder=BRep_Builder()
def compound():
 c=TopoDS_Compound()
 builder.MakeCompound(c)
 return c
def box(w,h,t):
 return BRepPrimAPI_MakeBox(gp_Pnt(-w/2,-h/2,-t/2),w,h,t).Shape()
def check_step(name,part,count):
 assert BRepCheck_Analyzer(part).IsValid(),name
 writer=STEPControl_Writer()
 assert writer.Transfer(part, STEPControl_AsIs)==IFSelect_RetDone
 file=str(folder/(name+'.step'))
 assert writer.Write(file)==IFSelect_RetDone
 reader=STEPControl_Reader()
 assert reader.ReadFile(file)==IFSelect_RetDone
 reader.TransferRoots()
 result=reader.OneShape()
 assert BRepCheck_Analyzer(result).IsValid()
 exp=TopExp_Explorer(result,TopAbs_SOLID)
 i=0
 while exp.More():
  i+=1
  exp.Next()
 assert count==i,(i,count)
 bounds=Bnd_Box()
 BRepBndLib.AddOptimal_s(result,bounds,False,False)
 print('verified',name,i,'solids',*[round(x,3) for x in (pnt.XYZ().Coord(i) for pnt in [bounds.CornerMin(),bounds.CornerMax()] for i in [1,2,3])],flush=True)
def sheet(p):
 t=p['t']
 base=box(p['w'],p['h'],t)
 for x,y,d,*travel in p['holes']:
  span=travel[0] if travel else 0
  for u in ([-span/2,span/2] if span else [0]):
   bore=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(x+u,y,-t),gp_Dir(0,0,1)),d/2,2*t).Shape()
   base=BRepAlgoAPI_Cut(base,bore).Shape()
  if span:
   mid=BRepPrimAPI_MakeBox(gp_Pnt(x-span/2,y-d/2,-t),span,d,2*t).Shape()
   base=BRepAlgoAPI_Cut(base,mid).Shape()
 return base
plates={}
for p in spec['plates']:
 plate=sheet(p)
 plates[p['id']]=plate
 if rev=='L': check_step(p['id'],plate,1)
groups={}
solids=[]
all_parts=compound()
for s in spec['shapes']:
 group=s['group']
 if group not in groups:
  groups[group]=compound()

 if s['id'] in plates:body=plates[s['id']]
 elif 'ring' in s:
  r,d,h=s['ring']
  outer=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0,0,-h/2),gp_Dir(0,0,1)),r,h).Shape()
  cut=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0,0,-h),gp_Dir(0,0,1)),d,2*h).Shape()
  body=BRepAlgoAPI_Cut(outer,cut).Shape()
 elif 'dimensions' in s:body=box(*s['dimensions'][:3])
 else:
  h=s['h']
  body=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0,-h/2,0),gp_Dir(0,1,0)),s['radius'],h).Shape()
 tr=gp_Trsf()
 tr.SetRotation(gp_Quaternion(*s['q']))
 tr.SetTranslationPart(gp_Vec(*s['p']))
 item=BRepBuilderAPI_Transform(body,tr,True).Shape()
 if rev=='L':
  # Explicit nominal through bores in the STEP stock parts. No threads or fits.
  x,y,z=s['p']
  bores=[]
  if (group.endswith('_履带') and abs(x)==190 and y==80 and z==-165) or (group.endswith('_机械臂') and y==382 and z==0 and s.get('radius',0) in [35,28,14]):
   bores.append((y,z,10))
  if group=='主框架' and abs(x)==129 and s.get('dimensions',[])[:3]==[12,126,312]:
   bores.extend((a,b,5.5) for a in [54,100] for b in [-90,92])
  for Y,Z,d in bores:
   tool=BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(x-60,Y,Z),gp_Dir(1,0,0)),d/2,120).Shape()
   item=BRepAlgoAPI_Cut(item,tool).Shape()
 builder.Add(groups[group],item)
 bounds=Bnd_Box()
 BRepBndLib.AddOptimal_s(item,bounds,False,False)
 solids.append((group,item,tuple(v for p in (bounds.CornerMin(),bounds.CornerMax()) for v in (p.X(),p.Y(),p.Z()))))
for g in groups.values():builder.Add(all_parts,g)
if rev=='L':check_step('XL650-L-layout',all_parts,len(spec['shapes']))
rows=[]
checks=0
for i,(g,a,ba) in enumerate(solids):
 for j,(h,b,bb) in enumerate(solids[:i]):
  if any(min(ba[k+3],bb[k+3])-max(ba[k],bb[k])<=.00001 for k in range(3)):continue
  checks+=1
  op=BRepAlgoAPI_Common(a,b)
  assert op.IsDone(),(i,j)
  props=GProp_GProps()
  BRepGProp.VolumeProperties_s(op.Shape(),props)
  volume=props.Mass()
  if volume>1e-4:
   center=props.CentreOfMass()
   rows.append([i,g,j,h,round(volume,5),*(round(x,3) for x in [center.X(),center.Y(),center.Z()]),'组内' if g==h else '跨组'])
with (folder/(rev+'交叠.csv')).open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f)
 w.writerow(['零件索引1','组1','零件索引2','组2','公共体积mm3','中心X','中心Y','中心Z','范围'])
 w.writerows(rows)
print('AUDIT',rev,len(solids),checks,len(rows),sum(r[-1]=='跨组' for r in rows),flush=True)
