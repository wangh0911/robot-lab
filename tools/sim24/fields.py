"""Embedded local-field viewer uses the actual solution arrays. No external services."""
from coils import *
def pack():
 meta=[]
 for key,title,mode,name,limit in [('T01','驱动轮腹板','T01-field','300 N + 0.88 N·m，孔位相角 0°',9),('P05','电控托板','P05-field','四支点，3g 等效垂向载荷',26),('W38','止跌锁舌','W35-stress','29.24 N 切向力，接触宽 0.42 mm',275)]:
  with np.load(out/(mode+'.npz'))as f:
   p,t,z=f['p'].T,f['t'].T,f['vm']
   meta.append((key,title,name,limit,p,t,z,len(z)))
 for key,title,gap,ni in [('open','退爪磁场',1.245,546),('hold','保持磁场',.125,136)]:
  v=solve(replace(Layout(),radial=.10),gap,ni,.14,700,1.50,45,capture=True,source=source(lay(13)))
  np.savez_compressed(out/('W35-'+key+'.npz'),**{k:v[k]for k in 'rr zz u tri B iron coil'.split()})
  p=np.column_stack([v['rr'].ravel(),v['zz'].ravel()])
  t=v['tri'];x,y=p[t].mean(axis=1).T
  show=(x<8.35)&(y>-2)&(y<11.5)
  inds,tri=np.unique(t[show],return_inverse=True)
  meta.append((key,title,'13 层 408 匝，'+str(ni)+' 安匝，轴隙 '+str(gap)+' mm',1.6,p[inds],tri.reshape(-1,3),v['B'][show],len(t)))
 fields=[]
 stats=[['代号','测量','条件','单元总数','显示单元数','图中峰值','单位','峰值横坐标mm','峰值纵坐标mm','色标上限']]
 for key,title,n,limit,p,t,z,total in meta:
  unit='T'if key in ('open','hold')else'MPa'
  assert z.min()>=0 and t.max()<len(p) and len(t)==len(z) and np.isfinite(z).all()
  peak=p[t[int(z.argmax())]].mean(0).round(5).tolist()
  # Integer quantization for deterministic browser-sized payloads. No resampling.
  fields.append(dict(code=key,label=title,condition=n,unit=unit,upper=limit,
           xy=np.rint(p.ravel()*100000).astype(int).tolist(),tri=t.ravel().tolist(),
           level=np.rint(z*100000).astype(int).tolist(),peak=peak,total=total))
  stats.append([key,title,n,total,len(t),round(z.max(),6),unit,*peak,limit])
 js('fields',fields);save('fields.csv',stats)
 for row in stats[1:]:print(row[:7])
if __name__=='__main__':pack()
