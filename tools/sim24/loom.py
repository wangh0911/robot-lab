"""Fixed P7 lead routing study on the 431-solid C assembly. All lengths in mm.
Round bends in 3D, not chords for clearance. Other cables retain design OD.
Only explicitly sampled poses, no strain relief, terminal or moving loop claim.
"""
from motion import *
from balance import save
from cartridge import assemble
import numpy as np
import csv
from OCP.GC import GC_MakeArcOfCircle
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge,BRepBuilderAPI_MakeWire
from OCP.BRepOffsetAPI import BRepOffsetAPI_MakePipe
from OCP.gp import gp_Circ
from math import ceil,pi,sin,cos,acos,tan
from numpy.linalg import norm

def point(p):return gp_Pnt(*p.tolist())
def xyz(p):return [round(float(x),6)for x in p]
def curve(pts,r):
 P=np.array(pts,float);V=np.diff(P,axis=0)
 U=V/norm(V,axis=1)[:,None];start=P[0];edges=[];sample=[xyz(start)];items=[];length=0
 def line(a,b,d):
  if norm(a-b)<1e-7:return
  assert d@(b-a)>0 and norm(np.cross(b-a,d))<.00001,(a,b,d)
  edges.append(BRepBuilderAPI_MakeEdge(point(a),point(b)).Edge())
  sample.append(xyz(b));items.append(['直',float(norm(b-a)),*xyz(a),*xyz(b),'','','',''])
 for i,c in enumerate(P[1:-1]):
  a,b=U[i:i+2];theta=acos(a@b);t=r*tan(theta/2)
  pin=c-t*a;pout=c+t*b;center=pin+r*(b-a*(a@b))/sin(theta)
  line(start,pin,a)
  def at(alpha):return center+cos(alpha)*(pin-center)+sin(alpha)*r*a
  assert norm(at(theta)-pout)<1.e-7
  edges.append(BRepBuilderAPI_MakeEdge(GC_MakeArcOfCircle(point(pin),point(at(theta/2)),point(pout)).Value()).Edge())
  items.append(['弧',theta*r,*xyz(pin),*xyz(pout),*xyz(center),r])
  sample.extend(xyz(at(t))for t in np.linspace(0,theta,25)[1:]);start=pout
 line(start,P[-1],U[-1])
 return dict(edges=edges,pts=pts,unit=U[0],sample=sample,parts=items,length=sum(r[1]for r in items))
def sheath(c,diam):
 spine=BRepBuilderAPI_MakeWire()
 for e in c['edges']:spine.Add(e)
 ring=gp_Circ(gp_Ax2(gp_Pnt(*c['pts'][0]),gp_Dir(*c['unit'])),diam/2)
 face=BRepBuilderAPI_MakeFace(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(ring).Edge()).Wire()).Face()
 tube=BRepOffsetAPI_MakePipe(spine.Wire(),face).Shape()
 assert BRepCheck_Analyzer(tube).IsValid() and abs(volume(tube)-pi*(diam/2)**2*c['length'])<.01
 return tube
def items():
 build()
 for e,s in zip(entries,solids):
  if e['id']not in ('W35','W38'):yield e,s
 sub=assemble(0)
 for side in (1,-1):
  e=next(e for e in entries if e['side']==side and e['id']=='W35')
  c=e['mat']
  for k,_,s,*_ in sub:yield dict(e,tag='W35C/'+k+('-1'if side==1 else '-2')),move(s,(c[3],c[7],c[11]-9))[0]
def cases():
 with (out/'sweep.csv').open(encoding='utf-8-sig')as f:
  return [tuple(map(int,r[:5]))for r in list(csv.reader(f))[1:]]
def atlas(states,world=None):
 if world is None:world=list(items())
 assert len(world)>=431
 index=[];maps=[]
 for e,obj in world:
  ids={};calls=[]
  for ang,slide,gap,pan,tilt in states:
   j=e['joint']
   # Only remove axes ignored by pose(). Keys are per instance.
   k=()if j=='fixed' else (pan,tilt) if j in ('head','yaw')else (ang,slide,gap if j.startswith('finger')else 128)
   if k not in ids:
    s,key=pose(e,obj,ang,slide,gap,pan,tilt)
    ids[k]=len(index);index.append((e['tag'],s,bounds(s),0))
   calls.append(ids[k])
  maps.append(calls)
 print('bodies',len(world),'poses',len(states),'transforms',len(index),flush=True)
 return index,np.array(maps).T
def closest(c,obstacles,ids=None):
 # Lower bound = distance between disjoint bounding boxes, minus opposing radius.
 # Find exact distance for each distinct pose, with pruning only against an exact upper bound.
 boxes=np.array([s[2] for s in obstacles]);opposite=np.array([s[3] for s in obstacles])
 if ids is None:ids=np.arange(len(obstacles))[None,:]
 best=np.full(len(ids),np.inf);idx=np.full(len(ids),-1)
 for e in c['edges']:
  b=np.array(bounds(e))
  lower=norm(np.maximum(0,np.maximum(b[:3]-boxes[:,3:],boxes[:,:3]-b[3:])),axis=1)-opposite
  upper=np.full(len(obstacles),-np.inf)
  np.maximum.at(upper,ids,best[:,None])
  for i in np.argsort(lower):
   if lower[i]>max(best)+1e-6:break
   if lower[i]>upper[i]+1e-6:continue
   mask=np.any(ids==i,axis=1)
   if not np.any(best[mask]+1e-6>=lower[i]):continue
   q=BRepExtrema_DistShapeShape(e,obstacles[i][1]);assert q.IsDone()
   val=q.Value()-opposite[i]
   improve=mask&(val<best)
   best[improve]=val;idx[improve]=i
 assert min(idx)>=0
 return best,[obstacles[i][0]for i in idx]
def paths_for(version):
 for key,title,d,r,points in paths:
  if version and key=='J11':points=[(73,282,-69),(80,308,-58),(94,323,-23)];r=42
  if version and key=='J12':points=[(30,287,-59),(0,291,-50),(-92,321,-22)];r=42
  yield key,dict(curve(points,r),title=title,d=d,r=r)
def lineset(key,cables,d):
 return [(k,e,bounds(e),(d if k in ('J11','J12')else c['d'])/2)for k,c in cables.items()if k!=key for e in c['edges']]
candidates=[('ZL5416031',5.9,6,12.5,46.54),('0026100',5.3,4,7.5,40)]
def run(preview=False):
 states=cases()[:1] if preview else cases()
 bodies,ids=atlas(states)
 pos=[['序号','肩°','伸腕mm','开口mm','转头°','俯仰°','线','至零件mm','零件','至其他线mm','线号']]
 sel=[['方案','型号','线','外径mm','图示R','固定最小R','活动最小R','轴线mm','预留mm','剪料g','至零件mm','最近件','至其他线mm','最近线','扣差后最小mm','内弯余量mm','结论']]
 geom=[['线号','段','弧长或直长mm','起X','起Y','起Z','终X','终Y','终Z','圆心X','圆心Y','圆心Z','圆弧半径mm']]
 other=[['线','名称','假定外径mm','固定R','姿态数','零件最小mm','最近件','至线最小mm','最近线','扣差后最小mm','判定']]
 display=[]
 for v in (0,1):
  cs=dict(paths_for(v))
  for k,c in cs.items():
   p7=k in ('J11','J12')
   if not p7 and not v:continue
   g,part=closest(c,bodies,ids);t=int(np.argmin(g))
   display.append([k,v,c['d'],c['sample']])
   if p7 and v:geom.extend([[k,r[0],round(r[1],7),*r[2:]]for r in c['parts']])
   for model,diam,fixed,dyn,gm in candidates if p7 else [candidates[0]]:
    od=diam if p7 else c['d']
    wx,otherid=closest(c,lineset(k,cs,diam))
    wire=wx[0]-od/2;solid=min(g)-od/2
    # Each lead 1.0 radial routing deviation + 0.10 radial OD excess.
    # Opposing rigid surface allowance 0.5. Shared assembly drift not assumed to cancel.
    guard=min(solid-1.6,wire-2.2)
    R=lambda a:round(float(a),6)
    if p7:
     # Treat minimum fixed R as inner bend, also allow a 1 mm tighter radius and OD+0.2.
     radial=c['r']-1-(diam+.2)/2-(diam+.2)*fixed
     L=ceil(c['length']*1.15+30)
     ok=guard>=1 and radial>=0
     assert ok==bool(v),(k,diam,guard,radial)
     sel.append(['改线'if v else '原线',model,k,diam,c['r'],R(diam*fixed),round(diam*dyn+1.e-8,2),R(c['length']),L,R(L*gm/1000),R(solid),part[t],R(wire),otherid[0],R(guard),R(radial),'限固定段' if ok else '原线拒绝'])
    if v and model==candidates[0][0]:
     other.append([k,c['title'],od,c['r'],len(g),R(solid),part[t],R(wire),otherid[0],R(guard),'仅余距达标'if guard>=1 else '需调整'])
     for ix,state in enumerate(states):
      pos.append([ix+1,*state,k,R(g[ix]-od/2),part[ix],R(wire),otherid[0]])
   print(v,k,part[t],R(solid),otherid[0],R(wire),R(guard),flush=True)
 if preview:return
 assert len(pos)==1+437*13 and len(sel)==9 and len(geom)==7
 (out/'loom').mkdir(exist_ok=True)
 for model,d,*_ in candidates:
  pair=TopoDS_Compound();b=BRep_Builder();b.MakeCompound(pair)
  for k in ('J11','J12'):b.Add(pair,sheath(cs[k],d))
  s=export(out/'loom'/('P7-'+model+'.step'),pair,2)
  assert abs(volume(pair)-volume(s))<.01
 for name,r in [('compare',sel),('segments',geom),('other',other),('sweep',pos)]:save('loom/'+name+'.csv',r)
 dump(site/'loom.mjs',display)
 p=site/'loom.mjs';p.write_text('export default '+p.read_text('utf8'),'utf8')
if __name__=='__main__':run('--preview' in sys.argv)
