"""Rebuild the human-readable index from the final v2 room traces."""
from pathlib import Path
import csv,json
root=Path(__file__).resolve().parents[2]/'docs/SIM32'
def number(value,k=1):
    return '' if value is None else round(k*value,3)
rows=[]
for path in sorted(root.glob('v2-*.json')):
    v=json.loads(path.read_text(encoding='utf8'))
    t,s,f=v['truth'],v['scale'],v['fit'] or {}
    rows.append([v['token'],'送达' if v['success'] else '拒绝',v['status'],t['w'],t['d'],t['h'],t['deg'],
        *[number(f.get(a)) for a in ('dx','dy','peak','angle','spread')],number(v['contact']),
        t['g'],number(s['estimate']),number(s['upper']),number(v.get('delta'),1000),
        '右' if v['arm'] else '左',len(v['poses']),v['tries'],v['calls'],int(v['finalFrame']),
        v['contacts'],number(v['error']),number(v['time']),path.name])
assert len(rows)==16
with (root/'全屋验证.csv').open('w',encoding='utf-8-sig',newline='') as fp:
    w=csv.writer(fp)
    w.writerow('工况,结果,终态,设定宽mm,设定深mm,设定高mm,设定偏转度,视觉宽mm,视觉深mm,视觉高mm,修正角度,三帧极差mm,触测mm,设定质量g,估重g,质量上界g,试抬mm,机械臂,候选数,夹取次数,模拟联网帧,下探复核,碰撞计数,落点误差mm,仿真秒,原始记录'.split(','))
    w.writerows(rows)
print('Indexed',len(rows),'traces')
