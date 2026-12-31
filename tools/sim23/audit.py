"""Check planar ligaments independently of part-to-part OCCT intersection."""
from design import *
build()
rows=[];counts=Counter(e['id'] for e in entries)
density={'POM':1.42,'ABS':1.05,'PA-CF':1.23,'钢':7.85,'铝合金':2.7,'自润滑料':1.42,'弹性体':1.1,'聚合物':1.15}
masses=[]
for k,p in catalog.items():
 if not p['make']:continue
 w,h,t=p['size']
 holes=list(p['holes'])
 if p['kind']=='round' and h:holes.append([0,0,h])
 gaps=[]
 for i,(x,y,d,*l)in enumerate(holes):
  l=(l or [0])[0]
  edge=min(w/2-abs(x)-l/2,h/2-abs(y))-d/2 if p['kind']=='plate' else w/2-math.hypot(x,y)-d/2
  if 'edge'in p:
   # Convex CCW polygon. The minimum signed support distance of
   # a horizontal slot occurs at one of the two semicircle centres.
   edge=min(((b-a)*(y-c)-(f-c)*(x+sign*l/2-a))/math.hypot(b-a,f-c)-d/2
     for (a,c),(b,f)in zip(p['edge'],p['edge'][1:]+p['edge'][:1])for sign in (-1,1))
  gaps.append((edge,str(i+1),'外缘'))
  for j,(u,v,b,*m)in enumerate(holes[:i]):
   g=math.hypot(max(0,abs(x-u)-(l+(m or [0])[0])/2),abs(y-v))-(d+b)/2
   gaps.append((g,str(i+1),str(j+1)))
 if gaps:
  g,a,b=min(gaps)
  rows.append([k,a,b,round(g,4),len(gaps)])
  assert g>0,(k,g)
 rho=density[p['material']]
 masses.append([k,p['name'],counts[k],rho,round(p['vol']*rho*1e-6*counts[k],6)])
table(out/'ligament.csv','图号,孔号,相邻孔或边,最小余肉mm,检查项数',rows)
table(out/'mass.csv','图号,名称,数量,假设密度g每cm3,合计kg',masses)
print('MASS',sum(x[-1]for x in masses),'CHECKS',sum(x[-1]for x in rows),min(rows,key=lambda r:r[3]),flush=True)
# Motor, shaft and pinion as a unit. Belt removed during adjustment.
checks=[]
ids={'S05','S07','S08'}
static=[i for i,e in enumerate(entries)if e['id'] not in ids|{'S10'}]
boxes={i:bounds(solids[i]) for i in static}
for delta in (-2.5,-1.25,0,1.25,2.5):
 tr=gp_Trsf();tr.SetTranslation(gp_Vec(0,0,delta))
 for i,e in enumerate(entries):
  if e['id'] not in ids:continue
  obj=BRepBuilderAPI_Transform(solids[i],tr,False).Shape()
  a=bounds(obj)
  checked=0;v=0
  for j,b in boxes.items():
   if any(min(a[k+3],b[k+3])-max(a[k],b[k])<1e-5 for k in range(3)):continue
   checked+=1;v+=intersection(obj,solids[j])
  checks.append([delta,e['tag'],checked,round(v,6)])
table(out/'tension.csv','调节mm,部件,精查对,交叠体积mm3',checks)
assert max(r[-1]for r in checks)<1e-4,checks
print('TENSION',len(checks),'clear')
