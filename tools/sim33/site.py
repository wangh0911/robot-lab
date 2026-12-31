"""Summarize the saved near-field trials without rerunning or altering them."""
import json,csv
from pathlib import Path
base=Path(__file__).resolve().parents[2]/'docs/SIM33'
labels=dict(basic='多件混放',blue='改取蓝盒',green='改取绿罐',red='绕行取红盒',left='左侧同色盒',right='右侧同色盒',
 hide='遮挡换视角',stack='堆叠上层',under='下层被压',low='低层平台',tea='茶几',high='超高支承面',same='同色歧义',
 move='移动后静止',drift='持续位移',late='下探中移动',soft='软包装',fragile='易碎圆罐',slick='光滑重物',oil='试抬后打滑',
 clear='弱深度',missing='找不到物品',stale='等待回包时移位',remote='模型三次复核',wrong='错选目标',two='模型多匹配',weak='低置信',offline='联网失败',estop='联网中急停')
def fmt(v,m=1):
    return '' if v is None else round(v*m,3)
rows=[]
for id,label in labels.items():
    r=json.loads((base/(id+'.json')).read_text('utf8'))
    assert r['expected']==(r['result']=='ok') and not r['bumps'],id
    m=r.get('material',{})
    rows.append([label,r['query'],'本地' if r['mode']=='local' else '模拟回包','取出' if r['expected'] else '停止',r['status'],
        r['views'],r['replans'],r['calls'],r['bumps'],r.get('grasped',''),fmt(r.get('path',{}).get('angle')),
        m.get('label',''),fmt(m.get('mu')),fmt(r.get('mass')),fmt(r.get('force')),fmt(r.get('trial'),1000),fmt(r.get('rise'),1000),
        r['saturated'],r['time'],id+'.json'])
assert len(rows)==29
with (base/'取物验证.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow('工况,目标,识别方式,预期,实际终态,观察位,重定位次数,模型调用,碰撞计数,接触物颜色,肩角度,材质策略,估计摩擦系数,估重g,每指峰值N,试抬mm,净提升mm,摩擦饱和步数,仿真秒,原始记录'.split(','))
    w.writerows(rows)
print('Verified',len(rows),'traces')
