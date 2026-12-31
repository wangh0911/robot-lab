"""Parametric screens in SI or N-mm as labelled. No controller interface."""
from weight import *
from math import sqrt,pi,exp
import itertools
q=json.loads((root/'web/mass27.mjs').read_text('utf8')[15:])
m={r[0]:float(r[3]) for r in rows(d/'parts.csv')}
# Each group: mounted mass in grams, anchor radius, skin thickness, supported clear span,
# usable radial play, load-bearing diameter, anchors, hot-face factor, through-wall heat flux.
zones={
 '前盖':(m['C01-1']+21,156,.8,145,.8,4.2,4,.65,16),
 '后盖':(m['C02-1']+40,156,.8,145,.8,4.2,4,.84,30),
 '拼接侧盖':(m['C03-A']+m['C03-B']+5,146,.8,132,.8,4.2,4,.7,18),
 '顶盖薄边假设':(m['C04-1'],146,.8,140,.65,4.5,4,.72,15),
 '头壳轴座':(sum(g for k,g in m.items() if k.startswith('H0'))+14,124,.65,104,1,18,2,.75,22),
 '头部检修盖':(m['H05-L'],79,.8,60,.4,2.5,4,.75,22),
 '电气隔板脚':(m['E27'],47.5,2.4,76,.45,2.5,2,1.15,38)}
heat=[];cycles=[];drop=[];locks=[];joint=[]
def case(Ta,R,W):
 # cabin first-order response, panel follows air with 180 s lag and local heat factor
 x=Ta;out={k:Ta for k in zones}
 for t in range(0,8*3600,5):
  x+=5*(W-(x-Ta)/R)/450
  for k,value in zones.items():out[k]+=5*(Ta+(x-Ta)*value[-2]-out[k])/180
 return x,out
for name,Ta,R,W in [('室内',25,.95,13.4),('夏季',35,1.25,13.4),('高阻堵风',40,2.2,18)]:
 T,values=case(Ta,R,W)
 for key,(g,r,h,L,free,dia,n,scale,flux) in zones.items():
  Tp=values[key]
  for alpha in (75,100):
   # uniform expansion mismatch relative to Al. Add .12 mm assembly eccentricity.
   radial=(alpha-23)*1e-6*r*(Tp-20)
   margin=free-radial-.12
   gradient=flux*(W/13.4)*h*.001/.18
   bow=alpha*1e-6*gradient*L*L/(8*h)
   heat.append([name,key,alpha,round(T,2),round(Tp,2),round(radial,4),round(margin,4),round(bow,4),'需复核' if margin<0 or Tp>=60 or bow>.4 else '筛选内'])
  if key in ("前盖","后盖"):h=1.6
  # Basquin relative sensitivity under a test spectrum, per 100k missions.
  for state,a in [('齐全',n),('少一处',n-1)]:
   damage=0;peak=0
   S=6*max(.28,1-.012*max(Tp-25,0))
   for N,acc,service in [(100000*600,.8,0),(100000*6,3,0),(100000,6,0),(500,0,12)]:
    # the service force acts locally at one hole; Kt times uneven load factor.
    stress=2.6*(service+1.8*g*.001*acc*9.81/a)/(h*dia)
    damage+=N/1e6*(stress/S)**5;peak=max(peak,stress)
   cycles.append([name,key,state,a,round(Tp,2),round(S,3),round(peak,3),float('%.5g'%damage),'缺件停用' if a<n else ('需复核' if damage>=1 or Tp>=60 else '筛选内')])
save('heat','工况,部位,线膨胀ppm每K,舱温℃,板温℃,相对热伸长mm,净余隙mm,热弓高mm,判断',heat)
save('fatigue','工况,部位,连接,有效固定点,板温℃,百万次参考幅MPa,峰幅MPa,Miner损伤,判断',cycles)
# Unilateral Kelvin-Voigt impact. Integrate compression only, dt tied to contact frequency.
def impact(M,H,K,ratio,res):
 c=2*ratio*sqrt(M*K);dt=sqrt(M/K)/res
 v=sqrt(2*9.81*H);x=F=mx=0
 for j in range(10*res):
  f=max(K*x+c*v,0);F=max(F,f);mx=max(mx,x)
  v+=(9.81-f/M)*dt;x+=v*dt
  if x<0 and v<0:break
 else:raise ArithmeticError
 return F,mx*1000
for H,(surface,K,stop),axis in itertools.product([.03,.1,.3],[('硬地',1.8e6,4),('缓冲层',1.6e5,15)],['双履带','单侧边缘']):
 F,x=impact(q['mass'],H,K,.23,600)
 f0,_=impact(q['mass'],H,K,.23,300)
 for k,(g,r,h,L,free,dia,n,scale,flux) in zones.items():
  if k in ("前盖","后盖"):h=1.6
  eff=n if axis=='双履带'else max(n//2,1)
  # accessory response under transmitted chassis acceleration
  s=2.6*(g/1000)*F/q['mass']/eff/(h*dia)
  drop.append([int(H*1000),surface,axis,k,round(F),round(F/q['mass']/9.81,2),round(x,3),round(s,3),round(100*abs(f0/F-1),4),'压到底' if x>stop else '孔边超限' if s>12 else '仅局部筛选内'])
# Check load transfer via the existing central full-thickness bosses as an alternative load path.
save('roof','落高mm,接触,方向,薄边应力MPa,中心四个厚凸台MPa',[[r[0],r[1],r[2],r[7],round(r[7]*.8*4.5/(6*3),3)]for r in drop if r[3]=='顶盖薄边假设'])
save('drop','高度mm,接触,方向,部位,总反力N,峰值载荷倍数,压缩mm,孔边估计MPa,减半步长差%,结果',drop)
# Loose cover first-edge drop. Separate response from assembly impact.
for key in ['H05-L','E27','C03-A','C03-B','C08-A','C08-B']:
 for H,K,width in itertools.product([.3,.8],[22000,135000],[1,12]):
  M=m[key]*.001;F,x=impact(M,H,K,.19,600)
  s=F/(width*(1.6 if key=='E27'else .8))
  joint.append([key,int(H*1000),K,width,round(F,3),round(x,3),round(s,3),'超出线性筛选'if s>12 else '局部筛选内'])
save('loose','散件,高度mm,等效刚度N每m,接触宽mm,峰力N,压缩mm,局压MPa,判断',joint)
# Sleeve remains in metal preload path. Friction is only credited there.
for a in rows(d/'anchors.csv'):
 for loss,mu,offset in [(0.2,.15,.10),(.55,.09,.2),(.85,.06,.40)]:
  L=float(a[7]);eng=float(a[9])-.5-offset
  P=100*(1-loss);capacity=mu*P
  force=1.8*.12*6*9.81/4
  axial=.3*P/(pi*(4.2**2-3.2**2)/4)
  locks.append([a[0],int(loss*100),mu,round(eng,3),round(P,2),round(capacity,3),round(force,3),round((7.4-5.8)/2-offset,3),'滑移风险' if capacity<force or eng<3 else '筛选内'])
save('locks','套件,预紧损失%,摩擦系数,最小啮合mm,剩余预紧N,界面抗滑N,横向需求N,挡圈覆盖mm,判断',locks)
# Auxiliary members; deliberately ignore material outside minimum cross-section.
beams=[]
for a in [1,3,8]:
 F=.36*a*9.81;I=6*9**3/12;L=288
 beams.append(['H13 后梁',a,round(I,2),round(F,2),round(F*L/4*4.5/I,2),round(F*L**3/(48*69000*I),4),'跨中集中载荷'])
 # two independent rails, effective length 54 mm, conservative pinned ends
 I=2*16*2.5**3/12;F=q['mass']*a*9.81/2
 beams.append(['P12 双边柱',a,round(I,2),round(F,2),round(F/80,2),round(F*54/(69000*80),4),'欧拉临界 '+str(round(pi*pi*69000*I/54**2))+' N'])
save('beam','构件,载荷倍数,惯性矩mm4,力N,名义应力MPa,位移mm,假设',beams)
# 3 tiers use per-operation *quantity. The old package keeps unaffected lines in full.
bom=rows(d.parent/'SIM25/bom.csv')
def totals(r):return [round(sum(float(a[i])for a in r),2)for i in (5,6,7)]
print('prior',totals(bom))
waste=round(1.15*(sum(float(r[6])for r in rows(d/'diy.csv'))+7.3078),2)
adds=[
 ['新增','P01 P02 P04 P05','单面减材与薄板装夹',4,'件',28,62,145],
 ['新增','P12 H13','开窗、去毛刺',5,'件',8,16,42],
 ['新增','P07 P13','侧孔与压接座工序',4,'根',6,14,30],
 ['新增','C01 C02 C04','改型、孔位、边缘修整',3,'件',10,22,55],
 ['新增','H05','检修开口及对孔',1,'套',12,26,60],
 ['新增','M3','防脱套件，含预涂防松与铆螺母',16,'套',4,9,22],
 ['新增','桥片','铝连接片',4,'片',3,7,18],
 ['新增','M2.5','带锁紧螺母的连接副',14,'套',.45,1,2],
 ['新增','ABS','含试片、15%耗损',waste,'g',.06,.09,.16],
 ['新增','试装','能耗、小料与量检预留',1,'批',10,25,75]]
cost=[]
for scope,k,label,qty,unit,*prices in adds:
 cost.append([k,label,qty,unit,*prices,*[round(v*qty,2)for v in prices]])
save('cost','对象,国内加工增量,数量,单位,低单价,工作单价,高单价,低元,工作元,高元',cost)
v=totals(bom);inc=[round(sum(r[i]for r in cost),2)for i in [7,8,9]]
assert v==[5888.24,9441.24,18970.84],v
new=[round(a+b,2) for a,b in zip(v,inc)]
save('budget','口径,低元,工作元,高元',[['P4 全部旧项',*v],['P6 增量含侧盖',*inc],['P6 整机按耗未抵扣',*new],['沿用旧起订差额情景',*[round(x+529.68,2)for x in new]]])
print(waste,new)
