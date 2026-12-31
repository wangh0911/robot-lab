"""Head clearance independent of yaw. Quasi-static mast/arm screen with an
overhang, liquidated equivalent static g-input, and assembly/thermal allowances.
No modal, excitation or fatigue credit. H10 equivalent 25 mm clear-section width.
"""
from balance import *
import numpy as np
from itertools import product
from math import sin,cos,sqrt,pi,radians,hypot
def run():
 doc=read('spec.json')
 parts=doc['parts']
 assert parts['H11']['size']==[54,34.8,46.29]
 assert parts['H05']['size']==[248,88,106]
 assert abs(doc['bounds'][4]-650)<1e-5
 values=list(csv.DictReader((out/'weights.csv').open(encoding='utf-8-sig')))
 top=next(v for v in values if v['实例']=='H10-1')
 radar=next(v for v in values if v['实例']=='H11-1')
 # Corner transform after pitch. Any yaw preserves both y and the horizontal radius.
 pose=[['俯仰deg','含窗最高点mm','名义净空mm','距后柱保守mm','控制外廓','最大转动半径mm']]
 allY=[]
 for tilt in np.linspace(-45,35,1601):
  a=radians(float(tilt));Y=[];R=[]
  for k,sx,sy,sz,cx,cy,cz in [('H05',124,44,53,0,535,0),('H06',115,38,2.5,0,535,55.5),('H07',9,19.5,1.5,51,536,59.5),('H08',7.5,7.5,6,0,535,64)]:
   for m,n in product([-1,1],repeat=2):
    y=sy*m+cy-535;z=sz*n+cz
    height=535+y*cos(a)-z*sin(a)
    Y.append((height,k));R.append(hypot(sx+cx,y*sin(a)+z*cos(a)))
  y,k=max(Y);dist=166-max(R)
  assert dist>0
  allY.append(612.7-y)
  if len(allY)%10==1:pose.append([round(tilt,2),round(y,5),round(612.7-y,5),round(dist,5),k,round(max(R),5)])
 save('head-sweep.csv',pose)
 # The camera boxes' conservative radial bound in the YZ plane also covers
 # non-sampled angles, including both directions even beyond allowed pitch.
 safeY=612.7-535-max(hypot(44,53),hypot(38,58),hypot(20.5,61),hypot(7.5,70))
 assert safeY<=min(allY)+1.e-7
 # Enclose sampling error by angular step/2 times largest radius (mm).
 gap=min(allY)-71*radians(.025)
 cases=[['型号','工况g','雷达预算g','托臂预算g','立柱等效模量MPa','托臂挠度mm','根座与立柱转角影响mm','装配热预算mm','抵扣后净空mm','顶板应力MPa','结论','跨梁扭转及弯曲mm','后柱支承弯曲mm','根端弯矩Nmm','两侧最小抗翘预紧N']]
 for name,gap0,ma,mt,lever in [('原头高对照',612.7-535-(52+53)/sqrt(2),.060,.082,122),('C版名义',gap,.047,float(top['kg']),173.5+float(top['Z_mm'])),('C版偏重',gap,.060,.082,124)]:
  for E,g in product([2800,3500,4500],[1,1.5,2,3,4]):
   old=name=='原头高对照'
   arm=178 if old else 173.5
   L=arm+39.5;P=ma*9.81*g;W=mt*9.81*g;M=P*arm+W*lever
   tip=(P*arm**2*(3*L-arm)+W*lever**2*(3*L-lever))/(6*69000*25*2.5**3/12)
   # A 140 mm slot with 9 mm radiused ends leaves two 8 by 15 mm ribs.
   Ipost=18*10**3/12 if old else 16*15**3/12
   angular=L*M*(183.7/(E*Ipost)+(27 if old else 38.5)/(E*20*10**3/12))
   # Bound twist using the minimum 12 x 9 mm section along the entire bridge.
   # Vertical reactions shared between two P13 posts at x = ±144. No shell credit.
   J=12*9**3*(1/3-.21*9/12*(1-(9/12)**4/12))
   I13=12*9**3/12
   Ipost13=(18**4-15.6**4)/12
   force=P+W+(.08+.025+.115)*9.81*g
   Mroot=M+force*38.5
   bridge=0 if old else (L*Mroot*144/(2*26000*J)+force*288**3/(48*69000*I13))
   cap=0 if old else L*Mroot*237/(2*69000*Ipost13)
   left=gap0-tip-angular-1.2-bridge-cap
   stress=6*M/(25*2.5**2)
   use=not old and E>=3500 and g<=3
   cases.append([name,g,round(ma*1000,4),round(mt*1000,4),E,*[round(z,6) for z in (tip,angular,1.2,left,stress)],'设计筛查内' if use and left>=1. else '可能接触'if left<=0 else'边界对照',*[round(z,6) for z in (bridge,cap,Mroot,Mroot/(2*12))]])
   if use:assert left>=1,(E,g,left)
 save('head-load.csv',cases)
 # Mount plate hole centres relative to the sensing axis, not the case centroid.
 dims=[['部位','局部基准','Xmm','Zmm','要求','复核']]
 for u,v in parts['H11']['bosses']:
  assert any(h[:2]==[u,v+72]for h in parts['H10']['holes'])
  dims.append(['H10','转轴投影',u,v,'M2底孔Ø1.6参照，配三耳通孔Ø2.50','供应商孔位及孔径均须实测配钻；不得照未知批次盲攻'])
 dims.extend([['H09','上端中心','±11',0,'盲孔Ø4.2深7.5','M3嵌件尺寸和拉拔待核'],['H09','下端中心','±11',0,'盲孔Ø4.2深7.5','与上端对称'],['H10','板中心','±11',-101.5,'Ø3.4通孔','上部螺钉头部留出走线'],['H12','板中心','±11',-22.5,'Ø3.4通孔','后缘余肉和根部刚度复测'],
 ['H12','板中心','±14','10、22','Ø3.6通孔','经 C04 至 H13，四点法向夹紧'],
 ['C04','板中心','±14','-141、-129','Ø3.6通孔','薄皮仅夹持，不能作为承载梁'],
 ['H13','梁中心','±14','±6','M3底孔Ø2.5','螺纹与端面接触复核'],
 ['C04','板中心','±144',-135,'Ø10工具孔','留螺钉头，端塞与顶盖分离'],
 ['H13','梁中心','±144',0,'Ø4.5通孔','对准P13内H14端塞'],
 ['H14','上端中心',0,0,'M4底孔Ø3.3深11','M4×16 预选，留底深和退刀空间'],
 ['P13 / H14','上端面，沿X',0,15,'同钻Ø3.4横孔','贯穿防拔，避开竖向盲孔'],
 ['H01 / C04','回转中心','±33','±33','同轴Ø3.6共4孔','经H01腹板、承压台和C04至铝横梁'],
 ['P04','回转中心','±33','±33','M3底孔Ø2.5','有效牙数、回转预紧与可拆装待核']])
 save('head-holes.csv',dims)
 ports=[['模块','依据','外廓含耳mm','重量g','资料波特率','供电','装机处置'],
 ['LD19','LASD p.6–7','54 × 46.29 × 34.80',47,230400,'5V档，按批次复核','8N1，按发货资料核插线、安装方向与控速'],
 ['STL-19P','STLD p.4–7','54 × 46.29 × 34.80','TBD',921600,'4.5～5.5V','V0.1 日志参数。第1脚TX、第2脚PWM、第3脚GND、第4脚5V，未用PWM须按厂商要求处理。先核实物版号和文档。']]
 save('head-ports.csv',ports)
 print('Head 1601 poses, lower gap',gap,'post',min(r[3]for r in pose[1:]),'selected after load',min(r[8]for r in cases[1:]if r[10]=='设计筛查内'))
if __name__=='__main__':run()
