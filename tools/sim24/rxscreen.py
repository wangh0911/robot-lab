"""NOT a live meter. Challenge an OFFLINE four-terminal resistance screen.
The comparison uses static unpowered trial data, with no connection to real hardware.
"""
from balance import save,out
from itertools import product
from lineparts import data,put,f
def build():
 p={(r[1],r[2]):r[4]for r in data('kicad-netlist') if r[0]=='XR24'}
 j=[]
 for ref,power,load,control,tag in [('A',1,2,3,'J08 J09 J19'),('B',4,5,6,'J18 J10 J20')]:
  pins=[[power,['K1','G']],[load,['FUSED','DRAIN']],[control,['AUX','G','PG_RAW','ACT']]]
  for k,line,(n,nets) in zip(range(3),tag.split(),pins):
   for num,node in enumerate(nets,1):
    code='J'+str(n);pin=str(num);net=node+'_'+ref
    assert p[code,pin]==net
    j.append([ref,line,code,pin,net,{'K1':'本路主正','G':'本路主负到星点'if k==0 else '仅本侧接收前端参考，不能借控制器地回流',
       'FUSED':'本路电阻端一','DRAIN':'本路电阻端二','AUX':'独立保护供电待核','PG_RAW':'本侧高阻接收，禁止直送主控','ACT':'本侧高阻接收，须另测实际电流'}[node]])
 put('return/pins','侧,线束,XR位号,针,基线网名,候选边界',j)
 # Rtop:Rbottom=16.2k:10.0k; 3.3 V ±3%. 1% combined ratio element error. Extra margin includes hysteresis.
 limits=[]
 for v,a,b,dv in product((.97,1.03),(.99,1.01),(.99,1.01),(-.02,.02)):
  t=3.3*v*b*10/(a*16.2+b*10)+dv
  limits.append([f(3.3*v),f(16.2*a),f(10*b),dv,f(t)])
 put('return/threshold','本地电源V,上kΩ,下kΩ,额外V,输入门槛V',limits)
 low,high=min(r[-1]for r in limits),max(r[-1]for r in limits)
 wire={r[0]:r for r in data('loom/L20-cut')}
 windows=[]
 for key in ['J08','J18']:
  a,b=(float(wire[key][n])/2 for n in (13,14))
  for u in [.5,1.,2.]:
   for extra in [0.,4.,8.]:
    # R ceiling uses high corner plus wire and is checked per pole; reserve temperature delta only for the wire.
    ceiling=b+16;cutoff=ceiling-(b-a)-extra-u
    windows.append([key,u,extra,f(a),f(b),f(ceiling),f(cutoff)])
 put('return/window','线,测量误差mΩ,端接变化mΩ,单芯20℃mΩ,单芯85℃mΩ,热态限值mΩ,20℃读数上限mΩ',windows)
 S=data('loom/return/test')
 fields=[];results=[]
 for row in S:
  key,mode,fail,idx,amp,dt=row[:6]
  ob=[];checks=[];ng=[];pg=[]
  for i,code in enumerate(('J08','J18')):
   _,u,r,cold,hot,ceil,limit=next(v for v in windows if v[0]==code and v[1:3]==[1.,4.])
   d=fail.startswith('AB'[i]) or fail=='双负线断'
   pgmin,vmin=map(float,row[13+8*i:15+8*i])
   # Use bounds on the diagnostic PG signal AND the receiver supply. Not proof of actual propagation or input protection.
   healthy=pgmin>=high and vmin>=5
   alert=pgmin<low or vmin<5
   pg.append(1 if healthy else 0 if alert else -1)
   for pol in '+-':
    disconnected=d and pol=='-' and fail.endswith('断')
    added=100 if d and pol=='-' and fail.endswith('增阻')else 0
    true=cold+(4,15,32)[int(idx)]/2+added
    small=(true-u)<=limit
    large=(true+u)<=limit
    if disconnected:small=large=False
    # Challenge both error signs. Missing or open readings are rejected.
    ob.append(large);checks.append(small)
    fields.append([key,code,pol,'断线'if disconnected else f(true),''if disconnected else f(true-u),''if disconnected else f(true+u),limit,int(small),int(large)])
  why=[]
  if not all(x==1 for x in pg):why.append('供电或门槛')
  if not all(checks):why.append('分极电阻')
  if mode!='分侧隔离':why.append('跨地')
  if float(row[6])>=14.8:why.append('母线')
  if fail!='完整':assert not all(checks) and why
  results.append([key,mode,fail,idx,amp,dt,*pg,int(all(checks)),int(all(ob)),row[6],'、'.join(why)or'仅静态条件内','无'])
 put('return/probes','工况,线,极,假定真值mΩ,读小mΩ,读大mΩ,读数上限mΩ,读小可入窗,读大可入窗',fields)
 put('return/screen','工况,连接方式,主负回路,线参组,脉冲A,步长us,A供电,B供电,读小四极入窗,读大四极入窗,母线最高V,拒绝或限制,执行许可',results)
 print('threshold',low,high,'limits',[r[-1]for r in windows if r[1:3]==[1.,4.]])
 print('screen',len(results),sum(not r[8] for r in results if r[2]!='完整'),sum(not r[8]for r in results if r[2]=='完整'))
if __name__=='__main__':build()
