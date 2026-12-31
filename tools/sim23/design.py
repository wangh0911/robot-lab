from pathlib import Path
import sys
sys.path.append(str(Path(__file__).resolve().parents[1]/'sim19'))
from solid import *
out=root/'docs/SIM23'
site=root/'web/sim23'
for folder in (out/'parts',site):folder.mkdir(exist_ok=True,parents=True)
from pockets import lighten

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
 plate('G01','夹指承力片',84,40,6,[[-35,y,3.4]for y in [-9,9]],color=ivory)
 plate('G02','夹指防滑垫',60,36,3,material='弹性体',color=black)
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
 pack('H05','头部相机壳',248,104,106,ivory)
 pack('H06','显示窗',230,92,5,black)
 pack('H07','表情光条',18,39,3,mint)
 shaft('H08','相机镜组',15,0,12,material='相机',make=False,color=teal)
 plate('H09','悬臂雷达后柱',40,185,10,color=ink)
 plate('H10','顶部雷达托臂',40,223,8,[[0,72,10]],color=silver)
 shaft('H11','雷达模组',86,0,28,material='雷达',color=black,make=False)
 plate('H12','后柱根座',40,60,10,color=ink)
 for no,d,length,name in [(1,3,39,'肩法兰贯穿杆'),(2,3,4.5,'腕耳铆接杆'),(3,3,18,'夹指贯穿杆'),(4,4,32,'肩座对拉杆'),(5,5,24,'履带板连接杆'),(6,4,22,'电控托柱连接杆'),(7,3,19,'风扇固定杆')]:
  shaft('F0'+str(no),name,d,0,length,material='紧固件光杆包络',make=False,color=amber)
 # New component envelopes and interfaces
 for k,d in [('T01',26),('T02',20),('T03',16),('H01',34)]:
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
 catalog['H10']['size'][2]=2.5
 catalog['H11'].update(kind='plate',size=[38.59,33.5,38.59],name='LD19 包络')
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
 # D23.1 inclined lower leading edge and independent output holding shaft
 catalog['P03'].update(size=[420,108,3],edge=[[-210,-54],[93,-54],[210,-31],[210,54],[-210,54]])
 pack('E06','XP23 配电板',94,20,46,teal)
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
def build():
 parts()
 for k,d in catalog.items():
  d['shape']=part_shape(d)
  if k=='P03':
   d['shape']=cut(d['shape'],section([(93,-54),(215,-54+122*23/117),(215,-60),(93,-60)],5))
  if k=='B01':
   for z in [-26,26]:d['shape']=cut(d['shape'],move(cyl(3.3,14),(z,40,0),'y')[0])
  if k=='P12':
   for z in [0]:
    for sign in [-1,1]:
     tool=move(cyl(4.2,18),(z,sign*54.25,0),'y')[0]
     d['shape']=cut(d['shape'],tool)
  # Net material left after two-sided turning and milling.
  d['shape']=lighten(k,d,cut,box,cyl)
  props=GProp_GProps()
  BRepGProp.VolumeProperties_s(d['shape'],props)
  d['cg']=list(props.CentreOfMass().Coord())
  d['vol']=round(volume(d['shape']),4)
 def add(k,x,y,z,axis='z',angle=0,joint='fixed',side=0):
  obj,mat=move(catalog[k]['shape'],(x,y,z),axis,angle)
  entries.append(dict(id=k,mat=mat,side=side,joint=joint,tag=k+'-'+str(1+sum(a['id']==k for a in entries))))
  solids.append(obj)
 for k,y,z in [('P01',170.5,0),('P02',43.5,0),('P04',411,0),('P05',188,-10)]:add(k,0,y,z,'y')
 for s in [1,-1]:
  for v in [-1,1]:
   add('P07',144*s,290.5,135*v,'y')
   add('P10',84*s,179.5,60*v,'y')
   add('F06',84*s,179,60*v,'y')
   add('F07',25*s,326+25*v,-147.5)
   for z in [-90,92]:add('F05',136*s,77+23*v,z,'x')
  add('P08',133.75*s,106.75,0,'x')
  for z in (-109,109):
   add('P12',125*s,106.75,z,'x')
   for y in [71.75,141.75]:add('F08',126*s,y,z,'x')
  add('P09',152*s,382,-36,'x')
  add('P11',94*s,49.5,0,'y')
  add('P03',136.5*s,76,25,'x')
  add('T08',190*s,0,0,'x')
  add('T01',190*s,65,-165,'x')
  add('T02',190*s,71,209,'x')
  add('T07',72.75*s,65,-165,'x')
  add('T11',117*s,65,-165,'x')
  add('T12' if s>0 else 'T13',124*s,65,-165,'x')
  add('T04',175.5*s,65,-165,'x')
  add('T05',184*s,71,209,'x')
  add('T10',152.0*s,71,209,'x')
  for z in [-45,50,105]:
   add('T03',190*s,30,z,'x')
   add('T06',184*s,30,z,'x')
   add('T09',152.0*s,30,z,'x')
  add('S01',160*s,382,-36,'x')
  add('S02',186*s,382,-36,'x')
  for x in [160,186]:add('S03',x*s,382,0,'x')
  add('S04',178*s,382,0,'x')
  for key,x,y in [('B01',104,363),('B02',93.75,349.2),('B03',104,349.2),('B04',102,349.2),('B05',114,349.2),('B06',114,382),('B07',93.75,349.2)]:add(key,x*s,y,0,'x')
  add('S11',135.5*s,382,0,'x')
  add('S12',242*s,382,0,'x')
  add('S05',168*s,382,-75,'x')
  add('S06',168*s,382,0,'x')
  add('S07',165*s,382,-75,'x')
  add('S08',120.75*s,382,-75,'x')
  for y in [362,402]:
   for z in [-100,28]:
    add('S09',173*s,y,z,'x')
    add('F04',173*s,y,z,'x')
  add('S10',168*s,382,0,'x')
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
   hand('G06',y=q*9)
  hand('G05')
 add('E01',0,92.5,-19)
 add('E05',0,92.5,63.5)
 add('E02',-75,212,-10);add('E03',41,205,-31);add('E04',35,202,56);add('E06',35,227,56)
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
 add('H09',0,521.5,-178)
 add('H10',0,615.25,-72,'y')
 add('H11',0,633.25,0)
 add('H12',0,424,-151,'y')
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
 restored=export(out/'XL650-23.step',assembly,len(entries))
 assert abs(volume(assembly)-volume(restored))<.01
 data={k:{a:b for a,b in d.items() if a!='shape'} for k,d in catalog.items()}
 counts=Counter(e['id'] for e in entries)
 table(out/'BOM.csv','图号,部件,数量,类型,材料或接口,实体体积mm3',[[k,d['name'],counts[k],'自制候选' if d['make'] else '接口包络',d['material'],d['vol']] for k,d in catalog.items()])
 dump(out/'spec.json',dict(parts=data,instances=entries,pairs=len(entries)*(len(entries)-1)//2,checked=n,hits=hits,bounds=bounds(assembly)))
 dump(site/'assembly.json',dict(parts={k:{**d,**mesh(catalog[k]['shape'])}for k,d in data.items()},instances=entries,checked=n,hits=hits))
 print('VERIFIED',len(solids),len(catalog),flush=True)
if __name__=='__main__':
 build();output('--quick' not in sys.argv)

