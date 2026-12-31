"""Study alternative XR24 divider values. The XR24 source files remain unchanged.

A corner set is a conservative design screen. It does not certify common-mode,
temperature range, semiconductor dynamics, component ratings or an assembled unit.
Run with ngspice on PATH or set NGSPICE to a native batch executable.
"""
from itertools import product
from concurrent.futures import ThreadPoolExecutor
import csv
import numpy as np
from balance import out,save
from regen import run,cases,circuit

# (top, bottom, feedback, ppm top, ppm bottom). Feedback budget is 100 ppm/K.
# A 50 K span covers 25 C to either end of a 0..70 C part rating. Outside that
# range this is not a model of an operating LM393P.
A0=(45300,10000,680000,50,50)
B0=(48700,10000,680000,50,50)
BC=(46400,10000,1000000,50,25)
designs={
 'T0':(A0,B0),
 'T1':(A0,(47000,10000,680000,25,50)),
 'T2':(A0,(46400,10000,680000,50,50)),
 'T3':((44200,10000,1000000,25,25),BC),
 'T4':((44200,10200,2200000,25,25),BC),
}
# 12 mV initial + 16 mV over temperature + 5 mV for operating point
# + 9 mV LM393 input offset. LM393 400 nA + half 250 nA as two-sided stress.
REF=0.012+0.016+0.005+0.009
IB=525e-9
def divider(spec,p):
 rt,rb,rh,x,y=spec
 def band(ppm):return (1+.001)*(1+ppm*50e-6)-1
 return rt*(1+p*band(x)),rb*(1-p*band(y)),rh*(1-.01505*p),2.495+p*REF,p*IB

def bounds(spec):
 # 10 independent endpoints including propagation of loading on TRIP.
 a,b,c,d,e,f,g,h,i,j=np.array(list(product([-1.,1.],repeat=10))).T
 rt=divider(spec,a)[0];rb=divider(spec,b)[1];rh=divider(spec,c)[2]
 ref=2.495+d*REF
 ip=e*IB
 low=.35*(1+f)
 vdd=11.25+1.25*g
 rp=4700*(1+.02*h)
 rs=43000*(1+.02*i)
 rd=100000*(1+.02*j)
 high=(vdd/rp+ref/rh)/(1/rp+1/rh+1/rs+1/rd)
 def crossing(v):return ref+rt*(ref/rb+(ref-v)/rh+ip)
 up,down=crossing(low),crossing(high)
 return [len(a),min(up),max(up),min(down),max(down),min(up-down),max(up-down)]

def study():
 for d in designs:
  for i in (4,11,12):
   yield d,(f'{d}_p{i}',i,10,1,'OK',12.6,1),1,1
 for n,(pa,pb,k,pack) in enumerate(product((-1,1),(-1,1),(-1,1),(9.6,11.1,12.6))):
  yield 'T4',(f'T4_c{n}',11,10,k,'OK',pack,1),pa,pb
 for n,(i,k,p) in enumerate(product((2,4,6,8,10,12,13,14),(-1,1),(-1,1))):
  yield 'T4',(f'T4_i{n}',i,8,k,'OK',12.6,1),p,p
 for a in cases():
  if not a[0].startswith('sw'):
   yield 'T4',('T4_'+a[0],*a[1:]),a[3],a[3]

def model(arg):
 d,c,a,b=arg
 parts=[divider(e,p) for e,p in zip(designs[d],(a,b))]
 return c,parts

def job(arg):
 d,c,a,b=arg
 metrics=run(*model(arg),study='tune',trace=c[0] in ('T0_p11','T2_p11','T4_p11','T4_late','T4_fuseA','T4_overload','T4_normal'),metrics=True)
 return [*metrics,d,a,b]

def fmt(v):
 return [round(float(x),7) if isinstance(x,(float,np.floating)) else x for x in v]

def report(r):
 # This overrides a voltage-only screening label without discarding the raw one.
 hz=max(float(r[21]),float(r[22]))/float(r[2])
 periods=[float(r[n]) for n in (32,34) if r[n]!='']
 notes=[] if r[30]=='筛查通过' else [r[30]]
 if hz>50 or periods and min(periods)<2:notes.append('密集开关')
 return [*r[:38],round(hz,5),'、'.join(notes)or'仅本工况内']

def main():
 for a in cases():
  assert (out/'spice'/(a[0]+'.cir')).read_text('ascii')==circuit(a),a[0]
 with (out/'spice/test.csv').open(encoding='utf-8-sig')as f:keys=next(csv.reader(f))
 keys+=['A首次us','A最短周期us','B首次us','B最短周期us','组合','A偏差','B偏差']
 runs=list(study())
 assert len(runs)==len({r[1][0] for r in runs})
 with ThreadPoolExecutor(max_workers=2)as pool:log=list(pool.map(job,runs))
 t={l[0]:l for l in log}
 assert max(l[20] for l in log)<5
 save('tune/test.csv',[[*keys,'较多开通次每ms','综合复核'],*map(report,log)])
 bands=[['组','支路','上阻Ω','下阻Ω','回差Ω','上温漂ppm','下温漂ppm','端点数','接通低V','接通高V','退出低V','退出高V','回差最小V','回差最大V']]
 summary=[['组','A上阻kΩ','A下阻kΩ','A回差kΩ','B上阻kΩ','B下阻kΩ','B回差kΩ','B最低减A最高mV','A退出高于12.6V的余量mV','最小滞回mV','4A峰V','11A峰V','12A峰V','11A剩余mV','初筛']]
 for d,(ra,rb) in designs.items():
  a,b=bounds(ra),bounds(rb)
  for c,res,L in zip('AB',(ra,rb),(a,b)):
   bands.append(fmt([d,c,*res,*L]))
  gap=(b[1]-a[2])*1000
  off=(min(a[3],b[3])-12.6)*1000
  hys=1000*min(a[5],b[5])
  pp=[t[f'{d}_p{i}'][11]for i in (4,11,12)]
  ok='次序可反转' if gap<0 else '级差不足' if gap<50 else '退出余量不足' if off<200 else '回差不足' if hys<100 else '达到锁停线' if max(pp)>=14.8 else '保留复核'
  summary.append(fmt([d,*[x/1000 for x in [*ra[:3],*rb[:3]]],gap,off,hys,*pp,(14.8-pp[1])*1000,ok]))
 save('tune/bounds.csv',bands)
 save('tune/design.csv',summary)
 for r in summary[1:]:print(r)
 print('simulated',len(log),'max11',max(x[11] for x in log if x[0].startswith('T4_c')))
if __name__=='__main__':main()
