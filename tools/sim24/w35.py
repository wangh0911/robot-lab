"""Evaluate a custom candidate in the external W35 clearance. Not a qualified brake."""
from magnet import *
from time import perf_counter
def cases():
 c=Layout()
 for gap,ni in [(1.205,600),(.105,140),(1.27,583),(.14,131)]:
  for ds in [.46,.32,.22,.16,.115]:
   yield '网格',c,gap,ni,ds,800,1.55,38,.0075
 for far,delta in [(23,.0075),(60,.0075),(38,.00375),(38,.015)]:
  yield '外域与步长',c,1.205,600,.22,800,1.55,far,delta
 for radial,mur,sat in [(.065,1400,1.65),(.09,800,1.55),(.12,350,1.4)]:
  z=replace(c,radial=radial)
  for gap in [1.27,1.15,.95,.65,.45,.25,.14]:
   yield '行程',z,gap,583,.265,mur,sat,38,.006
  for ni in [90,108,120,131,142,155]:
   yield '保持',z,.14,ni,.265,mur,sat,38,.006
  for ni in [500,550,580,600,620,660]:
   yield '启动',z,1.27,ni,.265,mur,sat,38,.006
 for gap in [1.27,.14]:
  for ni in (130,590):
   yield '低磁导复核',replace(c,radial=.12),gap,ni,.15,350,1.40,50,.005
 for ni in (142,600):
  yield '最小残隙',replace(c,radial=.065),.075,ni,.25,1400,1.65,50,.005
def calc():
 rows=[['类别','轴隙mm','径隙mm','安匝','网格mm','低场相对磁导率','饱和拐点T','外扩mm','虚位移mm','节点','吸力N','磁通μWb','铁件峰T','残差','最大迭代']]
 for index,(label,c,gap,ni,ds,mur,sat,far,delta) in enumerate(cases()):
  start=perf_counter()
  v=force(c,gap,ni,ds,mur,sat,far,delta)
  print(index,label,gap,ni,ds,c.radial,round(v['force'],4),v['nodes'],round(perf_counter()-start,2),flush=True)
  rows.append([label,gap,c.radial,ni,ds,mur,sat,far,delta,v['nodes'],round(v['force'],6),round(v['flux']*1e6,5),round(v['peak'],4),round(v['residual'],10),v['iterations']])
  if index%5==0:save('W35-field.csv',rows)
 save('W35-field.csv',rows)
 # Cross-section field map for the report, preserving material boundaries.
 v=solve(Layout(),1.205,600,.165,capture=True)
 np.savez_compressed(out/'W35-field.npz',**{k:v[k]for k in 'rr zz u tri B iron coil'.split()})
if __name__=='__main__':calc()
