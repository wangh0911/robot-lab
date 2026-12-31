from pathlib import Path
import json,sys,csv,math,struct,itertools
import numpy as np
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'tools/sim26'))
import panels as Q
from panels import *
Q.np=np
D=root/'docs/SIM27'
D.mkdir(exist_ok=True)
Q.D=D
spec=json.loads((D.parent/'SIM24/spec.json').read_text('utf8'))['parts']
inv={q[0]:q for q in list(csv.reader(open(D.parent/'SIM24/BR/damper/tube-inventory.csv',encoding='utf-8-sig')))[1:]}
def base(k):return read(D.parent/f'SIM24/parts/{k}.step')
def union(a,b):return BRepAlgoAPI_Fuse(a,b).Shape()
def group(s):
 it=TopExp_Explorer(s,TopAbs_SOLID);q=[]
 while it.More():q.append(it.Current());it.Next()
 return q
def centroid(s):
 g=GProp_GProps();BRepGProp.VolumeProperties_s(s,g)
 return np.array(g.CentreOfMass().Coord())
def xform(s,axis=(0,0,1),degrees=0):
 tr=gp_Trsf();tr.SetRotation(gp_Ax1(gp_Pnt(0,0,0),gp_Dir(*axis)),math.radians(degrees))
 return BRepBuilderAPI_Transform(s,tr,True).Shape()
def world(s,pos,axis='z'):return move(s,pos,axis)[0]
if __name__=='__main__':
 for k in ['P01','P02','P04','P05','P07','P13','P12','C01','C02','C04','H13']:
  a=base(k);print(k,np.round(bounds(a),2),round(volume(a),2),inv[k+'-1'][-1])
 for a in group(read(D.parent/'SIM25/XL650-25-head.step')): print(np.round(bounds(a),1),volume(a))
