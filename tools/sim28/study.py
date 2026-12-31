"""Comparative component screens, not calibrated impact or wear predictions."""
from weight import *
from math import pi,sqrt,hypot,sin,cos,radians
from itertools import product
def group(k):return sum(float(r[4]) for r in a if r[2]==k)
# Loss-free compression at maximum strain. N and mm; k is the effective stiffness of one fold.
def compress(speed,count,k,panel):
 energy=.5*mass*speed**2*1000/count
 def state(x):
  F=k*x*(1+1.8*(x/11)**2)
  return k*x*x*(.5+.45*(x/11)**2)+F**2/(2*panel),F
 lo=0;hi=11
 for i in range(50):
  x=(lo+hi)/2
  if state(x)[0]<energy:lo=x
  else:hi=x
 achieved,force=state(hi)
 return [speed,count,k,panel,round(energy*count/1000,4),round(hi,3),round(force/panel,3),round(force*count,2),round(sqrt(2*panel*energy)*count,2),round((energy-achieved)*count/1000,5)if hi>=11 else 0,'触底'if energy>achieved+.001 else '面板位移过大'if force/panel>3 else '筛选内']
save('bumper','接触速度mps,防撞条数,单条刚度N每mm,背板刚度N每mm,能量J,压缩mm,面板位移mm,合力估计N,无缓冲对照N,剩余能量J,结果',[compress(*p)for p in product([.10,.15,.20,.24,.35,.50,.65],[1,2],[3.5,7,14],[18,40])])
# Use identical contact model as P6. No vertical credit for face strips.
def impact(M,H,K,res):
 c=.46*sqrt(M*K);dt=sqrt(M/K)/res;v=sqrt(2*9.81*H);x=F=mx=0
 for _ in range(10*res):
  f=max(0.,K*x+c*v);F=max(F,f);mx=max(mx,x)
  v+=(9.81-f/M)*dt;x+=v*dt
  if x<0 and v<0:break
 return F,mx*1000
# Rotation group with prior steel pins excluded (mounted to yoke).
head=.21425183+(group('表情')+4+group('头轴')+16.61988+sum(float(r[4]) for r in a if r[0].startswith('N28')))/1000
rows2=[]
for H,(surface,K,stop),side,transfer in product([.03,.10,.30],[('硬地',1.8e6,4),('软垫',1.6e5,15)],['双侧','单边'],[0,.35,.65,1]):
 F,x=impact(mass,H,K,600)
 mult=F/(mass*9.81);j=2 if side=='双侧' else 1
 # Plate stress with partial load transfer into bonded PC ring. Top load via existing 6 mm bosses.
 R=head*9.81*mult/j
 sigma=2.6*R/(18*(.65+transfer*1.8))
 shear=R/(pi*(20**2-11.3**2)-6*pi*4)
 roof=2.6*.13436*9.81*mult/(j*2*3*6)
 edge=2.6*.13436*9.81*mult/(j*2*4.5*.8)
 rows2.append([round(H*1000),surface,side,transfer,round(mult,2),round(x,3),round(sigma,3),round(shear,4),round(roof,3),round(edge,3),'触底失效' if x>stop else '轴座超限' if sigma>12 else '条件内'])
save('drop','高度mm,接触面,方向,加强环参与率,载荷倍数,压缩mm,轴座名义MPa,胶层平均MPa,顶盖厚台MPa,薄边单独受力MPa,局部结果',rows2)
# Check shaft hollowing and rim bending. Screening thresholds are project inputs.
beam=[]
for key,dia,bore,L,F in [('T05',8,4.6,53,60),('T06',7,4,53,60),('H04',12,7.2,12,6)]:
 for hole,factor in product([0,bore],[1,2,3]):
  I=pi*(dia**4-hole**4)/64
  sig=factor*F*L*dia/2/I
  w=F*factor*L**3/(3*205000*I)
  beam.append([key,dia,hole,factor*F,L,round(I,3),round(sig,2),round(w,4),'边界复核'if sig>180 or w>.35 else '条件内'])
save('shaft','图号,外径mm,内径mm,悬臂载荷N,力臂mm,惯性矩mm4,弯曲MPa,挠度mm,判断',beam)
rim=[]
for kind,r,F in [('T01',56.22,80),('T02',33.225,60),('T03',21.225,60)]:
 L=22.5 if kind=='T01'else 23
 w=3.8 if kind=='T01'else 3.5
 for (name,sections),a1,n in product([('P6',[(L,3)]),('初稿',[(L,3),(19,2.5)]),('P7',[(L,w),(17,3),(15,2.5)])],[12,20],[1,2]):
  # Conservative extension of the two 18 mm contact pressures to each root.
  p=n*F/(a1*(50 if name=='P6'else 36))
  sig=max(3*p*x*x/t**2 for x,t in sections)
  flex=sum(1.5*p*(x**4-y**4)/(2200*t**3)for (x,t),(y,_)in zip(sections,sections[1:]+[(0,0)]))
  rim.append([kind,name,a1,F*n,round(sig,2),round(flex,4),'边界复核' if sig>26 or flex>1 else '条件内'])
save('rim','轮,方案,等效弧长mm,径向力N,弯曲MPa,挠度mm,判断',rim)
life=[]
for version,w,m,h in [('P6',50,old['mass'],2.745),('P7',36,mass,1.845)]:
 for span,mu,load in product([60,190],[.18,.56,.67],[1,2]):
  N=m*9.81*load/2
  p=N/(.52*span*w)
  life.append([version,w,h,span,mu,load,round(p,5),round(N*mu,2),round(p/(old['mass']*9.81*load/2/(.52*span*50)),3)])
save('tread','版本,总接地带宽mm,沟底厚mm,接地长度mm,假设摩擦,载荷倍数,平均压强MPa,单侧摩擦上界N,相对P6压强',life)
# Compare existing friction clamp with a positive backup. No thread torque prescription.
lock=[]
for loss,mu,keyforce in product([20,55,85,100],[.06,.09,.15],[0,5,10]):
 demand=1.8*.12*6*9.81/4
 clamp=100*(1-loss/100)*mu
 lock.append([loss,mu,keyforce,round(clamp,3),round(demand,3),round(clamp-demand,3),round(clamp+keyforce-demand,3),'停用'if loss>=85 or clamp<demand else '条件内'])
save('lock','预紧损失%,界面摩擦,假设二次止挡N,摩擦保持N,横向需求N,单靠摩擦余量N,含假设止挡余量N,维护判断',lock)
# Geometry envelopes, inertia screening with full bounding distance, no claims of motor reserve.
p27=json.loads((root/'web/parts27.mjs').read_text('utf8')[15:])
p28=json.loads((root/'web/parts28.mjs').read_text('utf8')[15:])
points=[]
for k,g in {**p27,**p28}.items():
 if g.get('family')=='头部' or g.get('joint')=='head':
  coords=g['pos'];points.extend(zip(coords[0::3],coords[1::3],coords[2::3]))
sweep=[]
for a0 in range(-90,71):
 c=cos(radians(a0/2));s=-sin(radians(a0/2))
 hi=max((y-535)*c-z*s for x,y,z in points)
 lo=min((y-535)*c-z*s for x,y,z in points)
 radius=max(hypot(x,(y-535)*s+z*c)for x,y,z in points)
 sweep.append([a0/2,round(77.7-hi,3),round(86+lo,3),round(166-radius,3)])
save('sweep','俯仰度,上梁间隙mm,距449基面mm,后柱余量mm',sweep)
torques=[]
for e,drag in product([6,12,20],[.01,.035]):
 t=head*(9.81*e*.001+(.085**2)*radians(140))+drag
 torques.append([round(1000*head,3),e,drag,round(t,4),round(2*t,4)])
save('torque','俯仰组克,偏心mm,假定阻力Nm,动态需求Nm,两倍校核目标Nm',torques)
print('head',head,'clearance',min(r[1]for r in sweep))
