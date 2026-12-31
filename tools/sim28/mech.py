"""XL650 P7. Millimetres, grams. Assembly subset in installed coordinates."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sim27'))
from printkit import *
from tread28 import grooves
D.mkdir(exist_ok=True);Q.D=D
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCone
src=D.parent/'SIM27'
parts={};account=[];patch={};remove=[];changed={}
mint='167e79';amber='ef8642';dark='203b41';cream='f3e6cb'
def add(k,s,family,mat,rho,color,vec=(0,0,1),joint='fixed',mass=None,ref=None,geo=None):
 if ref:
  remove.append(ref)
  prev=inv[ref]
  account.append([ref,'拆下',family,prev[8],-float(prev[2]),*map(float,prev[3:6])])
  changed[k]=ref
 g=volume(s)*rho*.001 if mass is None else mass
 account.append([k,'装入',family,mat,round(g,6),*np.round(centroid(s),6)])
 parts[k]=s
 if geo is not False:
  patch[k]=dict(mesh(s if geo is None else geo),family=family,vec=vec,joint=joint,color=color)
def relief():
 # POM rim relief preserves the root and the keyed drive interface.
 for k in ('T01','T02','T03'):
  p=base(k);R=spec[k]['size'][0]/2
  # Leave a thicker shoulder up to |z|=8, nominal wall to |z|=10.
  rootwall=3.8 if k=='T01' else 3.5
  p=union(p,ring(2*R-5.6,2*(R-rootwall),-8,8))
  for sign in (-1,1):
   p=cut(p,ring(2*R-5,2*R-6.4,10,26)if sign==1 else ring(2*R-5,2*R-6.4,-26,-10))
  p=clean(p);export(D/(k+'.step'),p,1)
  for tag,a in inv.items():
   if a[1]!=k:continue
   pos=(float(a[3]),65 if k=='T01'else float(a[4]),float(a[5]))
   add('R'+tag,world(p,pos,'x'),'轮轴','POM',1.42,mint,(0,0,0),ref=tag,geo=False)
 for k,bore in [('T05',4.6),('T06',4),('H04',7.2)]:
  p=cyl(12,26)if k=='H04'else base(k)
  p=cut(p,cyl(bore,140));export(D/(k+'.step'),p,1)
  for tag,a in inv.items():
   if a[1]!=k:continue
   add('R'+tag,world(p,tuple(map(float,a[3:6])),'x'),'轮轴' if k!='H04'else '头轴','钢',7.85,dark,(0,0,0),'yaw' if k=='H04'else 'fixed',ref=tag,geo=False)
 print('rollers',sum(a[4]for a in account),flush=True)
 # Both outer bands retain all 105 pad positions. Continuous bonded 1.845 mm centre web.
 d=spec['T14'].copy();d['size']=[481,130,18]
 outer=grooves(d,3.1)
 w=d['profile']
 web=cut(section(circuit(w,3.1),14),section(circuit(w,d['depth']),16))
 assembly=join([world(outer,(0,0,j))for j in [-16,16]]+[web])
 if '--reuse' not in sys.argv:export(D/'T14.step',assembly,3)
 for n in (1,-1):
  tag='T14-'+('1'if n==1 else '2')
  add('R'+tag,world(assembly,(190*n,0,0),'x'),'履带','覆层',1.13,dark,(n,0,0),ref=tag,geo=False)
 patch['tread']=dict(mesh(assembly),color='293639',size=[481,130,50])
 print('tread',volume(assembly),sum(a[4]for a in account),flush=True)
def rounded(w,h,t,r):
 path=[]
 for u,v,a in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for i in range(9):
   f=math.radians(a+90*i/8);path.append((u+r*math.cos(f),v+r*math.sin(f)))
 return section(path,t)
def head():
 # Fixed insert retained. PC load-spreader bonded on inner face, isolated from rotating pin.
 collar=ring(40,22.6,-.9,.9)
 for i in range(6):
  a=i*math.pi/3
  collar=cut(collar,cyl(4,4,15.3*math.cos(a),15.3*math.sin(a)))
 export(D/'H28.step',collar,1)
 for n in (1,-1):
  add('H28'+str(n),world(collar,(122.35*n,535,0),'x'),'头轴','PC',1.2,mint,(n,0,0),'head')
  # Thin light masks occupy the outside face of H06, outside the optical aperture swept cones.
  lens=rounded(43,43,2.6,16)
  add('V28'+str(n),world(lens,(68*n,536,59.3)),'表情','灯板总成',0,'102838',(0,0,1),'head',9,ref='H07-2' if n==1 else 'H07-1')
 # H05 hatch: add thin C-shaped clips outside the existing M2.5 locknut envelopes.
 cage=cut(box(7.2,3.4,7.2),world(cyl(5.55,5),(0,0,0),'y'))
 cage=clean(cut(cage,box(4.4,6,5,0,0,2.5)))
 for i,(x,z)in enumerate(itertools.product((-74,74),(-28,28))):
  add('N28-'+str(i),world(cage,(x,576.65,z)),'维修','PA',1.12,amber,(0,1,0),'head')
 # Floating diffuser replaces large decorative strip.
 led=rounded(90,12,4,5)
 add('L28',world(led,(0,201,159)),'表情','导光与灯板',0,dark,mass=8,ref='C07-1')
 # 4-point compression paths directly under the roof, resting above P04.
 foot=ring(13,6,0,5)
 printpart('P28',foot,'平面朝下，顶盖限位',4)
 for i,(x,z)in enumerate(itertools.product((-80,80),(-39,39))):
  add('P28-'+str(i),world(foot,(x,418.1,z),'y'),'限位','TPU',1.21,amber,(0,1,0))
def pads():
 # Flat closed section, lateral folds. Extrude along height, not impact direction.
 path=[(-12,0),(12,0),(12,3),(9,7),(12,12),(10,15),(6,17),(-6,17),(-10,15),(-12,12),(-9,7),(-12,3)]
 void=[(-10.8,1.2),(10.8,1.2),(10.8,2.6),(7.6,7),(10.6,12),(9.1,14.1),(5.7,15.8),(-5.7,15.8),(-9.1,14.1),(-10.6,12),(-7.6,7),(-10.8,2.6)]
 pad=cut(section(path,76),section(void,80))
 printpart('B28',pad,'空腔竖直，端面贴平台',4)
 for x in [-120,120]:
  for n in [-1,1]:
   p=world(xform(pad,(1,0,0),90*n),(x,304,157.4*n))
   add('B28_'+str(x)+'_'+str(n),p,'缓冲','TPU',1.21,amber,(0,0,n))
   add('B28T_'+str(x)+'_'+str(n),box(22,75,.4,x,304,157.2*n),'缓冲','背胶',.95,dark,(0,0,n))
def vent():
 # Continuous ring around the Ø48 fan aperture.
 seal=ring(57,48,-1.45,1.45)
 printpart('S28',seal,'风扇出风侧密封环',1)
 add('S28',world(seal,(0,326,-154.5)),'风道','TPU',1.21,mint,(0,0,-1))
 # Flared inlet, wall 1.1 mm. Clip/glue flange outside rotating fan.
 def cone(r1,r2,h):return BRepPrimAPI_MakeCone(r1,r2,h).Shape()
 body=cut(cone(25.1,34.1,20),cone(24,33,20))
 body=clean(union(body,ring(58,49.6,0,1.6)))
 export(D/'D28.step',body,1)
 printpart('D28',body,'小端贴平台，进风扩口朝上',1,1.05,'ABS')
 add('D28',world(body,(0,326,-138)),'风道','ABS',1.05,mint,(0,0,-1))
def main():
 relief();head();pads();vent()
 account.append(['A28','预留','维修','防松标记、胶、卡扣与系留绳',5,0,344,-35])
 save('ledger','图号,动作,部位,材料或依据,变化g,X,Y,Z',account)
 save('diy','图号,材料,数量,长mm,宽mm,高mm,单件g,打印方向,三角形',stls)
 print('mass change',sum(a[4]for a in account),flush=True)
 (root/'web/parts28.mjs').write_text('export default '+json.dumps(patch,ensure_ascii=False,separators=(',',':')),'utf8')
 export(D/'P7-kit.step',join(parts.values()),sum(len(group(s))for s in parts.values()))
 (D/'order.json').write_text(json.dumps({k:len(group(s))for k,s in parts.items()}),'utf8')
if __name__=='__main__':main()
