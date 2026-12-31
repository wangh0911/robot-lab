"""Replay recorded duty profiles. Continue state across orders. No fake navigation successes."""
from balance import *
from itertools import groupby
def csvrows(k):
 with (out/(k+'.csv')).open(encoding='utf-8-sig')as f:return list(csv.reader(f))[1:]
def load(i):
 good={int(r[0]) for r in csvrows('run'+str(i))if r[-1].startswith('配送完成') and float(r[7])==0}
 return [list(rows)for n,rows in groupby(csvrows('telemetry'+str(i)),lambda r:int(r[1])) if n in good]
rules={int(r[3]):(float(r[9])-40)/26 for r in csvrows('thermal')if r[0]=='24'and r[1]=='40'and r[-1]=='2'}
def watts(r):
 dt,m,rad,arm,wrist,gap,hold,wait=map(float,r[2:10])
 # 9.8W logic + sensing + quiescent drivers, 2.4W fan. 12V gear motors and steering scrub.
 rolling=13.2512*9.81*.045*m/.42
 turn=rad*4.6
 on=min(dt,m/.05+rad/.3)
 move=rolling+turn+8.4*on
 joints=arm*.60+wrist*.31+gap*.55+hold*1.2
 return (12.2+(move+joints)/dt)/.91,12.2+.17*(move+joints)/dt
timeline=[['工况','秒','完成负荷段数','剩余百分比','母线V','电流A','热点C','功率W','本包用电Wh']]
stats=[['情景','容量Wh','环境C','内阻Ω','有效CFM','时长min','完整负荷段','电池组数','消耗Wh','最低V','热点C','结束条件']]
def run(name,work,cap=60,ambient=35,R=.115,flow=12,factor=1,replace=False):
 t=0;used=0;energy=0;temp=ambient;peak=temp;vmin=15;orders=0;packs=1;status=''
 while not status:
  seq=work[orders%len(work)]
  if replace and cap*.80-used<2.8:
   packs+=1;used=0
  for r in seq:
   dt=float(r[2]);power,heat=watts(r);power*=factor;heat*=factor
   voc=10.5+2.1*(1-used/cap)
   D=voc**2-4*R*power
   v=(voc+math.sqrt(max(0,D)))/2
   current=power/v
   vmin=min(vmin,v)
   if v<10.2:status='欠压停机';break
   temp+=(ambient+heat*rules[flow]-temp)*(1-math.exp(-dt/(rules[flow]*90)))
   peak=max(peak,temp)
   loss=voc*current*dt/3600;energy+=loss;used+=loss;t+=dt
   if temp>=78:status='过热停机'
   elif used>=.80*cap:status='达到20%储备'
   elif replace and t>=28800:status='8小时截止'
   if int(t/10)!=int((t-dt)/10)or status:timeline.append([name,round(t,2),orders,round(100*(1-used/cap),2),round(v,3),round(current,3),round(temp,2),round(power,2),round(used,3)])
   if status:break
  if not status:orders+=1
 stats.append([name,cap,ambient,R,flow,round(t/60,2),orders,packs,round(energy,3),round(vmin,3),round(peak,2),status])
 print(stats[-1])
mix=load(0)+load(1)+load(2)+load(3)
assert mix
run('混合配送',mix)
run('老化八成',mix,48,35,.18)
run('高温半堵',mix,60,40,.15,6,1.25)
run('高阻低电',mix,48,35,.32,9,1.2)
run('功耗加三成',mix,60,35,.115,12,1.3)
run('风扇失效无降额',mix,60,40,.115,0)
run('八小时换包',mix,replace=True)
save('energy.csv',stats);save('history.csv',timeline)
usage=[['组','单号','实跑仿真秒','累计秒','负载Wh','持物秒','行程m','绝对转角rad','主臂deg','腕mm','夹爪mm','结果']]
for i in range(4):
 meta={r[0]:r for r in csvrows('run'+str(i))}
 for n,rows in groupby(csvrows('telemetry'+str(i)),lambda r:r[1]):
  a=list(rows)
  if n not in meta:continue
  total=lambda j:round(sum(float(q[j])for q in a),4)
  assert abs(total(2)-float(meta[n][3]))<.01
  usage.append([i,n,total(2),a[-1][0],round(sum(watts(r)[0]*float(r[2])/3600 for r in a),4),*[total(j)for j in (8,3,4,5,6,7)],meta[n][-1]])
save('usage.csv',usage)
