"""Freeze only reproducible software inputs and review exports."""
from balance import *
from hashlib import sha256
def csvdata(key):
 with (out/(key+'.csv')).open(encoding='utf-8-sig')as f:return list(csv.reader(f))
mass=read('balance.json')['total']
d={'mass':mass}
for k in 'weights FE harness sweep runfinal0 runfinal2 run0 run2 runbaseline0 runbaseline2 exit-before track brake wrist flex fatigue wear maintenance'.split():d[k]=csvdata(k)
for k in ('pcb','power'):
 d[k]=read(k+'/board.json')
 d[k+'Check']=read(k+'/check.json')
 d[k+'Pins']=csvdata(k+'/verified')
 assert d[k+'Check']['pads']==len(d[k+'Pins'])-1
for k in ('loss','faults'):d[k]=csvdata('power/'+k)
assert len(d['sweep'])==123 and all(int(r[-1])==0 for r in d['sweep'][1:]) and len(csvdata('interference'))==1
assert all(float(r[6])>0 and not r[8] for r in d['harness'][1:])
assert mass[0]<12.5 and all(float(q[4])<1e-5 for q in d['FE'][1:])
a=[q for q in d['track'][1:] if q[0]=='D23'and q[3]=='0.88'and q[4] in ('25','30')]
assert len(a)==12 and all(q[5]=='通过' for q in a)
for x in ['runfinal0','runfinal2']:
 assert len(d[x])==9 and all(q[10].startswith('配送完成') and float(q[8])<=20 and not int(q[7]) and float(q[9])>0 for q in d[x][1:])
d['gate']=[['项目','冻结状态','证据或缺口','下一步'],
 ['视觉配送','软件通过','盒子往返与行人混合各 8 单','扩展斜摆、遮挡及反光样本'],
 ['越障','软件通过','25 / 30 mm 额定限矩 12 组','测斜入、打滑与张力衰减'],
 ['装配','软件通过','122 组姿态及 7 束固定线','补齐实物接头与最差公差'],
 ['主板与配电','软件通过','282 针原理图与板端一致','原生 ERC、DRC 及封装复核'],
 ['重量','待验证','物料预算余量仅 %.1f g'%((12.5-mass[0])*1000),'实称含电池和全部线材'],
 ['肩部防坠','待验证','全失助力时超过位移限值','独立机械止挡、制动器及轴端复核'],
 ['动态线束','待验证','15D 回环尚无扫掠证明','完成两端固定与扭绞试验'],
 ['功率保护','待验证','回灌与寄生过压风险','核对泄放、熔断曲线及急停联锁'],
 ['疲劳与磨损','待验证','腕导向等三处无维护磨损超限','样件循环与磨耗标定'],
 ['工艺与成本','待验证','齿形、线束、制动控制器未定价','重估质量、价格与续航']]
save('gate.csv',d['gate']);js('data',d)
def digest(p):return sha256(p.read_bytes()).hexdigest()
files=[root/'docs/SIM23冻结报告.md',root/'tools/kit23.py']
for folder in (out,site,root/'tools/sim23'):
 files.extend(p for p in folder.rglob('*') if p.is_file()and p.suffix!='.pyc'and p.name!='manifest.csv')
files.extend(root/'web'/k for k in 'lab23.html lab23.mjs profile23.mjs model23.mjs rig16.mjs delivery.mjs design15.mjs desk13.mjs desk14.mjs scene13.mjs profile18.mjs courier14.mjs'.split())
files.extend((root/'tests').glob('lab23*.mjs'))
save('manifest.csv',[['文件','字节','SHA256']]+[[p.relative_to(root).as_posix(),p.stat().st_size,digest(p)]for p in sorted(set(files))])
print('D23.1',len(files),'files')
