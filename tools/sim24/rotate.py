"""Independent rotating-hub clearance. Tooth meshes are pitch envelopes only."""
from motion import *
families=[
 ('肩部蜗杆',('S05','S07','S11','S13','S19','K06'),(0,1,0),lambda s:(s*173,0,-31.2)),
 ('制动轴',('B04','B05','B07','K04','K05'),(1,0,0),lambda s:(0,349.2,0)),
 ('主动轴',('T01','T04','T11','T12','T13','K07'),(1,0,0),lambda s:(0,65,-165))]
def screen():
 build()
 base=[bounds(q) for q in solids]
 checks=[];bad=[]
 for name,group,axis,center in families:
  for sign in [-1,1]:
   idx=[i for i,e in enumerate(entries) if e['id']in group and e['mat'][3]*sign>0]
   assert len(idx)>=5,(name,sign,idx)
   for a in range(0,360,15):
    tests=0;misses=0;vmax=0
    for i in idx:
     obj=spin(solids[i],center(sign),axis,a)
     bb=bounds(obj)
     for j,b in enumerate(base):
      if j in idx or any(min(bb[k+3],b[k+3])-max(bb[k],b[k])<1e-5 for k in range(3)):continue
      tests+=1
      v=intersection(obj,solids[j])
      vmax=max(vmax,v)
      if v>1e-4:
       bad.append([name,sign,a,entries[i]['tag'],entries[j]['tag'],v]);misses+=1
    checks.append([name,sign,a,tests,misses,round(vmax,8)])
 table(out/'rotors.csv','总成,侧,转角deg,精查对,冲突对,最大交叠mm3',checks)
 table(out/'rotor-hits.csv','总成,侧,转角deg,零件A,零件B,交叠mm3',bad)
 print('rotors',len(checks),sum(r[3]for r in checks),len(bad),bad[:3])
if __name__=='__main__':screen()
