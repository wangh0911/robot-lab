"""Onshore sources for the P3 trial. Offline replay is default. --live reads
a public display only. --record refreshes rows but never auto-updates costs.
No RFQ, sign-in, basket, contact, CAD upload or order."""
from brgate import read,write
from pathlib import Path
from decimal import Decimal as D
from html import unescape
from urllib.request import urlopen
from datetime import datetime,timezone,timedelta
import re,sys,csv
from brbuy import money
stock='https://www.caloc.cn/product/B01/01/002/SS6702-2RS.html'
shaft='https://www.hxrdj.com/news/qiyexinwen/702.html'
slides='https://www.csb-ep.cn/products/plastic-linear-bearings-323.html'
origin='https://www.origin-shanghai.com/cn/products4.php'
cnc='https://www.jlc-cnc.com/'
bench='https://lh-sensor.com/index/product/detail?id=50'
importcell='https://www.gz-sensor.com/Products/Show_6800.html'
pad='https://www.dfrobot.com.cn/goods-4015.html'
mot='https://www.xytmotors.com/zh_cn/bianmaqi/155.html'
def put(k,h,a):write('damper/tube-'+k,h,a)
def public():
    stamp=datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    with urlopen(stock,timeout=18)as stream:
        assert stream.geturl()==stock
        html=stream.read().decode('utf8')
    block=re.sub('<!--.*?-->','',html.split('id="c_table"')[1].split('</table>')[0],flags=re.S)
    rows=[]
    for line in re.findall(r'<tr[^>]*>(.*?)</tr>',block,re.S):
        cols=re.findall(r'<td[^>]*>(.*?)</td>',line,re.S)
        v=[' '.join(unescape(re.sub('<[^>]+>','',p.split('<br')[0])).split())for p in cols[:7]]
        if v[0]=='商品':
            assert v[3:7]==['发货仓','产地','库存','含税单价']
            continue
        item,brand,size,place,source,n,unit=v
        assert size=='15 X 21 X 4'and place
        price=D(unit)
        rows.append([stamp,item.removesuffix('轴承'),size,place,source or '未列',n,unit,2,money(price*2) if price>0 else '',
                    '可询单价'if price<=0 else'展示量不足'if int(n)<2 else '按耗参考',stock])
    return rows
def check(rows):
    chosen=[q for q in rows if q[1]=='GKRW SS6702-2RS'and q[4]=='CHINA']
    assert len(chosen)==1 and D(chosen[0][6])==D('7.50')and int(chosen[0][5])>=2
    assert all(q[8]=='' or D(q[8])==D(q[6])*2>0 for q in rows)
def sources():
    entries=[
      ('P01','LC1','OTLP6-500A',2,'进口品牌，上海入口','欧利晶上海','原厂目录','E3','限矩器与 TD62 共用一笔。49 mNm ±10% 仅起始，温漂、速度、间隙与批次均需复核。',origin,'https://www.origin-shanghai.com/cn/pdf/OTLP-ch.pdf#page=2'),
      ('P02','LC5','GKRW SS6702-2RS',2,'中国，平台标注','高可智选','含税标价','P31','15×21×4，另测双密封阻力、倾斜、径向游隙和实重。',stock,''),
      ('P03','LC5','SKF W 61702-2RS1',2,'进口品牌，批次未列','高可常州仓','待询价','替代 P31','展示价为零，不能按零元使用。重新复核密封、精度、授权和运费。',stock,''),
      ('P04','LJ1 LJ2 LC6 LC7','铜套 Ø7×2.8、轴承座和套管',1,'大陆定制','嘉立创 CNC','工艺入口','P32','四套铜衬套、两座、四根外段套管。E4 已含齿轮、原支架和改轴。压入后同轴镗孔待工艺评估。',cnc,''),
      ('P05','G06','304 管坯 Φ5×0.8',4,'国内商家，产地待批次','深圳华鑫瑞达','规格表','P33','总净长 742 mm。外径 4.997 至 5.000，壁厚至少 0.72，须取得分选和圆度数据。原管尺寸不保证成品。',shaft,''),
      ('P06','G03 G04 G07','通槽与盲孔加工',1,'大陆定制','嘉立创 CNC','工艺入口','P33','原 37 计入滑块和端板，另预留管材筛选、配磨和孔改造。孔距和端挡逐套记录。',cnc,''),
      ('P07','G03','CSB-LIN 导向摩擦参考',0,'国内品牌','浙江长盛','技术对照','非直装','制造方按 0.25 作示例。材料不保证 0.09，块料型号和对磨面未定。',slides,''),
      ('P08','W05','JGA12-N20-12300 210:1',2,'国内品牌','深圳新永泰','原厂目录','24','卷扬两只。另一对夹爪单独按 298 比 1，四只合计预留不变。',mot,''),
      ('P09','G10','JGA12-N20-12300 298:1',2,'国内品牌','深圳新永泰','原厂目录','24','按 12 V、83 rpm、0.45 W 折算能力。P3 软件设 60 rpm，轴长、扭矩单位、低压折减、座内联接和反馈待复核。',mot,''),
      ('P10','G02','Gravity SEN0616',4,'国内品牌','DFRobot 中国','商城标价','38','每片 32 元。四片 128 元从原反馈总预算中分摊。误差、剪切、迟滞、压盘和 X02 重量分配待测。',pad,''),
      ('P11','校准夹具','LH-S09A3 10 N',1,'国内品牌','上海力恒','原厂目录','外部选配','用于离机校准，非机载。2 mV/V，0.05%FS 为分项。夹具、仪表、溯源和报价另核。',bench,''),
      ('P12','校准备选','CDFT-10N-002-000',1,'进口品牌，广州入口','广州锐拓','经销线索','外部替代','旧目录列 10 N 档，核在产、代理和原厂交期。未列为拟装件。',importcell,'https://appmeas.co.uk/pdf/load-cells/CDFT.pdf#page=3')]
    put('supply','索引,部位,型号或规格,数量,来源,境内入口,依据,归口,复核重点,中国采购线索,资料',entries)
def calc():
    rows=read('BR/damper/budget')
    base={v[0]:v for v in rows}
    assert len(rows)==len(base)==61
    for k,desc,ids,link in [('24','新永泰 210:1 两只与 298:1 两只','P08 P09',mot),('E3','两组 TD62 与 OTLP6-500A 共用预留','A15 P01',origin),
         ('38','位置、夹力和止跌反馈含四片 SEN0616','P10 MAG MICRO VERIFY',pad)]:
        base[k][3]=desc;base[k][9]=ids;base[k][10]=link
    extra=[['P31','P3 增量','LC5','GKRW SS6702-2RS',2,15,15,15,'展示含税价','P02',stock],
           ['P32','P3 增量','LJ1 LJ2 LC6 LC7','支承座、铜套及外段套管增量',1,30,90,230,'工程预留','P04',cnc],
           ['P33','P3 增量','G03 G04 G06 G07','管料配磨、开槽及盲孔增量',1,18,64,188,'工程预留','P05 P06',shaft]]
    put('budget','编号,阶段,部位,内容,数量,低元,工作元,高元,依据,关联,入口',rows+extra)
    change=[sum(D(a[j])for a in extra)for j in (5,6,7)]
    a=[]
    for q in read('BR/damper/cost'):
        if q[0]=='替代试配按耗':continue
        x=[D(q[1+i])+change[i]for i in range(3)]
        a.append([q[0],*map(money,x),q[2],*map(money,change),money(x[2]-x[0]),'未计外部校准设备。限矩和阻尼两套须替换 E3 总额。'])
    assert sum(D(q[6])for q in rows+extra)==D(a[0][2])==D('8995.24')
    put('cost','P3 情景,低位,工作,高位,旧工作,增量低,增量中,增量高,高低估算跨度元,边界',a)
    print('P3',a[0][:4],a[3][:4],flush=True)
if __name__=='__main__':
    if '--live'in sys.argv or '--record'in sys.argv:
        rows=public()
        for v in rows:print(v[:9])
        check(rows)
        if '--record'in sys.argv:put('stock','中国日期,商品,尺寸,仓,页面产地,展示数,含税标价,用量,小计,状态,国内入口',rows)
        else:sys.exit(0)
    check(read('BR/damper/tube-stock'))
    sources();calc()
