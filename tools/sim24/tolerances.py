"""Worst-case stacks, selective fit requirements and repeatable uniform sensitivity.
Tolerance budgets are requirements, not measured process capability. Dimensions mm.
"""
from balance import *
from arrest import bound,MIN_DRAG
from itertools import product
from math import pi,hypot,atan2,asin,tan,radians,cos,sin
import numpy as np
P=read('spec.json')['parts']
rng=np.random.default_rng(6502405)
N=100000
def u(*args):return sum(rng.uniform(-x,x,N) for x in args)
cases=[['编号','特性','单位','状态','下限','上限','最差小','最差大','P01','P50','P99','模拟超界','样本','结论','工艺或条件']]
factors=[['编号','状态','名义','单项最差偏差','偏差之和','说明']]
def show(i,prop,unit,limits,stage,low,high,X,method):
 a,b=limits
 assert X.min()+1e-8>=low and X.max()-1e-8<=high,(i,stage,low,high,X.min(),X.max())
 pct=np.quantile(X,[.01,.5,.99])
 bad=int(np.sum((X<a)|(X>b)))
 cases.append([i,prop,unit,stage,*map(lambda x:round(float(x),6),[a,b,low,high,*pct]),bad,N,'落在窗口' if low>=a-1e-10 and high<=b+1e-10 else '超界',method])
def stack(i,name,unit,limits,raw,gauged,text,method):
 for stage,(v,f),info in zip(['散装','选配'],[raw,gauged],[text,method]):
  h=sum(f)
  factors.append([i,stage,v,' + '.join(str(round(x,7)) for x in f),round(h,8),info])
  # The limiting side loses clearance for either sign of centre offset.
  if i in ('B3','E1','E2'):
   diam=f[:1] if i=='B3' else f[2:]
   offsets=f[1:] if i=='B3' else f[:2]
   show(i,name,unit,limits,stage,v-h,v+sum(diam),v+u(*diam)-abs(u(*offsets)),info)
  else:show(i,name,unit,limits,stage,v-h,v+h,v+u(*f),info)
def gaps():
 for j in range(1,4):
  p=P['W0'+str(j)];inn=P['W0'+str(j+1)]
  for axis in (0,1):assert abs((p['size'][axis]-inn['size'][axis])/2-p['wall']-.4)<1e-7
  assert P['W1'+str(j)]['wall']==.26
 assert P['G03']['seat'][2:]==[12.12,11.62] and P['G11L']['size']==[12,11.5,11.96]
 stack('W1','腕导带单侧运行隙','mm',(.018,.08),(.14,[.055,.05,.06,.025,.030,.015]),(.040,[.005,.003,.003,.007]),'两管外形各±0.1级、壁厚、带厚、歪斜及温漂','逐面测管配条。名义0.26另加0.10背衬，厚度级差0.01。初装热湿后上至0.058，留0.018磨耗')
 stack('W2','相邻上下导带端隙','mm',(2,8),(87.5-218/3-9,[.35,.35,.2,.8,.12]),(87.5-218/3-9,[.08,.08,.1,.25,.05]),'带中心、带宽、级差与限位误差','夹具定位，单级多伸不超0.25，限位复验')
 stack('W3','最短套接长度','mm',(23,27),(97.5-218/3,[.3,.5,.8,.22]),(97.5-218/3,[.08,.1,.25,.05]),'末级错层0.5另计，最低重叠在末级','装配止挡及绳长分级，套接处量规检查')
 stack('W4','C版锁舌插入深度','mm',(.57,.63),(.6,[.10,.10,.15,.03]),(.6,[.008,.010,.006,.006]),'轮齿、轴线、舌位与磨损','按C14和齿顶实测配套，冷热态及一周转角均需合格')
 stack('W5','C版锁舌退回净距','mm',(.45,.55),(.5,[.12,.08,.10,.09]),(.5,[.02,.03]),'止挡、径跳、偏心和热变形','退爪行程减去W4实测，超出0.55增大插入时间，升降前复核')
 stack('W6','C版槽口单侧间隙','mm',(.118,.222),(.16965,[.030,.02,.065,.016]),(.16965,[.0052,.005,.04]),'半径10.25处槽半角、舌宽、偏置','半角0.039±0.0005 rad，舌宽0.46±0.01，总偏置≤0.040。旧舌禁混')
 stack('C1','导套与锁舌总侧隙','mm',(.016,.024),(.022,[.025,.015,.012]),(.020,[.002,.001,.001]),'内孔、滑块、热膨胀','导向面配磨。优先装至0.018～0.020，升温后和磨损到0.024即换导套')
 stack('C2','锁舌尖端横向偏心','mm',(-.040,.040),(0,[.042,.02,.02]),(0,[.012*(1+2*1.95/3.3),.007,.006]),'导向摆动、轮跳动及安装偏差','按最短3.3导长、最大悬伸1.95折算，调心后以加载全行程实测为准')
 stack('C3','隔磁片有效厚度','mm',(.085,.125),(.105,[.025,.012,.01]),(.105,[.01,.005,.005]),'片厚、压缩和磨损','选配与压合后测厚，核温漂、残磁及冲击压痕')
 stack('C4','起始工作气隙','mm',(1.165,1.245),(1.205,[.05,.06,.03]),(1.205,[.02,.02]),'端盖、衔铁、止挡','逐套复测C3与C7之和，严控上限，配组后再测吸力')
 stack('C5','磁环单边径隙','mm',(.080,.100),(.09,[.030,.020,.035]),(.09,[.003,.003,.004]),'直径、同心及偏摆','热态含偏心测量，磁极全周不得贴合，偏侧磁力需三维实测')
 stack('C6','窄鼻宽度','mm',(.45,.47),(.46,[.018,.012,.008]),(.46,[.005,.003,.002]),'切割、热处理和磨损','热处理后精磨，肩根R0.15，测全高，不以线切割名义值放行')
 stack('C7','限位环后有效行程','mm',(1.08,1.12),(1.10,[.05,.06,.03]),(1.10,[.008,.006,.006]),'连接桥、盖板、胶层','C14按实际装长配垫。结合W4、W5及C4用量规双端复查')
 stack('C8','锁舌轴向滑隙','mm',(.03,.09),(.06,[.04,.04,.02]),(.06,[.01,.014,.006]),'衬套2.86和舌体厚2.80','厚度不低于2.77，控制相对歪斜，两侧角部不得擦碰')
 stack('C9','弹簧装配预压力','N',(2.78,2.92),(2.85,[.17,.24,.08]),(2.85,[.04,.02,.01]),'自由长、刚度、堵头高度','装长11.08实测，扣除摩擦残磁后回位净力≥2.30，冷热态含衰减')
 stack('G1','Tr8丝母座总间隙 X/Y','mm',(.04,.21),(.12,[.07,.06,.05]),(.12,[.015,.015,.035]),'座宽、丝母宽、热湿变形','同温配作。12.12×11.62配12×11.50，判废松旷副')
 stack('G2','防窜定位销有效孔隙','mm',(.015,.12),(.07,[.05,.02,.10]),(.07,[.010,.005,.020]),'独立钻孔偏位及销、孔径','丝母压入座后合钻铰孔，防窜销须防松')
 stack('G3','双导杆有效直径隙','mm',(.03,.16),(.10,[.05,.02,.12,.04]),(.10,[.01,.005,.02,.02]),'滑块孔、杆径、平行度和变形','两孔同装夹铰，杆距20，往复确认无卡滞')
 stack('G4','丝母轴向退让','mm',(.01,.09),(.04,[.05,.05,.03]),(.05,[.01,.01,.012]),'两端面厚度差与环境变化','12厚滑块和11.96丝母实配研磨，禁止端面突出')
 stack('B1','制动轮毂方口总侧隙','mm',(.02,.10),(.05,[.05,.04,.01]),(.055,[.012,.008,.006]),'19方接口按偏差假设，待实物图','按闸转子实测配磨，须复核削角和原厂安装要求')
 stack('B2','制动轴齿侧隙','mm',(.025,.12),(.070,[.12*2*tan(radians(20)),.035,.02]),(.070,[.015*2*tan(radians(20)),.015,.010]),'轴距误差采用2Δa tan20°，叠加齿厚、偏心','32.8中心距配镗，多角度塞尺检。独立闸不计入止跌预算')
 stack('B3','M3闸孔单侧装配余量','mm',(.025,.30),(.20,[.05,.08,.08,.045]),(.20,[.025,.04,.04,.02]),'孔径半差、两板真位、分度','按厂家节圆50检具，安装面定位后配钻')
 stack('S1','摩擦片轴向压紧力','N',(32,38),(35,[7,.42*18,.8,1.8]),(35,[.65,.35,.65,1.25]),'未筛碟簧±20%、轴向叠差×18N/mm、温度、衰减','在压紧工位测力，调垫复验35±0.65N，保留温漂、磨耗和松弛')
 stack('S2','蜗杆轴承轴颈直径隙','mm',(.001,.024),(.01,[.011,.012,.004]),(.011,[.003,.003,.003]),'8孔与7.99轴颈，原始模型为名义值','逐只量圈配磨，另设轴向限位。实际旋转载荷防爬移配合须厂商确认')
 stack('T1','前导轮槽有效侧隙','mm',(.15,.75),(.50,[.12,.04,.18,.08]),(.50,[.05,.02,.10,.05]),'8.5宽长孔和8轴，计双板偏位','定位销与张紧块对正，双向锁紧后复测')
 stack('E1','RX24 螺栓短向单侧余量','mm',(.05,.75),(.20,[.25,.10,.05,.01]),(.60,[.25,.10,.05,.01]),'圆孔改型前即使中心距已修正，孔宽仍不足','两对角槽4.2×6.2，中心40×21.5，螺纹与垫片另核')
 stack('E2','RX24 螺栓长向单侧余量','mm',(.15,2.5),(.20,[.50,.1,.05]),(1.60,[.50,.1,.05]),'基于厂家L2±1，板孔±0.10及螺钉偏差','两槽对中安装，M3横向调节，避免硬掰引脚')
 # Total backlash at wheel pitch R=24. The raw CAD play includes BOTH hub clearances.
 base=.044;key=24*(.006+.018)/5
 mx=2*.10*tan(radians(20))+.026+.015
 show('S3','指端传动总回差折至R24','mm',(.015,.070),'散装',base-mx,base+mx+2*key,
      base+u(2*.10*tan(radians(20)),.026,.015)+rng.uniform(0,key,N)+rng.uniform(0,key,N),
      '含K02、K03尺寸示意间隙。CAD直装不能保证，应按整链测量')
 show('S3','指端传动总回差折至R24','mm',(.015,.070),'选配',.026,.070,
      .042+u(.006,.010)+rng.uniform(0,.012,N),'研配无松键。整链初装0.036～0.048，温变±0.010，可用磨耗0.012，0.060预警')
 # Worst sum of linear tilt and direct offsets at the end of all three guides.
 # Lever arms measured to the fingertip with wrist at maximum travel.
 for st,lo,hi in [('散装',0,.20),('选配',.022,.076)]:
  lengths=[258,185,112]
  def end(q,span):return sum(q*(1+2*x/span) for x in lengths)
  show('W7','指尖自由侧偏上界','mm',(0,6.6),st,0,end(hi,14.2),
       end(rng.uniform(lo,hi,N),rng.uniform(14.2,15.46,N)),'三段同向摆到极限，间距按14.2最小，未扣视觉修正。散装隙仅扫至0.20')
def pitch(Z=209,X=-165,Y=71,mid=105,r=-6.1135):
 circles=[(X,65,65+r),(mid,30,30+r),(Z,Y,42+r)]
 angles=[]
 for i,(x,y,q) in enumerate(circles):
  a,b,v=circles[(i+1)%3]
  angles.append(atan2(b-y,a-x)-asin((v-q)/hypot(a-x,b-y)))
 L=0
 for i,(x,y,q)in enumerate(circles):
  a,b,v=circles[(i+1)%3]
  L+=math.sqrt((a-x)**2+(b-y)**2-(v-q)**2)+q*((angles[i]-angles[i-1])%(2*pi))
 return L
def upper():
 assert P['P13']['wall']==1.2 and P['H14']['size'][0]==15.3 and P['H13']['size'][2]==9
 assert P['C04']['skin']==1 and P['H01']['pocket'][-1]==4
 stack('H1','后柱与端塞总间隙','mm',(.10,.50),(.30,[.16,.12,.15,.08]),(.30,[.045,.04,.04,.04]),'18方管外差、两壁差、15.30塞块和角部占位','按内壁和圆角实测配磨，四角倒1.25后用通规校验，横销合钻')
 stack('H2','跨梁与薄皮装配高差','mm',(-.10,.10),(0,[.18,.12,.15,.22]),(0,[.025,.02,.025,.025]),'后柱、梁厚、盖板和装配翘曲，负值为未贴合','同基准测两柱顶，修配端面和垫片至高差±0.10内，压痕和蠕变另核')
 stack('H3','H14 竖向螺纹啮入','mm',(6.,9.),(7,[.5,.25,.3,.15]),(7,[.25,.08,.06,.10]),'M4×16过9厚梁，计端塞座高、螺杆误差和端面余量','端塞齐平配钻，盲底11深。核完整牙深和横销避让，实际螺钉头须不碰回转件')
 stack('H4','后柱端塞盲孔与横销余肉','mm',(1.5,3.3),(2.30,[.35,.55,.15,.35]),(2.30,[.12,.15,.05,.20]),'横孔中心深15，半径1.70，竖向孔深11。计钻尖和偏心','保留1.5以上实料，11深以实际最深点为准。横孔与立柱同时定位')
 stack('H5','转台四点固定有效啮入','mm',(2.5,3.65),(3,[.35,.4,.18,.25]),(3,[.12,.08,.08,.13]),'M3×22经过13高止口与6厚盖板，设计啮入3，螺纹端检验','通止规、选配螺钉和结合面。P04厚4，预紧与防拔需另测')
 stack('H6','后柱根座螺纹啮入','mm',(5.5,8.2),(7,[.5,.35,.25,.3]),(7,[.25,.15,.08,.30]),'M3×18过10高根座及1厚顶皮，余7进跨梁','逐个复核端面，H13为9厚。额外垫圈须重新计入')
 stack('H7','雷达托板径向孔余量','mm',(.05,.45),(.25,[.10,.15,.06,.04]),(.25,[.035,.045,.03,.025]),'孔径2.50对M2，叠加安装耳与托臂中心偏移和半径差','到货测量后以扫描轴投影为基准合钻，孔余量不替代真实螺钉头部净空检查')
 stack('H8','根座单钉残余夹紧力','N',(55,120),(86,[22,22,16]),(86,[8,10,10]),'四点跨距12，3g根弯矩下每侧两钉，单钉近42.33N；另留约30%','不凭通用扭矩表设定。配对弹性件、实测夹紧力，接触压溃和循环松动另核')
def track():
 nominal=pitch()
 a=(pitch(209.1)-pitch(208.9))/.2
 log=[['调节mm','节线长mm','相对1050mm']]
 for i in range(-40,41):
  x=i/10;l=pitch(209+x)
  log.append([x,round(l,5),round(l-1050,5)])
 save('pitch.csv',log)
 # The convex perimeter changes by at most 2π times the maximum support-function error.
 # This bound also includes the two intermediate tangent rollers.
 for st,err,pitcherr,dt,T,available in [('散装',.60,2.10,45,.8,3.20),('选配',.24,1.05,35,.6,3.60)]:
  terms=[2*pi*err,pitcherr,dt*1050*.000020,T]
  target=1050+.5
  low=target-sum(terms);high=target+sum(terms)
  def travel(t):
   x,y=196.,222.
   for _ in range(34):
    m=(x+y)/2
    if pitch(m)<t:x=m
    else:y=m
   return (x+y)/2-209
  delta=target+u(*terms)
  reference=np.linspace(-10,10,801)
  ans=np.interp(delta,[pitch(209+x)for x in reference],reference)
  show('T2','前导轮实际调节量','mm',(-available,available),st,travel(low)-.00001,travel(high)+.00001,ans,
      '节长、轮位、热差及初张力折长叠加。槽±4，余量用于装配。初张力须按皮带曲线复核')
  factors.append(['T2',st,target,' + '.join(str(round(x,4))for x in terms),sum(terms),'节线目标长，含2π最大轮廓误差、实带节长、热差和预张'])
 print('perimeter',nominal,'gradient',a,'z limits',pitch(205),pitch(213))
if __name__=='__main__':
 gaps();track();upper()
 save('tolerance.csv',cases);save('stacks.csv',factors)
 for stage in ['散装','选配']:
  print(stage,len([r for r in cases if r[3]==stage]),[r[0] for r in cases if r[3]==stage and r[-2]=='超界'])
