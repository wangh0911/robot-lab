from geometry import *
prior=group(read(D/'XL650-P7.step'))
assert len(prior)==833
gone=set()
xyz=np.array([centroid(p)for p in prior])
idx=784
for k,num in json.loads((D/'order.json').read_text('utf8')).items():
 if k.startswith(('RT03','RT14')):
  c=centroid(join(prior[idx:idx+num]))
  assert np.linalg.norm(c-np.array(list(map(float,prev[k][5:]))))<.02
  gone.update(range(idx,idx+num))
 idx+=num
for k,r in inv.items():
 if not k.startswith('T09-'):continue
 c=np.array(list(map(float,r[3:6])));i=int(np.argmin(np.linalg.norm(xyz-c,axis=1)))
 assert np.linalg.norm(xyz[i]-c)<.01 and abs(volume(prior[i])-float(r[-1]))<.01
 gone.add(i)
assert len(gone)==18
kit=group(read(out/'P8-kit.step'));i=0
for r in list(csv.reader(open(out/'ledger.csv',encoding='utf-8-sig')))[1:]:
 if r[1]!='装入':continue
 n=3 if r[0].startswith('T14')else 1
 part=join(kit[i:i+n]);parts[r[0]]=part;i+=n
 assert np.linalg.norm(centroid(part)-np.array(list(map(float,r[5:]))))<.02
assert i==len(kit)==36
fixed=[('P7-'+str(i+1),p)for i,p in enumerate(prior)if i not in gone]
pairs=list(parts.items())+fixed
boxes=[bounds(p) for k,p in pairs];rows=[]
for i,(k,p)in enumerate(parts.items()):
 b=boxes[i]
 for j,(name,o)in enumerate(pairs):
  if j<=i:continue
  a=boxes[j]
  if any(b[t]>a[t+3]+.2 or a[t]>b[t+3]+.2 for t in range(3)):continue
  if k.startswith('T14')or name.startswith('T14'):continue # original outer envelope, separately checked by dimensions
  v=intersection(p,o)
  if v>.001:print('hit',k,name,v,flush=True)
  rows.append([k,name,round(v,6),round(gap(p,o),5)])
save('fit','变更件,邻件,重叠mm3,间距mm',rows)
print(len(rows),'pairs',len(fixed)+len(kit),'solids',flush=True)
assert max(r[2]for r in rows)<.001
export(out/'XL650-P8.step',join([p for _,p in fixed]+kit),851)
