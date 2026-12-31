"""T7 backside sourcing + layout sensitivity. No DFM or process approval."""
from balance import out,save
from card import table,back6
from itertools import combinations
from math import radians,sin,cos,hypot
import json,re

codes=[
 ('0603CG332J500NT','C190576','3.3 nF','5%',211107),
 ('0603CG680G500NT','C302040','68 pF','2%',287861),
 ('0603CG102F500NT','C507408','1 nF','1%',521028),
 ('AM03CG150J500NT','C20617861','15 pF','5%',21992620)]
datasheet='https://www.fhcomp.com/en/product_info/?prod_code=0603CG680G500NT'
land='https://gitlab.com/kicad/libraries/kicad-footprints/-/raw/master/Capacitor_SMD.pretty/C_0603_1608Metric.kicad_mod'

def parts():
    master=table('stable/parts')
    current=[master[0]]+[['T7',*r[1:]]for r in master[1:9]]
    pos=table('triple/pads')[1:]
    assert len(pos)==36
    for i,(pn,id,value,tol,url) in enumerate(codes):
        label=('AB'[i//2]+' 路'+('反馈' if i%2 else '对地'))
        refs=' '.join(r[0] for r in pos[9*i:9*(i+1)])
        link=f'https://item.szlcsc.com/{url}.html'
        current.append(['T7',refs,9,'风华',pn,id,f'{value} · 0603 · C0G · 50 V · ±{tol}','06',
                        f'背面 {label}，三串并联，每串三只。核对分档、厚度、焊盘、寄生、料带数量和整批工艺。',
                        link,datasheet if i==1 else '','未核实','未下单'])
    assert sum(int(r[2])for r in current[1:])==46
    save('triple/parts.csv',current)
    save('triple/references.csv',[['来源','条件','链接'],
        ['KiCad C_0603_1608Metric','参考焊盘 0.90 × 0.95、间距 1.55、装配外框 2.96 × 1.46 mm，板背按 90° 方向',land],
        ['风华 0603CG680G500NT','本体 1.60 ± 0.10、宽 0.80 ± 0.10、厚 0.80 ± 0.10 mm。其他三种取同尺寸仅为假设',datasheet]])

# Rectangle-based projection. Rotation extrema on [0,6 deg] are monotone
# for 0.45 x 0.85 half dimensions. Opposing pick errors are independent.
def distance(x,y,X,Y,w,h):
    return hypot(max(0,abs(X-x)-w),max(0,abs(Y-y)-h))

def fit():
    doc=(out/'triple/T7/XR24.kicad_pcb').read_text('utf8')
    pos=table('triple/pads')[1:]
    smd=[(r[0],float(r[2]),float(r[3]))for r in pos]
    pth=json.loads((out/'power/board.json').read_text('utf8'))['pads']
    assert doc.count('(size 0.95 0.9)')==72 and doc.count('(layer "B.CrtYd")')==36
    pads=[(f'{r}.{i+1}',x,y+d)for r,x,y in smd for i,d in enumerate((-.775,.775))]
    # The rectangle around each rounded pad gives a conservative clearance.
    pad=min((distance(x,y,t['x'],t['y'],.475,.45)-t['dia']/2,r,t['ref'])
            for r,x,y in pads for t in pth)
    land_gap=min((distance(x,y,X,Y,.95,.9),a,b) for (a,x,y),(b,X,Y) in combinations(pads,2))
    courtyard=min((distance(x,y,X,Y,1.46,2.96),a,b) for (a,x,y),(b,X,Y) in combinations(smd,2))
    assert min(land_gap[0],pad[0])>.20 and courtyard[0]>.025
    save('triple/nominal.csv',[['投影检查','下界mm','位置一','位置二','模型'],
        *[[k,round(g[0],6),*g[1:],note]for k,g,note in [
        ('贴片焊盘之间',land_gap,'用矩形外包络保守近似圆角。未计焊料与阻焊偏位'),
        ('贴片与通孔',pad,'按通孔焊盘直径。忽略通孔引脚与锡尖'),
        ('装配外框之间',courtyard,'从 KiCad 参考外框求得，不能替代返修空间')]]])
    tests=[['中心偏差每轴mm','转角偏差°','本体最差宽mm','本体最差长mm','同面本体净空mm','到通孔焊盘mm','横向对中余量mm','判别']]
    for pick in (.025,.05,.10,.15,.20,.25,.35):
        for angle in (0,1,3,6):
            a=radians(angle)
            w=.45*cos(a)+.85*sin(a)
            h=.85*cos(a)+.45*sin(a)
            g=min(distance(x,y,X,Y,2*(w+pick),2*(h+pick))for (r,x,y),(k,X,Y)in combinations(smd,2))
            b=min(distance(x,y,t['x'],t['y'],w+pick,h+pick)-t['dia']/2 for r,x,y in smd for t in pth)
            # Displacement of the electrode centre line at the far end of the body.
            # This is not an actual solder fillet calculation.
            margin=.475-pick-.85*sin(a)
            flag='投影不满足' if min(g,b,margin)<=0 else '余量不足' if min(g,b,margin)<.2 else '投影范围内'
            tests.append([pick,angle,*[round(v,6)for v in(2*w,2*h,g,b,margin)],flag])
    save('triple/placement.csv',tests)
    print('T7 geometry:',pad,land_gap,courtyard,tests[11])
if __name__=='__main__':
    parts();fit();back6(True)
