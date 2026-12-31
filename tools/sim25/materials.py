"""Trace specific P4 polymer parts to the actual model mass tables. No budget credit."""
from pathlib import Path
import csv
from math import isclose
root=Path(__file__).resolve().parents[2]
folder=root/'docs/SIM25'
def read(path):
 with path.open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
inventory=read(root/'docs/SIM24/BR/damper/tube-inventory.csv')
head=next(x for x in read(folder/'head.csv') if float(x[0])==.65)
density={'ABS':1.05,'PC':1.20,'POM':1.42,'PA-CF':1.23}
parts=[
 ('H05','双孔头壳','ABS',1,'薄壳打样，保留轴套与加强边','检查开孔变形、跌落与镜头漂移'),
 ('H06','前面窗','PC',1,'透明板按图切削，镜头分孔','检查遮挡、眩光与装配间隙'),
 ('C01','前检修盖','ABS',1,'按原外形和装配孔试制','检查边缘翘曲和拆装寿命'),
 ('C02','后排风盖','ABS',1,'保留排风孔与风扇安装位','复核温升、风量与防护'),
 ('C03 C08','侧检修盖','ABS',2,'左右盖板分开制作','检查扣件、振动和线束间隙'),
 ('C04','顶部盖板','ABS',1,'保留加强结构和转台净空','复核变形，禁作提手'),
 ('H01','回转轴盘','PA-CF',1,'沿用原设计，单独评估工艺','复核刚度、吸湿尺寸和长期变形'),
 ('H02','云台底座','PA-CF',1,'沿用原设计，单独评估工艺','复核紧固和负载下的变形'),
 ('H03','俯仰支架','PA-CF',2,'保留钢制俯仰销','复核孔磨损、疲劳和成型方向'),
 ('T01','履带主动轮','POM',2,'按原设计车削轮坯和齿形','复核轮毂、齿形、冲击与打滑'),
 ('T02','前导向轮','POM',2,'按原设计加工','复核轴承配合和径向跳动'),
 ('T03','支重轮','POM',6,'按原设计加工','复核接触压力、磨损和长期变形')]
with (folder/'materials.csv').open('w',encoding='utf-8-sig',newline='')as f:
 w=csv.writer(f);w.writerow(['图号','部位','材料','件数','密度假设g/cm³','合计g','工艺建议','验证条件'])
 for ids,name,poly,count,method,validation in parts:
  r=[x for x in inventory if x[1] in ids.split()]
  assert len(r)==count
  if ids in ('H05','H06'):
   mass=float(head[1 if ids=='H05' else 2])
  else:
   mass=sum(float(x[2])for x in r)
   assert isclose(mass,sum(float(x[9])*density[poly]/1000 for x in r),abs_tol=1.e-4),ids
  w.writerow([ids,name,poly,count,density[poly],round(mass,6),method,validation])
