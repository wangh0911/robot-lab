"""W35-C feasibility at the installation envelope. No self-locking/active braking credit.
Prescribed timing, demagnetization, impact travel and material limits are bench gates.
Units mm, N, g, s. A full pitch plus the largest window bounds distance for ANY phase.
"""
from latch import phase,bound,G,B
from balance import *
from math import sqrt,asin,pi
from itertools import product
from magnet import Layout
from pathlib import Path
def items(file):
 with (out/(file+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
def check():
 parts=items('W35-C/components')
 moving=sum(float(a[4])for a in parts if a[3]=='平移')
 effective=moving+next(float(a[4])for a in parts if a[0]=='C12')/3
 maximum=moving+next(float(a[4])for a in parts if a[0]=='C12')
 unit=sum(float(a[4])for a in parts if a[0]!='W38-C')
 assert maximum<1.8 and unit<=16
 trials=[['版本','载荷g','响应ms','腕速mm每秒','质量g','偏置mm','锁舌宽mm','相位数','未锁相位','末齿时间ms','相位最坏mm','连续上界mm','最短窗口ms','入槽所需ms','窗口余量ms','绳峰值N','单指N','结论']]
 phi=[['情景','初相位deg','入槽ms','挡止ms','质量g','位移mm','入槽时间裕量ms','跨齿','状态']]
 k=79000*.4**4/(8*2.4**3*17)
 maxpeaks=[];n=4096
 for name,m,w,off,net in [
   ('配组名义',effective,.460,.018,2.60),
   ('配组上限',1.80,.470,.040,2.30),
   ('导套磨损',1.80,.470,.060,2.30),
   ('旧舌混装',1.80,.550,.025,2.30),
   ('动件超重',2.30,.470,.040,2.30),
   ('回位乏力',1.80,.470,.040,1.20)]:
  for delay,v in product([6,8,10,12,14,16],[0,16.756,26]):
   # Lower limit R=7.8, pitch high R=8.2. The angle includes the whole clearance stack.
   pitch=2*pi/48+.0008
   t=delay*.001+sqrt(2*.55*m/1e6/net)
   s=v*t+.5*9810*t*t
   lo=.0385-asin((w/2+off)/10.25)
   hi=.0395-asin(.225/11)
   end=s+8.2*(pitch+2*hi)
   minTime=2*lo*7.8/sqrt(v*v+2*9810*end)
   need=sqrt(.84*m/1e6/net)
   # Lobes sampled at the small radius, less window time. Also sample large radius.
   a=[phase(i/n,v,delay,rad,w,.0385,off,net,m,.0008)for rad in (7.8,8.2)for i in range(n)]
   caught=[u for u in a if u is not None]
   for grams in [0,90,150,250]:
    ds=bound(grams,218,0)[2]
    d=end+.22
    x=ds+d+2.4
    peak=G+1.45*((v/1000)**2+2*G*d*.001)/(.002*2.10)
    force=(1.10*(B['wrist']+.100)+grams/1000)*peak
    finger=grams/1000*peak/.90
    proof=minTime>need and len(a)==len(caught)
    good=proof and x<=10 and force*2<=100 and finger<=5
    use=grams<=150 and v<=16.756 and name in ('配组名义','配组上限') and delay<=10
    if use:
     assert good and max(caught)[0]<=d,(name,grams,v,delay,minTime,need,x)
     maxpeaks.append((x,force,finger))
    def r(j):return round(j,6)
    trials.append([name,grams,delay,v,r(m),off,w,len(a),len(a)-len(caught),
       r(max(caught)[1]) if caught else '',r(max(caught)[0]+ds+2.4)if caught else '',r(x) if proof else '',
       r(minTime*1000),r(need*1000),r(1000*(minTime-need)),r(force) if proof else '',r(finger) if proof else '',
       ('边界停用' if off>=.040 else '设计范围内') if use else '入槽无法保证' if not proof else '对照超限' if not good else '对照未授权'])
    if name in ('配组上限','旧舌混装','导套磨损')and grams==150 and delay==10 and v==16.756:
     for i,u in enumerate(a[:n]):
      phi.append([name,r(i*7.5/n),r(u[2]),r(u[1]),m,r(u[0]+ds+2.4),r(u[3]),u[4],'捕获']if u else[name,r(i*7.5/n),'','',m,'','','','失捕'])
 save('W35-catch.csv',trials);save('W35-phase.csv',phi)
 x,f,tip=max(maxpeaks)
 # Independent spring, guide and winding screens.
 coef=(4*6-1)/(4*6-4)+.615/6
 stress=lambda force:coef*8*force*2.4/(pi*.4**3)
 stroke=1.12;pre=2.92;load=pre+1.14*stroke
 geometry=Layout()
 L=geometry.circumference*408/1000
 R20=.01724*L/(pi*.1**2)
 current=1.38
 draw=(10*current**2/.94+.65)/.82/9.6
 ds=items('W35-selected')
 wound=items('W35-wound')
 precise=lambda gap,ni:min(float(i[6])for i in wound if i[0]=='13层'and float(i[3])==gap and float(i[4])==ni)
 force=lambda mat,gap,ni:min(float(i[6]) for i in ds if i[0]==mat and float(i[1])==gap and float(i[5])==ni)
 tforce=2*f*8.2/10.25
 require=pre+.25
 pred=.012*(1+2*1.95/3.3)+.013
 full=read('balance.json')['total'][0]
 old=next(float(i[2])*1000 for i in items('weights')if i[0]=='W38-1')
 new=next(float(i[4])for i in parts if i[0]=='W38-C')
 rows=[['项目','下限','计算','上限','单位','状态','依据及缺口']]
 def record(label,value,unit,note,lower=None,upper=None):
  ok=(lower is None or value>=lower)and (upper is None or value<=upper)
  rows.append([label,lower if lower is not None else '',round(value,7),upper if upper is not None else '',unit,('预算内' if ok else '不接受')if lower is not None or upper is not None else '待核',note])
 record('单套不含锁舌',unit,'g','含0.52g绝缘引线粘接预留。称量复核',upper=16)
 record('含三分之一簧质量',effective,'g','假设一端固定',upper=1.80)
 record('含整根簧质量',maximum,'g','实际含胶与滑动件以称量为准',upper=1.80)
 record('成对替换空车',full+2*(unit+new-16-old)/1000,'kg','原估值仅替换两套W35、W38，不重复计重。整机仍按原预算')
 record('锁舌顶端偏置',pred,'mm','总间隙≤0.024/全行程有效导长≥3.3/悬伸≤1.95，附加偏心与跳动合计≤0.013。负载下复测',upper=.040)
 record('压簧刚度',k,'N/mm','丝径0.4中径2.4，17有效圈，G=79000MPa，仅一维',1,1.14)
 record('标称自由长',11.08+2.85/k,'mm','装长11.08时选力2.78至2.92N，19总圈')
 record('压并高度余量',11.08-stroke-19*.4,'mm','堵头刚度与防松待证',lower=1)
 record('压簧最大扭应力',stress(load),'MPa','Wahl修正，弹簧钢疲劳与防腐另核')
 record('压簧应力幅',(stress(load)-stress(2.78))/2,'MPa','高频冲击、端圈磨损未计')
 record('释锁后最小净力',2.78-.25-.18,'N','阻力≤0.25N，剩余吸力≤0.18N，含温漂倾斜验收',lower=2.30)
 record('不利起始吸力',precise(1.245,546),'N','选材，546安匝。要求高于弹簧及阻力合计10%',lower=round(1.1*require,4))
 record('较弱材料对照',force('材料偏差',1.245,546),'N','径隙0.12、低场相对磁导率350及拐点1.4T，工况不可照搬',lower=round(1.1*require,4))
 record('不利保持吸力',precise(.125,136),'N','136安匝，保持行程1.12，含阻力',lower=round(1.1*(load+.25),4))
 record('过激励末端吸力',precise(.125,563),'N','尚未降流时的碰撞风险，实测末端速度、反弹和挡片磨损')
 record('绕线长度',L,'m','408匝，裸铜0.20，漆后≤0.226，13层交错，尚未计引线')
 record('常温铜阻',R20,'Ω','20℃铜电阻率按0.01724Ω·mm²/m')
 record('热态线阻',13.72*.5657*(1+.00393*(85-20))+.20,'Ω','85℃，按13.72m及最大0.5657Ω/m，含0.2Ω连接。整套需测冷态与热态',upper=10)
 record('峰值发热',current**2*10,'W','1.36±0.02A，≤60ms，硬限时，过时退回抱闸')
 record('保持发热',.35**2*10,'W','0.342±0.008A，需确认行程，稳态实测温升',upper=1.4)
 record('升压输入电流',draw,'A','仅一套动作，9.6V、输出效率94%、辅助0.65W、升压效率82%，需核熔断和启动浪涌',upper=3)
 record('理想磁链消退参考',max(float(i[7])for i in ds)*.001*408/24,'ms','按表中最大磁通×408/24V估算，未计漏磁、铁损、涡流、迟滞和机构摩擦。禁止代替实测')
 record('指端最坏位移',x,'mm','全相位保守包络，150g、218mm、滚筒7.8至8.2mm，释放≤10ms',upper=10)
 record('单指要求',tip,'N','摩擦系数≥0.45，必须复核物体承压、握力与动态滑落',upper=5)
 record('安全绳双倍峰值',2*f,'N','吸能有效行程≥2.10mm，集中质量法',upper=100)
 record('锁舌切向设计力',tforce,'N','半径10.25，卷筒8.2，按两倍峰值筛查')
 record('鼻根弯曲名义应力',6*tforce*.90/(2.8*.45**2),'MPa','最小宽0.45，单点最远0.90保守，未计局部集中，另做圆角有限元')
 record('连接桥名义弯曲',6*(load+.25)*5/(3.22*.72**2),'MPa','假设仅传递回位力。冲击、偏载、粘接及二次保持待试验')
 save('W35-budget.csv',rows)
 print('C',unit,maximum,x,2*f,tip,'peak double tangential force',tforce,flush=True)
if __name__=='__main__':check()
