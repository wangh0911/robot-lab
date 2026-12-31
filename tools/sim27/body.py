"""P6 hardware. In mm, world Y up. Nominal screw and insert envelopes exclude threads."""
from base import *
import os
from OCP.gp import gp_Ax2
old=group(read(D.parent/'SIM24/BR/damper/tube/XL650-24D-P3.step'))
orig=np.array([centroid(s) for s in old])
vols=np.array([volume(s)for s in old])
gone=set();items={};marks=[];stls=[];patch={};mounts=[]
def fetch(tag):
 a=inv[tag]
 u=np.array(list(map(float,a[3:6])))
 j=int(np.argmin(np.linalg.norm(orig-u,axis=1)+abs(vols-float(a[-1]))*.01))
 assert abs(vols[j]-float(a[-1]))<.03,(tag,vols[j],a)
 assert j not in gone,tag
 gone.add(j);return old[j]
def put(key,s,g,material='铝合金',family='骨架',color='85abb2',vec=(0,1,0)):
 assert key not in items
 items[key]=s
 marks.append([key,family,material,round(g,5),*np.round(centroid(s),5),len(group(s))])
 view=s
 if key.startswith('K'):view=group(s)[-4]
 patch[key]=dict(mesh(view),color=color,family=family,vec=vec)
def printpart(key,p,how):
 # Mesh cylindrical holes finely, verify serialized triangles by topology and volume.
 BRepMesh_IncrementalMesh(p,.003,False,.1,False)
 g=mesh(p);v=np.array(g['pos']).reshape(-1,3);v-=v.min(axis=0)
 faces=v[np.array(g['idx']).reshape(-1,3)]
 edges=Counter();total=0
 with (D/(key+'.stl')).open('wb')as f:
  f.write(b'XL650 / SIM27 / millimetres'.ljust(80,b' ')+struct.pack('<I',len(faces)))
  for a,b,c in faces:
   n=np.cross(b-a,c-a);norm=np.linalg.norm(n);assert norm>1.e-8
   total+=a.dot(n)/6
   for x,y in [(a,b),(b,c),(c,a)]:edges[tuple(x),tuple(y)]+=1
   f.write(struct.pack('<12fH',*(n/norm),*a,*b,*c,0))
 assert all(n==1 and edges[b,a]==1 for(a,b),n in edges.items()),key
 assert abs(total/volume(p)-1)<.002 and max(v.max(axis=0)[:2])<=210
 stls.append([key,'ABS',1,*np.round(v.max(axis=0),2),round(volume(p)*.00105,3),how,len(faces)])
def ring(od,id,z0,z1):
 return cut(cyl(od,z1-z0,0,0,(z0+z1)/2),cyl(id,z1-z0+2,0,0,(z0+z1)/2))
def rc(d,z0,z1):return cyl(d,z1-z0,0,0,(z0+z1)/2)
def attach(key,pt,n,L):
 # z=0 at the outside of a panel, positive outward. Aluminium top hat + push-on locking ring.
 length=12 if L==6 else 20
 shift=0 if L==6 else .8
 seat=join([ring(7.8,3.2,.1,.7),ring(4.2,3.2,-1.15-shift,.1),ring(3.8,3.2,-1.6-shift,-1.15-shift),ring(4.2,3.2,-L+.5,-1.6-shift)])
 clip0=ring(7.4,3.85,-1.58-shift,-1.18-shift)
 nut=join([ring(4.8,3.1,-L-8,-L),ring(6.8,3.1,-L,-L+.5),ring(7,4.8,-L-2.8,-L-1.2)])
 # Factory rolled thread after inserting the reduced shank through the swaged retainer.
 screw=join([rc(6,.7,2.65),rc(2.4,-L+.5,.7),rc(3,.7-length,-L+.5)])
 ret=ring(3.2,2.65,-L+.5,-L+.95)
 def orient(p):
  if n[0]:p=xform(p,(0,1,0),90*n[0])
  elif n[2]<0:p=xform(p,(0,1,0),180)
  return world(p,pt)
 total=sum(volume(s)*d/1000 for s,d in [(seat,2.7),(nut,7.85),(screw,7.85),(clip0,7.85),(ret,7.85)])
 put(key,orient(join([seat,clip0,nut,screw,ret])),total,'铝套＋钢','防脱','e69036',n)
 mounts.append([key,*pt,*n,L,length,round(length-.7-L,2),round(total,3)])
def small(pt,n,t,length,d=2.5):
 # Envelope of thin head, through shank, backing locknut
 kit=join([rc(d*1.95,0,1.45),rc(d,-length,0),ring(d*2.1,d+.1,-t-3,-t)])
 if n[1]:kit=xform(kit,(1,0,0),-90*n[1])
 if n[0]:kit=xform(kit,(0,1,0),90*n[0])
 return world(kit,pt)
def metal():
 for k in ['P01','P02','P04','P05','P12','H13']:
  s=read(D/(k+'.step'))
  for tag,q in inv.items():
   if q[1]!=k:continue
   fetch(tag)
   a=world(s,tuple(map(float,q[3:6])),'x')if k=='P12'else world(s,{'P01':(0,170.5,0),'P02':(0,43.5,0),'P04':(0,411,0),'P05':(0,188,-10),'H13':(0,413.5,-135)}[k],'y')
   put(tag,a,volume(a)*.0027,family='电气仓'if k=='P05'else '骨架',vec=(0,1 if k in ['P04','P05','H13'] else -1,0))
def head():
 for k in ['H05','H06','H08']:fetch(k+'-1')
 s,pc,*modules=group(read(D.parent/'SIM25/XL650-25-head.step'))
 shell=cut(s,box(132,6,52,0,44,0))
 # Flush internal ledge, separate thin over-cap, exterior ribs on inner surface.
 hatch=box(164,.8,74,0,44.4,0)
 for x in [-60,0,60]:hatch=union(hatch,box(1.2,2,48,x,43,0))
 kits=[]
 for x,z in itertools.product((-74,74),(-28,28)):
  bore=world(cyl(3.3,12),(x,44,z),'y')
  shell=cut(shell,bore);hatch=cut(hatch,bore)
  kits.append(small((x,44.8,z),(0,1,0),1.45,6))
 hatch=clean(hatch)
 def add(k,s,g,mat,c,v):put(k,world(s,(0,535,0)),g,mat,'头部',c,v)
 add('H05-R',shell,volume(shell)*.00105,'ABS片材','eee5d0',(0,0,-1))
 add('H05-L',hatch,volume(hatch)*.00105,'ABS','15978e',(0,1,0))
 printpart('H05-L',xform(hatch,(1,0,0),-90),'外表面朝下，筋朝上')
 add('H05-F',join(kits),sum(volume(a)for a in kits)*.00785,'钢','f7af42',(0,1.65,0))
 add('H06-W',pc,volume(pc)*.0012,'PC','293945',(0,0,1.38))
 for i,a in enumerate(modules):add('H08-'+str(i),a,[7,7,16,16][i],'模组分摊','16b5ab',(0,0,.8 if i<2 else .4))
def bay():
 # Replaceable low-voltage partition; board clearance 11 mm. Side-access locknuts under P05.
 p=box(8,2.4,108,-22.5,190.2,-28.5)
 p=union(p,box(1.6,21,76,-22.5,201.9,-28.5))
 for z in (-51,-27,-3):p=cut(p,world(cyl(6,5),(-22.5,204,z),'x'))
 clips=[]
 for z in (-76,19):
  p=cut(p,world(cyl(3.4,8),(-22.5,190,z),'y'))
  clips.append(small((-22.5,191.4,z),(0,1,0),4.4,8))
 p=clean(p)
 put('E27',p,volume(p)*.00105,'ABS','电气仓','f4a536',(-1,0,0))
 printpart('E27',xform(p,(1,0,0),90),'底脚朝下，检查穿线孔桥接')
 put('E27-F',join(clips),sum(volume(a)for a in clips)*.00785,'钢','电气仓','cc7726',(0,-1,0))
def body():
 for tag,n in [('C01-1',1),('C02-1',-1)]:
  a=fetch(tag)
  # Thin the field from inside only. Keep the original ports, fan bosses and their lands.
  tool=box(300,216,4,0,297,n*154.2)
  if n<0:
   for x,y in itertools.product([-25,25],[301,351]):tool=cut(tool,cyl(11,10,x,y,-155))
  for x,y in itertools.product([-144,144],[244,359]):
   a=cut(a,cyl(5.8,10,x,y,n*155))
   attach('K'+tag[:3]+str(x)+'_'+str(y),(x,y,n*157),(0,0,n),13)
  a=cut(a,tool)
  for x,y in itertools.product([-144,144],[244,359]):
   a=union(a,world(ring(12,5.8,-.4,.4),(x,y,n*155.8)))
  a=clean(a)
  put(tag,a,volume(a)*.00105,'ABS','外壳','eee4cd',(0,0,n))
 a=fetch('C04-1')
 tool=box(308,4,302,0,416.2,0)
 # top surface at 419, preserve load-bearing ring, post and radar interfaces
 tool=cut(tool,world(cyl(127,10),(0,416,0),'y'))
 tool=cut(tool,box(310,12,35,0,416,-138))
 a=clean(cut(a,tool))
 put('C04-1',a,volume(a)*.00105,'ABS','外壳','dad6c1',(0,1,0))
 for n,k in [(1,'C03'),(-1,'C08')]:
  fetch(k+'-1')
  for part in ['A','B']:
   tag=k+'-'+part
   a=read(D.parent/f'SIM26/{tag}.step')
   u=-135 if part=='A'else 135
   for y in (-56,48):
    a=cut(a,cyl(5.8,10,u,y))
    attach('K'+tag+str(y),(159*n,266+y,u),(n,0,0),6)
   for y in (-49,49):a=cut(a,cyl(3.2,10,12 if part=='A'else 25,y))
   a=clean(a)
   printpart(tag,a if n==1 else flip(a),'外面朝下，槽口安装朝上')
   put(tag,world(a,(157*n,266,0),'x'),volume(a)*.00105,'ABS','外壳','10938a'if part=='A'else 'f2ae4e',(n,0,-.28 if part=='A'else .28))
  for y in (-49,49):
   joiner=box(18,11,2.4,18.5,y,.8*n)
   fixes=[]
   for u in [12,25]:
    joiner=cut(joiner,cyl(2.9,10,u,y))
    fixes.append(small((159*n,266+y,u),(n,0,0),4,8))
   put('B'+k+str(y),world(joiner,(157*n,266,0),'x'),volume(joiner)*.0027,'铝合金','防脱','497881',(.62*n,0,0))
   put('F'+k+str(y),join(fixes),sum(volume(a)for a in fixes)*.00785,'钢','防脱','d78234',(1.55*n,0,0))
  for z,key in [(135,'P07'),(-135,'P13')]:
   tag=key+('-1' if n==1 else '-2')
   a=fetch(tag)
   for y in (210,314):a=cut(a,world(cyl(5,10),(153*n,y,z),'x'))
   for y in (244,359):a=cut(a,cyl(5,10,144*n,y,z+math.copysign(9,z)))
   put(tag,a,volume(a)*.0027,'铝合金','骨架','41676a',(.36*n,0,.36*np.sign(z)))
def build():
 metal();head();bay();body()
 save('diy','图号,材料,数量,长mm,宽mm,高mm,估重g,方向,面数',stls)
 save('anchors','套件,X,Y,Z,nx,ny,nz,跨距mm,杆长mm,有效穿入mm,克',mounts)
 save('parts','图号,模块,材料,质量g,Xmm,Ymm,Zmm,实体数',marks)
 print('parts',len(items),sum(q[3]for q in marks),len(gone),flush=True)
 (root/'web/parts27.mjs').write_text('export default '+json.dumps(patch,separators=(',',':'),ensure_ascii=False),'utf8')
 if '--quick'in sys.argv:return
 for key,s in items.items():
  if not key.startswith(('P01','P02','P04','P05','H13','P12')):export(D/(key+'.step'),s,len(group(s)))
 export(D/'P6-modules.step',join(items.values()),sum(q[-1]for q in marks))
 if '--check' in sys.argv:
  from audit27 import audit
  audit(old,gone,items,marks)
if __name__=='__main__':build()
