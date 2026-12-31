from weight import *
from collections import Counter
from statistics import mean
# Separate load-path screens from the rigid-body progress criterion.
def shaft(force,od=7,bore=4,lever=28):
 return force*lever*od/2/(math.pi*(od**4-bore**4)/64)
def structure():
 out=[]
 for rev,L in [('P7',53),('P8',28)]:
  for force in (30,60,90,120,150,180,200,240,320,400):
   s=shaft(force,lever=L)
   I=math.pi*(7**4-4**4)/64
   # Bearing lands at 140.5 and 162.5. Centred wheel load at 190. 
   span=22
   root=force*53
   outer=force*(1+L/span) if rev=='P8'else 0
   flex=force*L*L*(L+(span if rev=='P8'else 0))/(3*205000*I)
   out.append([rev,force,L,round(s,2),round(flex,4),round(outer,1),round(root/1000,3),'复核'if s>180 or flex>.35 else '筛选内'])
 save('shaft','版本,轮载N,悬伸mm,名义应力MPa,挠度mm,外支承反力N,原侧板参考力矩Nm,判断',out)
 # 52% nominal land ratio; uniform wear on both tracks. Profile changes only the wear coefficient.
 hist=[];wear=[];route=[]
 for rev,w,h,M in [('P7',36,3.1,old['mass']),('P8',46,2.5,mass)]:
  for level,k in [('轻磨',.0007),('中磨',.006),('重磨',.025)]:
   vol=scrub=distance=turns=0;first=None
   for km in range(1,101):
    # One km duty. Turning is an additional contact scrub, not additional odometer distance.
    for floor,m,slip,factor in [('硬地',550,.018,1),('地毯',300,.054,1.25),('粗糙面',120,.085,1.7),('门槛区',30,.115,2),('原地转向',40,.17,1.4)]:
     N=(M+.15)*9.81/2
     ds=m*slip
     scrub+=ds
     vol+=k*factor*N*ds
     if floor=='原地转向':turns+=m
     else:distance+=m
     if km==1 and rev=='P8'and level=='中磨':route.append([floor,m,slip,factor,round(ds,2)])
    depth=vol/(1050*.52*w)
    if depth>=h-1 and first is None:first=km
    hist.append([rev,level,km,round(depth,5),round(max(0,h-depth),5),round(scrub,2),turns,'换件' if first else '跟踪'])
   assert distance==100000
   wear.append([rev,level,k,round(N/(w*190*.52)*1000,3),round(depth,4),round(max(0,h-depth),4),first or '未达',round(distance/1.05)])
 save('wear','版本,情景,比磨损率mm3每Nm,名义压强kPa,外推磨损mm,剩余沟深mm,首达换件线km,整带回转数',wear)
 save('history','版本,情景,里程km,磨损mm,余深mm,滑动m,转向次数,判断',hist)
 save('route','任务分段,每km米或次数,滑移比例或每次擦滑米,载荷系数,滑动米',route)
def publish():
 structure()
 report=[]
 for k in ('road','single','special','grip','tuning','crawl'):
  for i,r in enumerate(rows(k)):
   s=shaft(float(r[17]))
   report.append([k,i+1,r[0],r[1],r[2],r[8],r[17],round(s,2),r[18],int(float(r[18])>.62),'复核' if s>180 else '筛选内'])
 save('impact','来源,数据行,场景,地面,高度mm,到达,瞬时载荷N,轴应力MPa,衬圈行程mm,进入硬化段,应力判断',report)
 drows=[]
 for key,n in [('normal',8),('stress',4),('blind',2)]:
  tests=json.loads((d/(key+'.json')).read_text('utf8'))
  assert len(tests)==n and all(abs(t['mass']-mass)<1e-8 for t in tests)
  for t in tests:drows.append([key,t['i']+25,t['order'],int(t['success']),t['contacts'],round(t['error'],3)if t['error']is not None else '',t['t'],round(t['dist'],2),t['state']])
 save('delivery','场景,种子,授权指令,完成,接触,偏差mm,时长s,行程m,结果',drows)
 tables={p.stem:list(csv.reader(open(p,encoding='utf-8-sig')))for p in sorted(d.glob('*.csv'))}
 (root/'web/table29.mjs').write_text('export default '+json.dumps(tables,ensure_ascii=False,separators=(',',':')),'utf8')
if __name__=='__main__':publish()
