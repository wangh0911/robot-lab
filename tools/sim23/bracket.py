"""Local brake branch screening. Not a tooth rating or a bearing life calculation."""
from balance import *
r=[['静矩倍率','小轴扭矩Nm','切向N','径向N','轴承合力N','轴悬臂mm','弯曲MPa','剪切MPa','轴等效MPa','齿根代理MPa','座板净弯曲MPa','两顶螺钉力偶单边N']]
for factor in [1,1.5,2]:
 for offset in [10,15]:
  torque=1.32*factor
  Ft=1000*torque/7.2;Fr=Ft*math.tan(math.radians(20));P=math.hypot(Ft,Fr)
  bend=32*P*offset/(math.pi*7.99**3);shear=16*torque*1000/(math.pi*7.99**3)
  # Simplified involute tooth factor 0.30, effective face width 8.
  tooth=Ft/(8*.8*.30)
  # Conservative 15 mm strip at the plate neck, weak-axis bending.
  bracket=P*offset*6/(15*6**2)
  couple=(Ft*(409-349.2)+torque*1000)/52
  r.append([factor,torque,*[round(v,3)for v in (Ft,Fr,P,offset,bend,shear,math.sqrt(bend*bend+3*shear*shear),tooth,bracket,couple)]])
save('bracket.csv',r)
# Nominal versus plausible missing mass and component allocation.
a=read('balance.json');m=a['total'][0];unverified=m-a['made']
w=[['预算情形','外购与预留倍率','净材倍率','载荷g','kg','余量g']]
for name,x,y,g in [('空载',1,1,0),('单件',1,1,150),('双件',1,1,300),('外购偏重',1.05,1,0),('加工偏差',1,1.01,0),('叠加',1.05,1.01,0)]:
 total=unverified*x+a['made']*y+g/1000
 w.append([name,x,y,g,round(total,5),round(12500-total*1000,1)])
save('sensitivity.csv',w)
