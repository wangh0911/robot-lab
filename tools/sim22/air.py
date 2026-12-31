"""Cell-centered thermal network. Pressure potential distributes prescribed flow.
SI internally. Equivalent mixing conductivity, no Navier-Stokes claim.
"""
import numpy as np
from scipy.sparse import coo_matrix,diags,bmat,csr_matrix
from scipy.sparse.linalg import spsolve
from balance import *
def model(n):
 shape=(n,round(n*.7),n)
 idx=np.arange(np.prod(shape)).reshape(shape);N=idx.size
 dx=np.array([.306,.224,.306])/shape
 x,y,z=np.array([a.ravel()for a in np.meshgrid(*[(np.arange(k)+.5)*d*1000+s for k,d,s in zip(shape,dx,[-153,185,-153])],indexing='ij')])
 i=[];j=[];conduct=[];walls=np.zeros(N)
 for a,d in enumerate(dx):
  q=np.moveaxis(idx,a,0);area=dx.prod()/d
  i.extend(q[:-1].ravel());j.extend(q[1:].ravel());conduct.extend([area/d]*q[:-1].size)
  walls[q[0].ravel()]+=area;walls[q[-1].ravel()]+=area
 i=np.array(i);j=np.array(j);conduct=np.array(conduct)
 def matrix(a,b,v):return coo_matrix((v,(a,b)),shape=(N,N)).tocsc()
 B=matrix(i,j,-conduct)+matrix(j,i,-conduct)
 B+=diags(-np.asarray(B.sum(axis=1)).ravel())
 inlet=(np.abs(np.abs(x)-86)<31)&(y<256)&(y>205)&(z>153-dx[2]*1000)
 outlet=(np.abs(x)<26)&(abs(y-326)<30)&(z<-153+dx[2]*1000)
 assert inlet.any() and outlet.any()
 sink=outlet/outlet.sum();src=inlet/inlet.sum()
 pressure=np.r_[0,spsolve(B[1:,1:],(src-sink)[1:])]
 flux=conduct*(pressure[i]-pressure[j])
 u=np.where(flux>0,i,j);v=np.where(flux>0,j,i)
 A=matrix(u,u,abs(flux))-matrix(v,u,abs(flux))+diags(sink)
 assert np.max(abs(A@np.ones(N)-src))<1e-7
 loss=.45*walls/walls.sum()
 def source(cx,cy,cz,w,h,d):
  a=np.prod([np.maximum(0,np.minimum(q+500*u,c+size/2)-np.maximum(q-500*u,c-size/2))for q,u,c,size in zip([x,y,z],dx,[cx,cy,cz],[w,h,d])],axis=0)
  assert a.any();return a/a.sum()
 pcb=source(41,205,-31,116,30,116)
 power=source(35,202,56,94,26,46)
 control=source(-75,212,-10,94,26,152)
 Q=.45*pcb+.25*power+.18*control+.12/N
 # Optional thermal bridge: P05 spreads heat, with two exposed sides.
 plate=source(0,193,-10,250,25,212)
 def solve(ambient,W,cfm,bridge):
  H=1.18*1006*.000471947*cfm
  K=B*(.085+.025*cfm)+diags(loss)+A*H
  if bridge:
   # Extra isothermal plate node. H of 2 faces after holes/blockage.
   # Couple to local module averages through three contact resistances.
   transfer=(6+3.5*cfm)*.065
   srcs=[pcb,power,control,plate]
   g=np.array([1/(.8 if bridge==2 else 1.8),1/(1.1 if bridge==2 else 1.7),1/3.2,transfer])
   V=csr_matrix(np.stack(srcs).T)
   c=V@g
   M=bmat([[K+V@diags(g)@V.T,-csr_matrix(c[:,None])],[-csr_matrix(c[None,:]),csr_matrix([[g.sum()]])]],format='csc')
   t=spsolve(M,np.r_[W*Q,0])[:-1]
  else:t=spsolve(K,W*Q)
  residual=W-(loss@t+H*sink@t)
  assert abs(residual)<1e-5
  temps=[ambient+a@t+W*r for a,r in [(pcb,.45*(1.25 if bridge==2 else 2.2)),(power,.25*(2.1 if bridge==2 else 3.2)),(control,.18*(3.1 if bridge==2 else 4))]]
  result=[n,ambient,W,cfm,ambient+t.mean(),ambient+sink@t if cfm else None,*temps,max(temps),residual,bridge]
  return [round(v,4) if v is not None else '' for v in result],(ambient+t).reshape(shape)
 return solve
rows=[];slices=[]
for n in [12,18,24]:
 calc=model(n)
 for flow in [0,3,6,9,12]:
  for watts,ambient in [(18,35),(26,40)]:
   for bridge in (1,2):
    row,t=calc(ambient,watts,flow,bridge);rows.append(row)
    if n==24:
     print(row)
     slices.append(dict(row=row,field=t.round(2).tolist()))
js('air',[q for q in slices if q['row'][-1]==2])
save('thermal.csv',[['网格横向','环境C','功耗W','有效风量CFM','舱均温C','出口C','驱动热点C','变换热点C','主控热点C','最高热点C','热平衡残差W','托板导热'],*rows])
