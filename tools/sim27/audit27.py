from base import *
def audit(old,gone,items,marks):
 allparts=[(k,p,bounds(p)) for k,p in items.items()]+[('原装配'+str(i+1),s,bounds(s))for i,s in enumerate(old)if i not in gone]
 rows=[]
 for i,(k,a,b) in enumerate(allparts[:len(items)]):
  for j,c,d in allparts[i+1:]:
   if any(b[q]>d[q+3]+.02 or b[q+3]<d[q]-.02 for q in range(3)):continue
   v=intersection(a,c)
   rows.append([k,j,round(v,5),'检查' if v>.001 else '无体积交叠'])
   if v>.001:print('HIT',rows[-1],flush=True)
 save('fit','图号,邻件,交叠mm3,静态',rows)
 print('pairs',len(rows),flush=True)
 assert rows and max(x[2]for x in rows)<=.001
 export(D/'XL650-P6.step',join([s for i,s in enumerate(old)if i not in gone]+list(items.values())),len(old)-len(gone)+sum(q[-1]for q in marks))
