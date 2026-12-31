from mech import *
old=group(read(src/'XL650-P6.step'))
assert len(old)==809
print('P6',len(old),flush=True)
xyz=np.array([centroid(p) for p in old])
vols=np.array([volume(p)for p in old])
gone=set();report=[]
for q in list(csv.reader(open(D/'ledger.csv',encoding='utf-8-sig')))[1:]:
 k=q[0]
 if q[1]!='拆下':continue
 u=np.array(list(map(float,q[5:8])))
 j=int(np.argmin(np.linalg.norm(xyz-u,axis=1)+abs(vols-float(inv[k][-1]))*.01))
 assert abs(vols[j]-float(inv[k][-1]))<.05 and np.linalg.norm(xyz[j]-u)<.05 and j not in gone,(k,j,xyz[j],vols[j])
 gone.add(j)
print('remove',len(gone),flush=True)
kit=group(read(D/'P7-kit.step'));offset=0
for k,n in json.loads((D/'order.json').read_text('utf8')).items():
 parts[k]=join(kit[offset:offset+n]);offset+=n
assert offset==len(kit)
for q in list(csv.reader(open(D/'ledger.csv',encoding='utf-8-sig')))[1:]:
 if q[1]=='装入':assert np.linalg.norm(centroid(parts[q[0]])-np.array(list(map(float,q[5:8]))))<.01,q
fixed=[('P6-'+str(i+1),s)for i,s in enumerate(old) if i not in gone]
pairs=list(parts.items())+fixed
bb=[bounds(a)for k,a in pairs]
for i,(k,p) in enumerate(parts.items()):
 # Bores and tread relief are subtractive. Check each stepped rim against adjacent parts.
 if k.startswith(('RT05','RT06','RT14','RH04')):continue
 b=bb[i]
 for j,(key,t)in enumerate(pairs):
  if j==i or (j<i and not key.startswith(('RT05','RT06','RT14','RH04'))):continue
  o=bb[j]
  if any(b[a]>o[a+3]+.5 or b[a+3]+.5<o[a]for a in range(3)):continue
  v=intersection(p,t)
  if v>.001:print('HIT',k,key,v,np.round(o,3),flush=True)
  report.append([k,key,round(v,6),round(gap(p,t),4)])
save('fit','新增,邻件,重叠mm3,间隙mm',report)
print('fit',len(report),'world',len(fixed)+len(kit),flush=True)
assert max(r[2]for r in report)<.001
export(D/'XL650-P7.step',join([a for _,a in fixed]+kit),len(fixed)+len(kit))
