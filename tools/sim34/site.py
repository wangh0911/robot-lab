"""Produce spreadsheet-friendly summaries from the recorded 5 ms simulations."""
import csv,json
from pathlib import Path
root=Path(__file__).resolve().parents[2]/'docs/SIM34'
summary=[]
deliveries=[]
scenarios='chain block drop transit tea low stack patrol soak retry wrong blind full route again black'.split()
for key in scenarios:
    r=json.loads((root/(key+'.json')).read_text('utf8'))
    s=r['stats']
    assert r['identity'] and not r['bumps'] and r['ok']==(key not in ['wrong','blind','full','route','again','black']),key
    assert not r['ok'] or r['jobs']==r['steps']
    assert key not in ('patrol','soak') or r['jobs']==80
    summary.append([key,r['name'],r['status'],r['jobs'],r['moved'],r['drops'],r['recovered'],s['tries'],s['verify'],s['aux'],
        round(s['seconds'],3),round(s['distance'],3),s['physicalSteps'],round(s['maxMask']*100,2),r['bumps'],key+'.json'])
    for i,row in enumerate(r['ledger'],1):
        assert row['actual']==row['observed']==row['color']
        deliveries.append([key,i,row['reason'],row['uid'],row['color'],row['from'],row['to']]+
           [round(row[k],4) for k in ['at','height','grams','trial','error','visual']])
def write(name,header,rows):
    with (root/name).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(header.split(','));w.writerows(rows)
write('全屋连续验证.csv','编号,工况,终态,交付件数,临时安放,掉落,拾回,相机重试,夹后复核通过,辅助视角通过,仿真秒,路程m,物理步数,最大自遮挡百分比,碰撞计数,记录',summary)
write('逐件交付.csv','编号,序号,类型,物体编号,颜色,取物点,放置点,累计秒,支承面mm,估重g,试抬mm,物理落点偏差mm,视觉落点偏差mm',deliveries)
print('Verified',len(summary),'scenarios and',len(deliveries),'placement events')
