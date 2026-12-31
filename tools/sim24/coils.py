"""Wire-packing and FEM using individual copper sections. The crossover and
connections still need physical winding and dielectric qualification.
Grade 1 wire checks use the ELEKTRISOLA 0.200 mm copper table in channels.csv.
"""
from magnet import *
from scipy.spatial.distance import pdist
def lay(kind,cfg=Layout()):
 x,X,z,Z=cfg.coil
 if kind==12:
  return np.array([[(x+X)/2+(i-5.5)*.225,(z+Z)/2+(j-16.5)*.225] for i in range(12) for j in range(34)])
 rows=[]
 for i in range(13):
  for j in range(32-i%2):
   if (i,j)in [(0,31),(12,0)]:continue
   rows.append([(x+X)/2+(i-6)*.200,(z+Z)/2+(j-(31-i%2)*.5)*.232])
 return np.array(rows)
def source(points,diam=.2):
 # Triangular linear shape functions integrated over circles by equal-area annuli.
 angle=(np.arange(48)+.5)*2*pi/48
 rho=diam*.5*np.sqrt((np.arange(8)+.5)/8)
 x=(points[:,0,None,None]+np.outer(rho,np.cos(angle))).ravel()
 y=(points[:,1,None,None]+np.outer(rho,np.sin(angle))).ravel()
 def load(rr,zz,ni):
  ii=np.searchsorted(rr[0],x)-1;jj=np.searchsorted(zz[:,0],y)-1;w=rr.shape[1]
  dx=(x-rr[0,ii])/(rr[0,ii+1]-rr[0,ii]);dy=(y-zz[jj,0])/(zz[jj+1,0]-zz[jj,0])
  left=ii+jj*w;a=np.maximum(0,1-dx-dy);b=np.maximum(0,dx+dy-1)
  total=np.zeros(rr.size)
  for indices,coeff in [(left,a),(left+1,dx-b),(left+w,dy-b),(left+1+w,b)]:
   total+=np.bincount(indices,weights=coeff,minlength=rr.size)
  return total*(2*pi*ni/len(x))
 return load
def packing():
 c=Layout();x,X,z,Z=c.coil
 rows=[['层数','裸径mm','含漆直径mm','匝数','最小线间mm','径向单边mm','轴向单边mm','理论绕线m','绕线限长m','热阻上限Ω','判断']]
 for mode in (12,13):
  p=lay(mode)
  assert len(p)==408
  D=pdist(p).min()
  length=sum(2*pi*t[0]for t in p)/1000
  if mode==13:
   save('W35-turns.csv',[['匝号','层号','中心半径mm','中心轴向mm','最大绝缘外径mm']]+[[j+1,round((r-5.31)/.2)+7,round(r,5),round(a+7,5),.226]for j,(r,a)in enumerate(p)])
  for dia in [.214,.220,.222,.225,.226,.227,.239]:
   gap=D-dia;rad=min(p[:,0].min()-x,X-p[:,0].max())-dia/2
   end=min(p[:,1].min()-z,Z-p[:,1].max())-dia/2
   R=13.72*.5657*(1+.00393*65)+.20
   allowed=dia<=.226 and min(gap,rad,end)>.002 and R<10
   rows.append([mode,.200,dia,len(p),round(gap,6),round(rad,6),round(end,6),round(length,6),13.72,round(R,5),'断面可排，待试绕' if allowed else '不接受'])
 save('W35-coil.csv',rows)
def main():
 packing()
 outdata=[['绕法','低场磁导率','径隙mm','轴隙mm','安匝','网格mm','吸力N','磁通μWb','峰值T','残差','节点数','模型判定']]
 for mode in (13,12):
  src=source(lay(mode))
  for gap,ni in [(1.245,546),(.125,136),(.125,563),(.65,546)]:
   for ds in [.24,.14]:
    v=force(replace(Layout(),radial=.10),gap,ni,ds,700,1.50,45,.005,src)
    limit=3.487 if gap>1 else 4.89148 if ni==136 else 0
    row=[str(mode)+'层',700,.10,gap,ni,ds,round(v['force'],6),round(v['flux']*1e6,5),round(v['peak'],5),v['residual'],v['nodes'],'满足静力假设'if limit and v['force']>=limit else '检查末端冲击' if not limit else '不满足']
    print(row[:7],flush=True);outdata.append(row)
    save('W35-wound.csv',outdata)
if __name__=='__main__':main()
