"""Voltage/headroom screen. Derived requirements, not motor acceptance data."""
from balance import *
from math import *
from itertools import product
def f(a):return round(a,6)
def calc():
 data=read('balance.json')
 mass=data['arm'][0];moving=data['wrist']
 n=[['减速比','工况','母线V','驱动及线损V','卷筒效率','目标rpm','推算可用rpm','推算力矩Nm','需求Nm','比值','筛查']]
 for ratio,speed0,rated in [(298,100,83),(210,142,117),(150,200,166)]:
  for volt,drop,eff in product((9.6,10.2,11.1,12,12.6),(.25,.6),(.55,.65,.7,.75)):
   # Scale the published rated point in BOTH axes downwards, no credit for overload.
   s=min(1,(volt-drop)/12)
   available=.45*30/(pi*rated)*s
   for label,req in [('卷扬150g',1.5*9.81*(moving+.15)*.004/(2*eff)),
                     ('卷扬盒90g',1.5*9.81*(moving+.09)*.004/(2*eff)),
                     ('丝杆双指5N',2*5*.002/(2*pi*.35*.8))]:
    state='转速不足' if rated*s<80 else '力矩不足'if available<req else '余量<10%' if available<req*1.1 or rated*s<88 else '条件满足'
    n.append([ratio,label,volt,drop,eff,80,f(rated*s),f(available),f(req),f(available/req),state])
 save('n20.csv',n)
 # 210:1 9.6 V is marginal or fails. At 10.2 V, 0.6 V wiring/driver drop, 65% drum efficiency:
 s=(10.2-.6)/12
 assert 117*s>88 and .45*30/(pi*117)*s>=1.1*1.5*9.81*(moving+.15)*.004/(2*.65)
 assert 83*(11.1-.25)/12 < 80
 lead=atan(1/18)
 R=12/7; K=(12-.35*R)/(122*pi/30)
 A=[['工况','母线V','角度deg','估算效率','预紧阻矩Nm','轴端需要Nm','转速rpm','估算相电流A','端电压V','压差余量V','筛查']]
 for vv in [9.6,10.2,11.1,12.6]:
  def run(name,theta,eff,drag,tq,rpm):
   I=.35+tq/(K*.627);u=K*rpm*pi/30+I*R; margin=vv-.6-u
   A.append([name,vv,theta,f(eff),drag,f(tq),f(rpm),f(I),f(u),f(margin),'需降额' if margin<=0 or I>1.95 else '模型内'])
  for speed in [.15,.25,.32,.42]:
   run('履带 %.2fm/s'%speed,'',.627,0,.88,speed/(.005*74)*60)
  for angle,mu,drag in product(range(66),(.045,.09,.14),(.118496,.185,.255)):
   a=radians(angle)
   moment=9.81*(mass*(data['arm'][3]*cos(a)+(382-data['arm'][2])*sin(a))*.001+.15*(.35*cos(a)+.135*sin(a)))
   eta=tan(lead)/tan(lead+atan(mu/cos(pi/9)))
   run('肩部 150g',angle,eta,drag,1.5*moment/(60*eta)+drag,.8*60/6)
 save('drive-margin.csv',A)
 E=[['母线V','线降V','升压效率','吸合只','保持只','输入W','支路A','输入余量V','3A支路','策略']]
 for bus,loss,eta,(p,h) in product((9.6,10.2,11.1,12.6),(.25,.6,1),(.8,.9),[(0,2),(1,0),(1,1),(2,0)]):
  v=bus-loss;w=(16.5*p+1.4*h+1.5)/eta;I=w/v
  flag='禁止重叠' if p>1 else '压差不足' if v<9.3 else '限用' if I>2.7 else '条件满足'
  E.append([bus,loss,eta,p,h,f(w),f(I),f(v-9),'不足' if I>3 else '名义内',flag])
 save('brake-supply.csv',E)
 # Geometric comparison only. A thicker actuator is not a drop-in replacement.
 facts=[['模块','来源索引','候选','预留mm','已知外形mm','结果','关键缺口'],
 ['E04','BUCK','DFR1015 双路','94×46×22','各27×20×高度待核','平面可排','5V工况双轴1.4A参照6V堵转值，总2.8A接近25℃的3A。必须限动与测温。'],
 ['E10','BOOST','金升阳40W前级','85×48×21','25.4×25.4×11.7','本体可排','电容、节能、双通道回读与去磁未封装。'],
 ['G02','FSR','柔性膜','60×28×3','57.5×22','投影可排','尾片、胶层、切槽及转接板另布，整体厚度仍须控制3mm。'],
 ['W35','LIFT','3V短时型','18×16×18','15.5×10.8×8','拒用','0.1～1N且0.2s通电，无法克服弹簧及陪同完整行程。'],
 ['W35','LIFT','12V短时型','18×16×18','20×16×13','拒用','0.5s通电，长边超界。'],
 ['W35','LIFT','5V保持型','18×16×18','15.5×22×19','拒用','外形超界且未给出行程力。'],
 ['W35','LIFT','W35-C 退爪器定制','18×16×18','18×16×18，锁舌前伸另计','未冻结','回位净力≥2.3N，实测触发≤10ms，1.1mm行程，单次至少保持14s，封装和温升均须实证。'],
 ['H11','LAS LASD STLD','SEN0547 套件','按三耳安装图','54×46.29×34.80','未冻结','清单出现STL-19P。必须按实际料号复核机械尺寸、接头与协议。'],
 ['H08','CAM DEPTH','单目与虚拟深度差异','单目','无逐像素深度','未冻结','禁止将仿真RGB-D准确率作为单目实物能力。需重做传感链或验证单目测量。']]
 save('interfaces.csv',facts)
 print('Motor checks',len(A)-1,len(n)-1,len(E)-1,'peak shoulder A',max(r[7]for r in A[1:]if '肩' in r[0]))
if __name__=='__main__':calc()
