from pathlib import Path
import sys
sys.path.append(str(Path(__file__).resolve().parents[1]/'sim19'))
from solid import *
out=root/'docs/SIM24'
site=root/'web/sim24'
for folder in (out/'parts',site):folder.mkdir(exist_ok=True,parents=True)
from pockets import lighten
from tread import grooves
import keys,catch24,radar

from collections import Counter
spec=json.loads((root/'docs/SIM18/assembly.json').read_text('utf8'))
catalog={};solids=[];entries=[]
silver='a2b7c0';ink='284452';ivory='f5f0dd';teal='158980';amber='fc913a';black='172635';mint='6bffe6'
def reg(key,name,kind,size,holes=(),material='铝合金',color=silver,make=True,**other):
 d=dict(name=name,kind=kind,size=size,holes=holes,material=material,color=color,make=make,**other)
 assert key not in catalog
 catalog[key]=d
def plate(k,name,w,h,t,holes=(),**kw):reg(k,name,'plate',[w,h,t],holes,**kw)
def shaft(k,name,d,b,t,**kw):reg(k,name,'round',[d,b,t],**kw)
def pack(k,name,w,h,t,color=ink):plate(k,name,w,h,t,material='接口包络',make=False,color=color)
def tube(k,name,w,h,t,a,**kw):reg(k,name,'tube',[w,h,t],wall=a,**kw)
def grid(x,y,d):return [[a,b,d] for a in (-x,x)for b in(-y,y)]
def parts():
 for i,p in enumerate(spec['plates'][:5]):
  holes=list(p['holes'])
  if i==0:holes.extend([[102,86,16],[-102,86,16],[0,91,10]])
  if i==4:holes.extend([[102,96,12],[-102,96,14]])
  if i==3:holes.extend([[0,0,16]])
  plate('P0'+str(i+1),p['name'],p['w'],p['h'],p['t'],holes,color=teal if i==2 else silver)

 tube('P07','上部支柱',18,18,236,2,color=ink)
 plate('P08','底盘纵梁',272,124.5,20,[[z,y-106.75,5.5] for z in [-90,92]for y in [54,100]]+[[0,y,36,108] for y in [-27,27]],color=ink)
 plate('P09','肩梁垫板',148,54,10,grid(64,20,4.5)+[[-39,0,39,5],[0,0,12],[36,0,14]],color=ink)
 shaft('P10','板卡支柱',9,4.5,14)
 plate('P11','电池滑轨',16,162,10,[[0,u,4.5] for u in [-45,45]])
 pack('E01','动力电池',220,76,158,teal)
 for k,n,w,h,d in [('E02','控制器',53,22,92),('E03','电机驱动',104,28,88),('E04','电源变换',94,22,46)]:pack(k,n,w,h,d,teal)
 pack('E05','抽屉拉手',100,18,7,amber)
 shaft('T01','驱动轮芯',139,10.05,81,holes=[[round(43*cos(i*pi/4),3),round(43*sin(i*pi/4),3),28]for i in range(8)],color=ink)
 shaft('T02','前导轮',63,8.1,80,color=ivory)
 shaft('T03','支重轮',39,7.1,80,color=teal)
 for k,n,d,l in [('T04','后驱动轴',10,101),('T05','前导轮轴',8,104),('T06','支重轮轴',7,104)]:
  shaft(k,n,d,0,l,material='钢',color=amber)
 shaft('T07','驱动减速机',38,0,104,material='接口包络',make=False)
 reg('T08','橡胶履带','belt',[503,160,98],material='等效环带',color=black,make=False,depth=10,profile=[[-165,80,80],[150,30,30],[216,60,42]])
 shaft('T09','支重轮隔套',14,7.2,10.5)
 shaft('T10','导轮隔套',16,8.2,10.5)
 # Opposed cheek plates with output bearing, floating motor slot and tie pattern.
 plate('S01','肩内支承板',148,54,6,[[36,0,22],[-39,0,12,5]]+grid(64,20,4.5)+[[x,y,3.4,5]for x in [-49.5,-28.5]for y in [-10.5,10.5]],color=teal)
 plate('S02','肩外支承板',148,54,6,[[36,0,22],[-39,0,14,5]]+grid(64,20,4.5),color=teal)
 shaft('S03','肩轴承外形',22,10,6,material='轴承单元',make=False)
 shaft('S04','肩输出轴',9.99,0,91,material='钢')
 shaft('S05','肩主动轮',15.15,6.02,9,material='16齿接口',color=amber,make=False)
 shaft('S06','肩从动轮',45.68,10.03,9,material='48齿接口',color=amber,make=False)
 shaft('S07','驱动短轴',6,0,23,material='钢')
 shaft('S08','肩减速电机',36,0,56,material='接口包络',make=False,color=ink)
 shaft('S09','肩板隔柱',8,4.5,20)
 reg('S10','同步带','belt',[111,50,9],material='83齿节距3试配',color=black,make=False,profile=[[-75,0,9.6],[0,0,24.9]],depth=1.9)
 plate('A01','双片摇臂',316,28,3,[[x,0,10.05]for x in [-144,144]]+
       [[x,y,3.4]for x in [-152,-136,136,152]for y in [-8,8]]+
       [[x,0,15,53]for x in [-84,0,84]],color=ivory)
 shaft('A02','肩连接法兰',32,10.02,33,holes=grid(8,8,3.4),color=teal)
 plate('A03','腕部安装耳',28,28,1.5,[[0,0,10.1]]+grid(8,8,3.4),color=teal)
 for j in range(4):
  tube('W0'+str(j+1),'伸缩腕第'+str(j+1)+'级',30-3.4*j,26-3.4*j,98,1.3,color=ink if j%2==0 else silver)
 pack('W05','收线减速机',22,36,22,amber)
 # Opposite-hand lead screw + independent guide rods. Fingers fasten laterally.
 plate('G01','夹指承力片',84,28,6,[[-35,y,3.4]for y in [-9,9]],color=ivory)
 plate('G02','夹指防滑垫',60,28,3,material='弹性体',color=black)
 guide=[[0,-9,5.1],[0,9,5.1],[0,0,8.1]]
 plate('G03','双导杆滑块',40,28,12,[[u-10,v,d]for u,v,d in guide]+[[13,y,3.4]for y in [-9,9]],material='自润滑料',color=teal)
 plate('G04','夹爪端板',26,30,6,guide)
 shaft('G05','双向丝杠芯',8,0,188,material='钢',color=amber)
 shaft('G06','夹爪导杆',5,0,188,material='钢')
 plate('G07','中置传动座',26,30,36,guide,material='减速与联轴接口',make=False,color=amber)
 plate('G08','导杆后桥',188,28,4,[[-91,0,3.4],[91,0,3.4]],color=ink)
 plate('G09','腕部底座',38,27,5,color=ink)
 # Front and rear access panels with separate inlet and outlet.
 plate('C01','前检修盖',308,224,4,[[x,y,7,52]for x in (-86,86)for y in (-85,-72,-59,-46)]+[[0,26,34]],material='聚合物',color=ivory)
 plate('C02','后排风盖',308,224,4,[[0,y,6,34 if y in (4,54) else 43]for y in (4,14,24,34,44,54)]+[[x,y+29,3.4]for x in (-25,25)for y in (-25,25)],material='聚合物',color=ivory)
 plate('C03','侧检修盖',298,156,4,material='聚合物',color=ivory)
 plate('C04','顶部盖板',316,310,6,[[0,0,16]],material='聚合物',color=ivory)
 plate('C05','轴流风扇框',60,60,15,[[0,0,48]]+grid(25,25,3.4),material='风扇包络',color=ink,make=False)
 shaft('C06','前状态窗',33,0,5,material='灯模组',color=mint,make=False)
 pack('C07','前盖饰条',306,12,4,amber)
 shaft('H01','回转轴盘',124,17,22,color=ink)
 plate('H02','云台底座',282,46,8,[[0,0,15]],color=ink)
 plate('H03','俯仰支架',44,100,8,[[0,36,12.1]],color=teal)
 shaft('H04','俯仰销',12,0,21,material='钢',color=amber)
 pack('H05','头部相机壳',248,88,106,ivory)
 pack('H06','显示窗',230,76,5,black)
 pack('H07','表情光条',18,39,3,mint)
 shaft('H08','相机镜组',15,0,12,material='相机',make=False,color=teal)
 plate('H09','悬臂雷达后柱',40,185,10,color=ink)
 plate('H10','顶部雷达托臂',40,223,8,[[0,72,10]],color=silver)
 shaft('H11','雷达模组',86,0,28,material='雷达',color=black,make=False)
 plate('H12','后柱根座',40,60,10,color=ink)
 for no,d,length,name in [(1,3,39,'肩法兰贯穿杆'),(2,3,4.5,'腕耳铆接杆'),(3,3,18,'夹指贯穿杆'),(4,4,32,'肩座对拉杆'),(5,5,24,'履带板连接杆'),(6,4,22,'电控托柱连接杆'),(7,3,19,'风扇固定杆')]:
  shaft('F0'+str(no),name,d,0,length,material='紧固件光杆包络',make=False,color=amber)
 # New component envelopes and interfaces
 for k,d in [('T01',22),('T02',17),('T03',14),('H01',34)]:
  catalog[k]['holes']=[]
  catalog[k]['pocket']=[d,3 if k!='H01' else 4,5 if k in ['T01','H01'] else 4]
 catalog['P08']['holes']=catalog['P08']['holes'][:4]
 catalog['P08']['web']=2.5
 for k in ['C01','C02','C03','C04']:catalog[k]['skin']=1.6
 catalog['T07'].update(size=[37,0,72.5],name='行走 Pololu 4756')
 catalog['S08'].update(size=[37,0,72.5],name='肩部 Pololu 4756')
 catalog['S01']['holes']=catalog['S01']['holes'][:6]+[[round(-39+15.5*cos(i*pi/3),4),round(15.5*sin(i*pi/3),4),3.4,5]for i in range(6)]
 catalog['S01']['holes'][1][2]=12.6
 catalog['S04']['size'][2]=122
 catalog['S07']['size'][2]=16
 radar.set_head(catalog)
 catalog['S03']['name']='SKF 61900-2RS1'
 catalog['S10']['name']='Gates 249-3M-9'
 catalog['C05']['name']='NF-A6x15 FLX'
 catalog['W05']['name']='腕部 3044 与卷筒'
 catalog['G08']['holes'].append([0,0,16,30])
 for n,k,d,b,t in [('肩助力卷簧盒','S11',45,10.1,22),('电机输出段','T11',6,0,16),('异径联轴器','T12',19,6.1,20),('腕侧轴环','S12',16,10.1,5)]:
  shaft(k,n,d,b,t,make=False,material='接口包络',color=amber)
 catalog['T13']={**catalog['T12'],'name':'异径联轴器镜像'}
 catalog['C02']['outer']=-1
 catalog['C04']['outer']=-1
 # Opposite-handed side cover.
 catalog['C03']['outer']=-1
 catalog['C08']={**catalog['C03'],'outer':1,'name':'右侧检修盖'}
 pack('G10','夹爪 3044 驱动',36,12,12,amber)
 # D21.1 local sourcing and flat stock
 for k in ['T01','T02','T03']:
  catalog[k].update(material='POM')
  catalog[k]['size'][2]=48
 for k in ['H01','H02','H03','H09','H12','P09','G04','G09','P11']:
  catalog[k]['material']='PA-CF'
 for k in ['C01','C02','C03','C04','C08']:
  catalog[k]['material']='ABS'
  catalog[k]['skin']=1.2
 for k in ['T09','T10']:catalog[k]['size'][2]=27.5
 catalog['T08'].update(profile=[[-165,65,65],[105,30,30],[209,71,42]],size=[481,130,60],name='国产窄履带')
 catalog['P03']['holes'][0]=[-190,-11,12]
 catalog['P03']['holes'][1]=[184,-5,8.5,8]
 catalog['P03']['holes'][4]=[80,-46,7.5]
 catalog['T01']['size'][0]=109
 catalog['P08'].pop('web')
 catalog['P08'].update(name='下框剪力板',size=[272,124.5,2])
 catalog['P08']['holes']+=[[z,y,4.5]for z in [-109,109]for y in [-35,35]]+[[0,v,35,100]for v in (-27,27)]
 plate('P12','端部螺纹柱',20,124.5,16,[[0,v,4.5]for v in [-35,35]],color=teal)
 catalog['F05']['size'][2]=6
 shaft('F08','下框柱贯穿杆',4,0,18,material='紧固件光杆包络',color=amber,make=False)
 for k in ['T07','S08']:catalog[k]['name']='FIT0403 '+('底盘' if k=='T07' else '肩部')
 catalog['S03']['name']='国产 6900-2RS'
 catalog['S10']['name']='国产 249-3M-9'
 catalog['C05']['name']='国产 6015 12V'
 catalog['W05']['name']='N20 与卷筒'
 catalog['G10']['name']='横置 N20'
 catalog['E03'].update(size=[116,28,116],name='DRI0041 四板安装区')
 catalog['P01']['holes']+=[[x,y,24]for x in [-104,104]for y in [-64,-22,20,58]]
 for k,t in [('P01',3),('P02',2),('P05',2),('P07',237),('P10',15),('F06',20)]:catalog[k]['size'][2]=t
 # E03 uses a carrier, not direct board screw locations.
 h=catalog['P05']['holes']
 catalog['E02'].update(size=[94,26,152],name='XL22 控制板装配包络')
 catalog['S11']['name']='助力与常闭保持接口'
 h[4:8]=[[u,v,3.4]for u in [-117,-33]for v in [-71,71]]
 h[8:12]=[[u,v,3.4]for u in [-13,95]for v in [-75,33]]
 catalog['P08']['color']=teal
 for k in ['P01','P02','P03','P05','P04','S01','S02','A01']:
  catalog[k]['material']='铝合金'
 # D24.1 inclined lower leading edge and independent output holding shaft
 catalog['P03'].update(size=[420,108,3],edge=[[-210,-54],[93,-54],[210,-31],[210,54],[-210,54]])
 pack('E06','XP24 配电板',94,20,46,teal)
 catalog['T08']['name']='60宽履带'
 catalog['P07']['wall']=1.2
 catalog['P12']['size'][0]=14
 catalog['P08']['size'][2]=1.5
 catalog['P04']['holes']+=[[104*a,26*b,4.5]for a in [-1,1]for b in [-1,1]]
 catalog['S11']['name']='助力簧盒'
 catalog['S04']['size'][2]=138
 catalog['S02']['holes']+=[[-2,0,22],[18,0,9]]
 catalog['S01']['holes']+=[[-2,0,18],[18,0,10]]
 for k in ['C01','C02','C03','C04','C08']:catalog[k]['skin']=1.0
 plate('B01','制动轴安装板',64,92,6,[[0,-13.8,16],[0,19,17]]+[[round(25*sin(a),4),round(-13.8-25*cos(a),4),2.5]for a in [0,2*pi/3,4*pi/3]]+[[u,23,11] for u in (-16,16)],color=teal)
 shaft('B02','BXR-040-10LE 评审包络',56,15,14.5,material='制动器包络',color=amber,make=False)
 shaft('B03','制动轴轴承 688',16,8,5,material='轴承单元',make=False)
 shaft('B04','制动轴',7.99,0,36,material='钢',color=amber)
 shaft('B05','18T 小轮节圆',14.4,8.02,8,material='齿轮节圆',make=False,color=teal)
 shaft('B06','64T 大轮节圆',51.2,10.02,8,material='齿轮节圆',make=False,color=amber)
 shaft('B07','制动轮毂接口芯',14.9,8.02,14,material='接口包络',make=False,color=teal)
 # D24.1 vertical worm shaft and a second, independent output-side holding path.
 # On toothed components only the pitch surfaces are used by the clearance kernel.
 for key in ['S05','S06','S07','S10','S11']:catalog.pop(key)
 def revise(k,w,h,t,holes):
  catalog[k].update(size=[w,h,t],holes=holes)
 screw=[[z,y,4.5]for z in [-39,39]for y in [-20,20]]
 for key in ['S01','S02','P09']:
  revise(key,94,54,10 if key=='P09' else 6,screw+[[13,0,14 if key=='P09'else 22],[-22,0,11],[34,0,9]])
 catalog['P04']['holes']+=[[152*a,z,4.5] for a in (-1,1) for z in (-26,13)]
 catalog['P09'].update(name='肩梁承力座',material='铝合金')
 catalog['S08']['name']='FIT0403 肩驱动'
 shaft('S05','单头蜗杆节圆 m0.8',14.4,8,25,material='渗碳钢节圆',color=amber,make=False)
 shaft('S06','60齿青铜轮缘节圆',48,39,12,material='青铜节圆',color=amber,make=False)
 shaft('S07','蜗杆一体轴颈',7.99,0,87,material='钢')
 shaft('S10','蜗轮轻量轮芯',38.98,10.02,12,holes=[[round(13*cos(i*pi/3),5),round(13*sin(i*pi/3),5),9]for i in range(6)],color=teal)
 shaft('S11','电机D轴包络',6,0,15.4,material='电机轴',color=amber,make=False)
 shaft('S13','双径联轴器 6-8',16,8.06,24,material='连接件',color=teal,make=False)
 shaft('S14','688-2RS 轴承',16,8,5,material='轴承单元',make=False)
 plate('S15','蜗杆轴承横座',19.96,25,8,[[0,0,16]],color=teal)
 plate('S16','减速电机法兰',42,50,4,[[0,0,13]]+[[round(15.5*cos(i*pi/3),4),round(15.5*sin(i*pi/3),4),3.4]for i in range(6)]+grid(14,20,3.4),color=teal)
 plate('S17','悬挂板',38,66,3,[[-12,27,3.4],[12,27,3.4],[0,0,18]],color=teal)
 shaft('S18','常压摩擦环',24,12,1.5,material='复合摩擦料',color=black,make=False)
 shaft('S19','花键摩擦盘',24,8.02,3,material='钢')
 shaft('S20','碟簧与调压垫包络',22,9,6,material='预压组件',color=amber,make=False)
 plate('S21','抗转压板',26,29,3,[[0,0,9]],color=teal)
 shaft('S22','锁紧调整座',23,8.1,4,material='固定环',make=False)
 shaft('S23','轴向承载环包络',17,8.05,3,material='轴承单元',color=amber,make=False)
 for k in ['C03','C08']:
  catalog[k]['notch']=[-31.2,26.5,-54]
  catalog[k]['edge']=[[-149,-78],[149,-78],[149,78],[-4.7,78],[-4.7,-54],[-57.7,-54],[-57.7,78],[-149,78]]
 # BXR reference replaced by the REACH 40LE size. Model a face pocket for the square hub.
 catalog['B02'].update(name='瑞迪 REB18 / 40LE',size=[56,16,14.5])
 catalog['B04']['size'][2]=43
 catalog['B07'].update(name='19方制动轮毂',kind='plate',size=[18.95,18.95,4.5],holes=[[0,0,8.02]])
 catalog['B01']['holes']+=[[x,y,3.4]for x in (-26,26)for y in (-24,-12)]
 plate('B08','制动轴第二支承',64,36,6,[[0,0,16]]+[[x,y,3.4]for x in (-26,26)for y in (-10.2,1.8)],color=teal)
 shaft('B09','制动支承隔柱',6,3.4,12)
 shaft('B10','制动支承螺栓杆部',3,0,24,material='紧固件光杆包络',color=amber,make=False)
 # Replaceable wear interfaces. W11-13 housed in lower end, W21-23 on upper inner tube.
 for j in range(3):
  w,h,_=catalog['W0'+str(j+2)]['size']
  tube('W1'+str(j+1),'下口导向带'+str(j+1),w+.8,h+.8,9,.26,material='耐磨带',color=amber)
  tube('W2'+str(j+1),'上端导向带'+str(j+1),w+.52,h+.52,9,.26,material='耐磨带',color=teal)
 for k in ['G03','G04','G07']:
  for l in catalog[k]['holes']:
   if l[2]==5.1:l[1]=10 if l[1]>0 else -10
 catalog['G03']['holes']=[h for h in catalog['G03']['holes'] if h[2]!=8.1]
 catalog['G03']['seat']=[-10,0,12.12,11.62]
 for hand,label in [('L','左旋'),('R','右旋')]:
  plate('G11'+hand,'可换'+label+'丝母 Tr8×2',12,11.5,11.96,[[0,0,8.05]],material='自润滑料',color=amber)
 shaft('G12','防窜定位销',1.98,0,4.9,material='钢')
 # Belt is a field-replaceable cartridge. Core and coating are not independently tensioned.
 for k,w in [('T01',112.44),('T02',66.45),('T03',42.45)]:
  catalog[k]['size'][0]=w
  catalog[k]['size'][2]=50
 for k in ['T09','T10']:catalog[k]['size'][2]=26.5
 catalog['T08'].update(name='1050-HTD5M-50 带芯',size=[472,120,50],depth=3.80,profile=[[-165,65,60.055],[105,30,25.055],[209,71,37.055]])
 reg('T14','加覆防滑磨耗层','belt',[481,130,50],material='浇注弹性体',color=black,make=False,depth=4.945,profile=[[-165,65,65],[105,30,30],[209,71,42]])
 # Local shunt board near XP23; resistors use a shared aluminium spreader.
 pack('E07','XR24 双路回灌板',120,28,76,teal)
 pack('E08','RX24 50W 电阻装配区',82,18,32,amber)
 plate('E09','泄放电阻均热板',182,44,2.5,grid(85,17,3.4)+[[x+off,v,4.2,2]for x in [-45,45]for off,v in [(-20,-10.75),(20,10.75)]])
 pack('E10','抱闸升压和双路节能控制',85,21,48,teal)
 # D24.2 material cuts. Holes preserve a continuous skin next to bearing seats.
 catalog['P03']['holes'][9:]=[[-155,2,33,18],[-25,0,36,118],[128,4,34,40],
   [-164,35,19,38],[-146,-34,19,29],[-60,34,18,58],[17,34,18,42],[142,36,18,68]]
 catalog['H02']['holes']+=[[x,0,24,30]for x in (-99,-39,39,99)]
 catalog['H09']['holes']=[[0,y,22]for y in (-64,-32,0,32,64)]
 catalog['H12']['holes']=[[0,y,20]for y in (-12,12)]+[[x,-26,3.4]for x in (-11,11)]
 catalog['G08']['holes']+=[[x,0,14,33]for x in (-54,54)]
 catalog['G01']['holes']+=[[5,0,20,36]]
 catalog['P12']['relief']=[9,85,4.25]
 catalog['P09']['relief']=[83,37,3]
 catalog['P04']['holes']+=[[u,0,18]for u in [-28,28]]
 catalog['T04']['size'][2]=97
 catalog['T05']['size'][2]=90
 catalog['T06']['size'][2]=90
 # Safety line and spring-deployed ratchet. A 16 mm pitch drum has 48 arrest positions per turn.
 plate('W31','安全鼓支耳',32,38,1.5,[[0,4,5.1],[-1,-12,3.4],[-12,-12,3.4]],color=teal)
 shaft('W32','独立收绳鼓芯',15.2,5.05,14,material='POM',color=ivory)
 shaft('W33','48齿止跌棘轮齿顶',22,5.02,3,material='棘轮包络',make=False,color=amber)
 shaft('W34','安全鼓轴',4.99,0,36,material='钢')
 pack('W35','弹簧棘爪与退爪器',18,16,18,teal)
 shaft('W36','安全绳原点长度',.8,0,111,material='安全绳',make=False,color=amber)
 # Cross pins retain the two shaft saddles, outside the two bearing races.
 for k in ['S01','S02']:
  catalog[k]['holes']+=[[-18.2+u,v,2.7]for u in [-10.25,10.25]for v in [-19.5,19.5]]
 catalog['S17']['holes']=[[-10.25,27.5,2.7],[10.25,27.5,2.7],[0,0,18]]
 shaft('S24','蜗杆横座对穿销',2.5,0,32,material='紧固件光杆包络',color=amber,make=False)
 # Relieve the wings of the inner cheeks while preserving the bearing and fastener lands.
 catalog['B01']['holes']+=[[x,4,9] for x in [-16,16]]
 keys.modify_parts(catalog,plate,shaft,grid,amber,teal)
 catch24.parts(catalog,plate,shaft,amber,teal)
 radar.mount(catalog,plate,ink,silver)
def build():
 parts()
 for k,d in catalog.items():
  d['shape']=part_shape(d)
  d['shape']=radar.machine(k,d)
  if k=='P03':
   d['shape']=cut(d['shape'],section([(93,-54),(215,-54+122*23/117),(215,-60),(93,-60)],5))
  if k=='B01':
   for z in [-26,26]:d['shape']=cut(d['shape'],move(cyl(3.3,14),(z,40,0),'y')[0])
  if k=='P12':
   for z in [0]:
    for sign in [-1,1]:
     tool=move(cyl(4.2,18),(z,sign*54.25,0),'y')[0]
     d['shape']=cut(d['shape'],tool)
  if k=='S15':
   for z in [-10.25,10.25]:d['shape']=cut(d['shape'],move(cyl(2.7,21),(0,z,0),'x')[0])
  if k=='P09':
   for z in [-13,26]:d['shape']=cut(d['shape'],move(cyl(3.3,14),(z,21,0),'y')[0])
  if k in ('C03','C08'):
   d['shape']=cut(d['shape'],box(53,134,8,-31.2,13,0))
  if k=='B02':
   # Left and right use a symmetric envelope for the square rotor.
   d['shape']=cut(d['shape'],cyl(28,18))
  if k=='B07':
   d['shape']=BRepAlgoAPI_Common(d['shape'],cyl(22.95,6)).Shape()
  if k=='G03':
   d['shape']=cut(d['shape'],box(12.12,11.62,14,-10,0,0))
   d['shape']=cut(d['shape'],move(cyl(2.05,18),(-23.5,0,0),'x')[0])
  if k.startswith('G11'):
   d['shape']=cut(d['shape'],move(cyl(2.05,3),(-6.5,0,0),'x')[0])
  if k=='S13':
   # 8.06 mm and 6.08 mm bores, 11 mm on motor side.
   d['shape']=cut(cut(cyl(16,24),cyl(6.08,26)),cyl(8.06,14,0,0,-6))
  if k=='T14':d['shape']=grooves(d)
  d['shape']=keys.machine(k,d)
  d['shape']=catch24.machine(k,d)
  # Net material left after two-sided turning and milling.
  d['shape']=lighten(k,d,cut,box,cyl)
  props=GProp_GProps()
  BRepGProp.VolumeProperties_s(d['shape'],props)
  d['cg']=list(props.CentreOfMass().Coord())
  d['vol']=round(volume(d['shape']),4)
 def add(k,x,y,z,axis='z',angle=0,joint='fixed',side=0):
  obj,mat=move(catalog[k]['shape'],(x,y,z),axis,angle)
  obj,mat=keys.flip(k,x,catalog[k],obj,mat)
  if k in ('S04','B06','S06','S10'):joint='shoulder'
  entries.append(dict(id=k,mat=mat,side=side,joint=joint,tag=k+'-'+str(1+sum(a['id']==k for a in entries))))
  solids.append(obj)
 for k,y,z in [('P01',170.5,0),('P02',43.5,0),('P04',411,0),('P05',188,-10)]:add(k,0,y,z,'y')
 for s in [1,-1]:
  for v in [-1,1]:
   add('P07' if v>0 else 'P13',144*s,290.5,135*v,'y')
   add('P10',84*s,179.5,60*v,'y')
   add('F06',84*s,179,60*v,'y')
   add('F07',25*s,326+25*v,-147.5)
   for z in [-90,92]:add('F05',136*s,77+23*v,z,'x')
  add('P08',133.75*s,106.75,0,'x')
  for z in (-109,109):
   add('P12',125*s,106.75,z,'x')
   for y in [71.75,141.75]:add('F08',126*s,y,z,'x')
  add('P09',152*s,382,-13,'x')
  add('P11',94*s,49.5,0,'y')
  add('P03',136.5*s,76,25,'x')
  add('T14',190*s,0,0,'x')
  add('T08',190*s,0,0,'x')
  add('T01',190*s,65,-165,'x')
  add('T02',190*s,71,209,'x')
  add('T07',72.75*s,65,-165,'x')
  add('T11',117*s,65,-165,'x')
  add('T12' if s>0 else 'T13',124*s,65,-165,'x')
  add('T04',173.5*s,65,-165,'x')
  add('T05',177*s,71,209,'x')
  add('T10',151.5*s,71,209,'x')
  for z in [-45,50,105]:
   add('T03',190*s,30,z,'x')
   add('T06',177*s,30,z,'x')
   add('T09',151.5*s,30,z,'x')
  add('S01',160*s,382,-13,'x')
  add('S02',186*s,382,-13,'x')
  for x in [160,186]:add('S03',x*s,382,0,'x')
  add('S04',178*s,382,0,'x')
  for key,x,y in [('B01',104,363),('B02',93.75,349.2),('B03',104,349.2),('B03',122,349.2),('B04',105.5,349.2),('B05',114,349.2),('B06',114,382),('B07',97.5,349.2),('B08',122,349.2)]:add(key,x*s,y,0,'x')
  for z in (-26,26):
   for y in (339,351):
    add('B09',113*s,y,z,'x')
    add('B10',113*s,y,z,'x')
  add('S12',242*s,382,0,'x')
  add('S06',173*s,382,0,'x')
  add('S10',173*s,382,0,'x')
  for key,y in [('S08',261.75),('S11',305.7),('S16',300),('S13',315.5),('S07',362),('S05',382),
                ('S14',362.5),('S14',401.5),('S15',362.5),('S15',401.5),('S18',333.75),('S18',338.25),
                ('S19',336),('S21',331.5),('S21',340.5),('S20',345),('S22',350),('S23',368),('S23',396)]:
   add(key,173*s,y,-31.2,'y')
  for y in (362.5,401.5):
   for z in [-41.45,-20.95]:add('S24',173*s,y,z,'x')
  keys.attach(s,add,catalog)
  add('S17',190.5*s,335,-31.2,'x')
  for y in [362,402]:
   for z in [-52,26]:
    add('S09',173*s,y,z,'x')
    add('F04',173*s,y,z,'x')
  tip=sqrt(288**2-84**2)
  a=-degrees(atan2(84,tip))
  def arm(k,x,y,z,axis='x',angle=0,joint='arm'):add(k,218*s+x,y,z,axis,angle,joint,s)
  arm('A02',0,382,0,angle=a)
  for u,v,_ in grid(8,8,3):
   dy=u*sin(radians(a))+v*cos(radians(a));dz=u*cos(radians(a))-v*sin(radians(a))
   arm('F01',0,382+dy,dz)
   for q in [-1,1]:arm('F02',17.25*q,298+dy,tip+dz)
  for q in [-1,1]:
   arm('A01',q*18,340,tip/2,angle=a)
   arm('A03',q*15.75,298,tip,angle=a)
  for i in range(4):arm('W0'+str(i+1),0,316 if i==3 else 316.5,tip,'y',joint='stage'+str(i))
  for j in range(3):
   arm('W1'+str(j+1),0,272.5,tip,'y',joint='stage'+str(j))
   arm('W2'+str(j+1),0,360,tip,'y',joint='stage'+str(j+1))
  for x in (-15.75,15.75):arm('W31',x,374,tip+8,joint='stage0')
  arm('W32',0,378,tip+8,joint='stage0')
  arm('W33',9,378,tip+8,joint='stage0')
  arm('W34',0,378,tip+8,joint='stage0')
  catch24.attach(arm,tip)
  arm('W35',4,378,tip+29,'z',joint='stage0')
  arm('W36',0,322.5,tip,'y',joint='stage0')
  arm('W05',0,324,tip-24,'z')
  def hand(k,x=0,y=0,z=284,axis='x',joint='hand'):arm(k,x,247+y,z,axis,joint=joint)
  hand('G10',z=265,axis='z');hand('G07');hand('G08',z=269,axis='z');hand('G09',y=15+2.5,z=tip,axis='y')
  for q in [-1,1]:
   joint='finger'+str(q)
   for y in [-9,9]:hand('F03',q*76,y,307,joint=joint)
   hand('G01',q*70,z=342,joint=joint)
   hand('G02',q*65.5,z=350,joint=joint)
   hand('G03',q*79,z=294,joint=joint)
   hand('G04',q*91)
   hand('G06',y=q*10)
   hand('G11L' if q==-1 else 'G11R',q*79,z=284,joint=joint)
   hand('G12',q*79,z=276.45,axis='z',joint=joint)
  hand('G05')
 add('E01',0,92.5,-19)
 add('E05',0,92.5,63.5)
 add('E02',-75,212,-10);add('E03',41,205,-31);add('E04',35,202,56);add('E06',35,227,56)
 add('E07',-64,265,-55)
 add('E09',0,259.25,100,'y')
 for x in [-45,45]:add('E08',x,269.5,100)
 add('E10',62,265,-66)
 add('C01',0,297,155)
 add('C02',0,297,-155)
 add('C04',0,416,0,'y')
 add('C05',0,326,-145.5)
 add('C06',0,323,155)
 add('C07',0,201,159)
 add('H01',0,430,0,'y')
 add('H02',0,445,0,'y',joint='yaw')
 add('H05',0,535,0,joint='head')
 add('H06',0,535,55.5,joint='head')
 add('H08',0,535,64,joint='head')
 for s in [-1,1]:
  add('C03' if s>0 else 'C08',157*s,266,0,'x')
  add('H03',135*s,499,0,'x',joint='yaw')
  add('H04',134.5*s,535,0,'x',joint='yaw')
  add('H07',51*s,536,59.5,joint='head')
 add('H09',0,520.85,-173.5)
 add('H10',0,613.95,-72,'y')
 add('H11',0,632.6,0)
 add('H12',0,424,-151,'y')
 add('H13',0,413.5,-135,'y')
 for s in (-1,1):add('H14',144*s,399,-135,'y')
def output(full=True):
 labels=[e['tag'] for e in entries]
 n,hits=check(solids,labels)
 table(out/'interference.csv','零件A,零件B,公共体积mm3',hits)
 print('ASSEMBLY',len(entries),len(catalog),n,len(hits),hits[:30],flush=True)
 if not full:return
 assert not hits
 builder=BRep_Builder();assembly=TopoDS_Compound();builder.MakeCompound(assembly)
 for shape in solids:builder.Add(assembly,shape)
 print('BOUNDS',bounds(assembly),flush=True)
 for k,d in catalog.items():
  assert BRepCheck_Analyzer(d['shape']).IsValid(),k
  if d['make']:export(out/'parts'/(k+'.step'),d['shape'],1)
 restored=export(out/'XL650-24.step',assembly,len(entries))
 assert abs(volume(assembly)-volume(restored))<.01
 data={k:{a:b for a,b in d.items() if a!='shape'} for k,d in catalog.items()}
 counts=Counter(e['id'] for e in entries)
 table(out/'BOM.csv','图号,部件,数量,类型,材料或接口,实体体积mm3',[[k,d['name'],counts[k],'自制候选' if d['make'] else '接口包络',d['material'],d['vol']] for k,d in catalog.items()])
 dump(out/'spec.json',dict(parts=data,instances=entries,pairs=len(entries)*(len(entries)-1)//2,checked=n,hits=hits,bounds=bounds(assembly)))
 dump(site/'assembly.json',dict(parts={k:{**d,**mesh(catalog[k]['shape'])}for k,d in data.items()},instances=entries,checked=n,hits=hits))
 print('VERIFIED',len(solids),len(catalog),flush=True)
if __name__=='__main__':
 build();output('--quick' not in sys.argv)

