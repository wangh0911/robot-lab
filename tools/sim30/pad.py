"""SIM 30. P9 compliant insert and embedded sensing film envelope, in millimetres."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sim28'))
from mech import *
out=root/'docs/SIM30';out.mkdir(exist_ok=True);Q.D=out
source=out.parent/'SIM29'
# One carrier and three isolated compressible ribs. The 60 mm outer length is unchanged.
film=box(.4,28,60)
rib=box(2.6,28,19.2)
layout=[]
for tag,r in inv.items():
 if r[1]!='G02':continue
 x,y,z=map(float,r[3:6])
 sign=1 if r[7]=='finger-1' else -1
 account.append([tag,'拆下','原垫',-float(r[2]),x,y,z])
 for index,p,shift,dz,rho in [('F',film,-1.3,0,1.60)]+[(str(i),rib,.2,19.9*i,.57)for i in (-1,0,1)]:
  key=tag+'_'+index
  shape=world(p,(x+sign*shift,y,z+dz));parts[key]=shape
  account.append([key,'装入','传感膜与背胶' if index=='F'else '柔性肋',round(volume(shape)*rho/1000,8),x+sign*shift,y,z+dz])
  layout.append([key,tag,index,sign,x+sign*shift,y,z+dz])
for sign in [-1,1]:
 account.append(['A30'+str(sign),'预留','腕端排线与接头',6,218*sign,247,324])
 account.append(['C30'+str(sign),'预留','采样板及短线',6,sign*45,242,-37])
save('ledger','实例,动作,类别,变化g,X,Y,Z',account)
save('layout','实例,原件,分区,朝向,X,Y,Z',layout)
old=json.loads((root/'web/mass29.mjs').read_text('utf8')[15:])
change=sum(r[3] for r in account)/1000
mass=old['mass']+change
moment=[sum(r[3]*r[j]for r in account)/1000 for j in [4,5,6]]
wrist=(change-.012)/2
cg=[(old['mass']*v+d)/mass for v,d in zip(old['cg'],moment)]
data=dict(mass=mass,cg=cg,change=change,wrist=wrist,sy=moment[1]/1000,sz=moment[2]/1000)
(root/'web/mass30.mjs').write_text('export default '+json.dumps(data),'utf8')
print(data,flush=True)
export(out/'F30.step',film,1);export(out/'R30.step',rib,1)
export(out/'P9-kit.step',join(parts.values()),16)
old=group(read(source/'XL650-P8.step'))
assert len(old)==851
xyz=np.array([centroid(p)for p in old])
gone=set()
for k,action,category,g,x,y,z in account:
 if action!='拆下':continue
 p=np.array([x,y,z]);idx=int(np.argmin(np.linalg.norm(xyz-p,axis=1)))
 assert np.linalg.norm(xyz[idx]-p)<.01 and abs(volume(old[idx])-5040)<.05
 gone.add(idx)
assert len(gone)==4
fixed=[('P8-'+str(i+1),s)for i,s in enumerate(old)if i not in gone]
pairs=list(parts.items())+fixed
boxes=[bounds(s)for _,s in pairs]
report=[]
for i,(k,p) in enumerate(parts.items()):
 a=boxes[i]
 for j in range(i+1,len(pairs)):
  key,q=pairs[j];b=boxes[j]
  if any(a[t]>b[t+3]+1 or b[t]>a[t+3]+1 for t in range(3)):continue
  v=intersection(p,q)
  report.append([k,key,round(v,6),round(gap(p,q),5)])
save('fit','零件,邻件,重叠mm3,间隙mm',report)
print('pairs',len(report),flush=True)
assert max(r[2]for r in report)<.001
export(out/'XL650-P9.step',join([s for _,s in pairs]),863)
