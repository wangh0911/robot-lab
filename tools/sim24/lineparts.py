"""Purchase screens: no live stock, no offers, no supplier contact. Standard Python only."""
from balance import save,out
import math,csv
from itertools import product
from collections import defaultdict
def data(n):
 with (out/(n+'.csv')).open(encoding='utf-8-sig') as h:return list(csv.reader(h))[1:]
def put(n,header,r):save('loom/'+n+'.csv',[header.split(','),*r])
def f(x):return round(x,7)
def sources():
 rows=[]
 def add(k,item,site,source,model,status,gate,url):
  rows.append([k,item,site,source,model,status,gate,url])
 local={r[0]:r[-1]for r in data('domestic')}
 add('TX','48','国产','嘉兴天信','FLRY-B 薄壁单线','系列询样','0.35 / 0.50 / 1.00 / 1.50 / 2.50 mm²。外径上限 1.4 / 1.6 / 2.1 / 2.4 / 3.0 mm。分色、最小弯径、载流和起订另核。','https://www.tition.com/products_75/676.html')
 add('TXREF','48','资料','Caledonian 目录','FLRY-B 质量对照','同规格参考','每米约 5 / 7 / 11 / 16 / 26 g。仅用于估重敏感性，不能作为天信出厂数据。','https://www.caledoniancable.cn/products/Automotive_cable/FLRY-B.htm')
 add('RK22','48','国产','广东仁康','FHLRY-A 0.22 mm²','系列询样','7/0.20，最大外径 1.2 mm。固定低流配束候选，复核线芯、端子、抗干扰、拆零及弯曲半径。','https://www.gdrk.net/product/17.html')
 add('JH28','48','国产','浙江佳慧','UL1061 28 AWG','系列询样','7/0.127，外径 0.90 mm，20℃最大 239 Ω/km，额定 80℃。雷达及编码器固定信号段。','https://www.zjjhcable.com/product/ul-cable/ul-electronic-wire/ul1061-ul-electronic-wire.html')
 add('ZL53','48','国产','兆龙互连电商','SENSOR 309 / ZL5309005','在华型号页','4×0.25 mm²，3.8 mm，25.38 g/m，固定 5D。短料另收 99 元/件，裸线不可直接压到下列 ZH 端子。','https://www.zlstore.com/goods/2564')
 add('ZL54','48','国产','兆龙互连电商','MC 416 CY / ZL5416031','在华型号页','2×0.50 mm²，5.9 mm，46.54 g/m，固定 6D。短料另收 99 元/件，须复核屏蔽端接。','https://www.zlstore.com/goods/1392')
 add('LP26','48','进口可选','缆普中国','ÖLFLEX CLASSIC FD 810 / 0026100','在华型号页','2×0.50 mm²，非屏蔽式。仅固定段换型参考。询裁切长度、税费与发货地。','https://www.lapponline.cn/zh/cn/oelflex-classic-fd-810/p/0026100')
 add('LP26D','48','资料','LAPP 物性表','0026100 固定与运动弯径','技术资料','外径 5.3 mm，固定 21.2 mm，持续运动 39.8 mm。运动段还需核具体弯折次数与扭转。','https://lapp.co.th/collections/cable-chain-cable/products/0026100')
 add('LP26W','48','资料','LAPP 选型表','FD 810 / 0026100 重量','技术资料','40 g/m。不可与 0026200 或其他带屏蔽型号混用。','https://products.lappgroup.com/online-catalogue/power-and-control-cables/power-chain-applications/various-applications/oelflex-classic-fd-810.html?type=1664268841#page=3')
 add('CF98','48','进口可选','易格斯中国','CF98.PLUS.01.02','排除用于制动','2×0.14 mm²，低于 P7 每芯 0.50 mm² 的假设。弯径合适也不能代用。','https://www.igus.cn/zh-CN/product/CF98_PLUS')
 add('H16','48','国产','京东规格线索','千柏顺孔 16 / 内径 12','尺寸线索','100 件装线索。须复核 1 mm 薄壁、槽宽、卡紧、去毛刺及防磨。G1 为候选尺寸，不是确认配套件。','https://www.jd.com/xinghao/140657a60a16993eee747.html?electedExtAttrSet=&extAttrValue=expand_name%2C&sort_type=sort_commentcount_desc')
 add('ZH','39/48','进口可选','立创商城','JST ZHR-4','在华型号页','1.5 mm 4P。先看发货雷达与插座方向，套件带线时优先原线，勿重复计费。',local['ZH'])
 add('SZH','39/48','进口可选','立创商城','JST SZH-002T-P0.5','在华型号页','适用 28～26 AWG，绝缘外径 0.8～1.1 mm。仅 28 AWG 固定线纳入计算，需匹配压接工具。','https://item.szlcsc.com/243971.html')
 add('SZHD','39/48','资料','JST 原厂','ZH 接触件适用范围','技术资料','适用 0.08～0.13 mm²。0.25 mm² 四芯线不符合。','https://www.jst-mfg.com/product/pdf/jpn/ZH.pdf')
 add('FIT','17/23','国产','DFRobot 中国','FIT0403 / GB37Y3530-12V-90EN','在华型号页','每台 2 线电机、4 线编码器。堵转 7 A 仅作异常对照。编码器 5 V 需核输出和 MCU 电平。',local['FIT'])
 add('LASD','39','资料','DFRobot 中国','LD19 v2.5','技术资料','第 3～5 页。4.5～5.5 V，启动典型 300 mA，运行典型 180 mA。',local['LASD'])
 add('STLD','39','资料','DFRobot 中国','STL-19P v0.1','技术资料','第 4、6 页。启动典型 540 mA，运行典型 290 mA，TBD。两者上限均需测。',local['STLD'])
 add('CUCN','36','国产','铜陵精达','QZY-*/180','系列询样','公示范围含 0.20 mm，须另询一级漆膜、铜阻、线轴长度与分装。',local['CUCN'])
 add('CUYS','36','国产','上海裕生','180 级聚酯亚胺漆包铜圆线','系列询样','公示生产范围 0.045～6 mm，仅为工艺范围。需逐批复核膜厚、直径和电阻。','https://www.yusheng.net.cn/product-details/6.html')
 add('CUMT','36','国产','浙江美田','QZY-1/180','排除本规格','本系列公开起径 0.21 mm，不作为 0.20 mm 备件。',local['CUMT'])
 add('E180','36','进口可选','益利素勒杭州/惠州','Estersol 180 Grade 1','系列询样','有境内联络点，核 0.200 mm 分装、批号及材料证明。品牌不表示具体批次产地。',local['E180'])
 add('E180D','36','资料','益利素勒原厂','漆包线尺寸与铜阻表','技术资料','裸铜 0.200±0.003 mm，漆后 0.214～0.226 mm，20℃上界 0.5657 Ω/m。',local['E180D'])
 add('COILSPR','36','国产','上海广磊','C12 压簧按图','定制询样','有效 17 圈，总 19 圈。需材料、端圈、热处理和疲劳数据。',local['COILSPR'])
 add('GYSPR','36','国产','东莞冠元','C12 微型压簧按图','定制询样','厂家有微型簧能力。0.4 mm 丝、2.4 mm 中径、选力与寿命都未承诺。','https://www.guanyuandg.com.cn/')
 add('LEESPR','36','进口可选','力司百灵中国','微型压簧定制','定制询样','定制入口，材料和交付地待确认。没有直接匹配 C12 的标准订货号。','https://www.leespring.cn/zh-hans/micro-springs')
 add('B69','25','国产','江苏厂商目录','6900-2RS','系列询样','10×22×6 mm，4 只。核径向游隙、润滑、S2 实测分组和承载，2RZ 与 ZZ 暂不接受。',local['B69'])
 add('B69I','25','进口可选','欧时中国','RS PRO 234-6979','在华型号页','6900-2RS。1～4 只档含税参考 65.77 元/只，未核运费、库存和批次。',local['B69I'])
 add('B69S','25','国产线索','常州高可智选','GKRW SS6900-2RS','异材待复核','10×22×6 mm，含税展示 7.92 元/只。不锈钢，需重核承载、硬度、游隙和轴向限位。','https://www.caloc.cn/product/B01/03/004/SS6900-2RS.html')
 add('RXISO','14','国产','立创商城','纳芯微 NSI8220N0-DSPR','在华型号页','每侧一片，双通道同向，默认低。两侧输出进入独立锁存试验。未描绘 PCB 与实际隔离边界。','https://item.szlcsc.com/3563496.html')
 add('RXISOD','14','资料','纳芯微原厂','NSI822x 订货表','技术资料','NSI8220N0-DSPR 为 2 入 0 返，默认低。N1 默认高，不能直接替代。','https://www.novosns.com/datasheet/NSI8221W0-DSWVR/NSI822x.pdf')
 add('RXCP','14','进口可选','立创商城','TI TLV7022DDFR','在华型号页','每侧双比较器，开漏输出，须在本侧上拉。仅作分侧隔离前端候选，需复核断电输入钳位和相位。','https://item.szlcsc.com/3067265.html')
 add('RXCPD','14','资料','TI 中国','TLV7022 产品页','技术资料','1.6～6.5 V 供电，开漏输出。行为模型的阻容和门槛不能视为该器件的实测参数。','https://www.ti.com.cn/product/cn/TLV7022')
 add('RX33','14','境内渠道','立创商城','合泰 HT7333-1','在华型号页','每侧独立本地 3.3 V 候选，输入上限 30 V。稳压器不提供隔离，复核振荡、浪涌、反灌和热降额。','https://item.szlcsc.com/83375.html')
 add('RX33D','14','资料','合泰选型手册','HT73xx-1 系列','技术资料','±3% 用于本轮分压端点假设。必须再核具体封装、温度和压降。','https://www.holtek.com/webapi/148997/guide.pdf')
 add('SPRREF','36','资料','米思米技术资料','压簧设计关系','技术资料','刚度和应力按一维压簧关系初筛，另核弹簧材料和有效圈数。','https://techinfo.misumi.com.cn/exportarticle/article/16/')
 put('market','键,预算行,路线,国内渠道或资料,货号或规格,证据,采购条件与限制,链接',rows)
def budgets():
 ref={x[0]:x for x in data('budget')};mid=sum(float(x[8])for x in ref.values())
 cut=data('loom/L20-cut')
 # Diameters are maximum bundle requirements. Reuse the swept envelopes, never change the nominal budget mass.
 comp=[];order=[];details=[]
 for variant,brake,signal in [('两种成缆','ZL54','ZL53'),('进口制动线','LP26','ZL53'),('制动散线','TX50','ZL53'),('五路散线','TX50','RK22')]:
  by=defaultdict(list);grams=0;refmass=0
  for r in cut:
   k=r[0];code=r[2] if r[2] not in ('ZL53','ZL54')else signal if r[2]=='ZL53'else brake
   name=r[3];n=int(r[4]);d=float(r[6]);length=int(r[9]);weight=float(r[11]);comparison=weight
   if code in ('RK22','TX50'):
    area,od,name=(.22,1.2,'广东仁康 FHLRY-A 0.22')if code=='RK22'else(.5,1.6,'天信 FLRY-B 0.50')
    d=od*(2 if n==2 else 1+math.sqrt(2))+.4
    weight=n*length/1000*(area*8.96+(math.pi*(od/2)**2-area)*1.40)
   if code=='LP26':name='LAPP 0026100';d=5.3;weight=length*.04
   if code.startswith('TX'):
    comparison=n*length/1000*dict(TX35=5,TX50=7,TX10=11,TX15=16,TX25=26)[code]
   elif code in ('RK22','LP26'):comparison=weight
   assert d<=float(r[6])+1.e-6
   grams+=weight;refmass+=comparison
   spools=1 if code in ('ZL53','ZL54','LP26')else n
   by[code,name,spools].append((k,length))
   details.append([variant,k,name,f(d),r[6],f(weight),r[9],spools,'随套件核线'if k=='J13'else '复核端接和抗干扰'])
  fee=0;meters=0
  for (code,name,n),rr in by.items():
   mm=sum(v for _,v in rr);charge=99 if code in ('ZL53','ZL54') else 0
   fee+=charge;meters+=mm*n
   order.append([variant,code,name,' '.join(k for k,v in rr),n,mm,f(n*mm/1000),n*math.ceil(mm/1000),charge if charge else '', '裁剪费按该型号总计一件' if charge else '未见小单价，费用未知'])
  comp.append([variant,len(by),f(meters/1000),f(grams),f(refmass),f(135-grams),f(grams*1.10),fee if fee else '',round(float(ref['48'][8])-fee,2) if fee else '待询','仅裁剪已超预算' if fee>=float(ref['48'][8])else '仍需询价'])
 put('baskets','方案,线型数,裸线或成缆合计m,备料估重g,换同规参考g,135g余量g,加10%后g,已知裁剪费元,167元扣已知费后,价格结论',comp)
 put('spools','方案,料号,线型,回路,颜色卷数,每色长mm,合计m,按整米向上m,已知裁剪费元,未决项',order)
 put('replace','方案,编号,型号,拟占径mm,已扫径mm,备重g,备长mm,分色,还需',details)
 old=float(ref['25'][8]);num=int(ref['25'][4])
 rows=[]
 for k,unit,note in [('B69',old/num,'四只估算'),('B69I',65.77,'欧时含税价，暂不含运费'),('B69S',7.92,'异材反例，不批准代入')]:
  rows.append([k,unit,num,f(unit*num),f(unit*num-old),f(mid+num*unit-old),note])
 put('bearing','来源,单价元,数量,四件元,换型差元,中位试算元,限制',rows)
 print('Baskets',comp)
def radar():
 cut={r[0]:r for r in data('loom/L20-cut')}
 r20=float(cut['J13'][13])/1000
 cases=[]
 for model,name,I in [('LD19','运行典型',.18),('LD19','启动典型',.30),('STL-19P','运行典型',.29),('STL-19P','启动典型',.54),('两版假设','异常压力',.8)]:
  for temp,drop,V in product((20,70,80),(.04,.1,.2),(4.75,4.90,5.,5.10)):
   R=r20*(1+.00393*(temp-20))+drop
   vr=V-I*R
   limit=(V-4.50)/R
   cases.append([model,name,temp,drop,V,I,f(R),f(vr),f(V-vr),f(4.50+I*R),f(limit),('低压拒绝'if vr<4.50 else '仅电压够，温限'if temp>=80 else '仅本点内')])
 put('laser','版本,工况,导体℃,端接总Ω,源端V,电流A,往返总Ω,负载端V,压降V,最低源电压V,压降允许电流A,判定',cases)
 flex=[]
 for r in data('flex'):
  if r[1]!='200000'or r[4]!='10':continue
  n=int(r[7]);d=float(r[3]);ideal=d/.002*(n/5e5)**(1/3)
  assert ideal>0
  name=r[0];S=218 if name=='腕线'else 190*math.pi/180*16 if name=='头部回环'else 65*math.pi/180*28
  for single in (d,d+.01):
   need=single/.002*(n/5e5)**(1/3)
   rad=max(int(r[5])+1,math.floor(need+1.e-10)+2)
   loss=n/1.e6*(single/(2*(rad-1)*.001))**3
   flex.append([name,n,r[2],f(single),r[5],f(n/1.e6*(single/(2*float(r[5])*.001))**3),f(need),rad,f(loss),math.ceil(S/2+math.pi*rad+50),'未装入整机'])
 put('flex','部位,循环,束径假设mm,单丝假设mm,原10D的R,原损伤比,严格大于R,含1mm偏差建议R,扣差后损伤比,需自由段mm,边界',flex)
 print('laser',next(r for r in cases if r[:6]==['STL-19P','启动典型',70,.1,4.75,.54]))
def lots():
 raw=[]
 for d,D,G,dh,dc in product((.395,.40,.405),(2.38,2.40,2.42),(77000,79000,81000),(-.08,0,.08),(-.01,0,.01)):
  k=G*d**4/(8*D**3*17)
  free=13.7294177+dh
  at=11.08+dc
  pre=(free-at)*k
  high=pre+k*1.12
  ratio=D/d;W=(4*ratio-1)/(4*ratio-4)+.615/ratio
  peak=W*8*high*D/(math.pi*d**3)
  residual=at-1.12-19*d
  # Guarded two-point screening at nominal 11.08 and 9.98, true reference errors ±.005 at each fixture.
  F0=round((free-11.08)*k,3);F1=round((free-9.98)*k,3)
  lo=(F1-F0-.04)/1.11;hi=(F1-F0+.04)/1.09
  good=1<=k<=1.14 and 2.78<=pre<=2.92 and residual>=1
  check=2.82<=F0<=2.88 and lo>=1 and hi<=1.14 and F0-.02-.015*hi>=2.78 and F0+.02+.015*hi<=2.92
  # No claim that a larger diameter passes the unmodified nominal CAD envelope.
  fit=D+d<=2.8+1e-9 and D-d>=2.-1e-9
  assert not check or good
  raw.append([d,D,G,f(free),f(at),f(k),f(pre),f(high),f(residual),f(peak),F0,F1,f(lo),f(hi),int(good),int(check),int(fit),'另验压缩外径'if check and fit else '待复核'])
 put('spring','线径,中径,G_MPa,自由长,装长,刚度,预力N,全程力N,余高mm,扭应力MPa,11.08读数,9.98读数,刚度低,刚度高,真值窗口,读数窗口,自由截面,处置',raw)
 lot=[]
 for name,F,G,uc,ul in [('居中簧',2.85,4.033,.02,.005),('低预紧',2.81,3.993,.02,.005),('高预紧',2.89,4.073,.02,.005),('偏软簧',2.85,3.98,.02,.005),('偏硬簧',2.85,4.077,.02,.005),('力计误差加倍',2.85,4.033,.04,.005),('定位差',2.85,4.033,.02,.03)]:
  lo=(G-F-2*uc)/(1.10+2*ul);hi=(G-F+2*uc)/(1.10-2*ul)
  p=F-uc-(.01+ul)*hi;q=F+uc+(.01+ul)*hi
  ok=2.82<=F<=2.88 and uc<=.02 and 2.78<=p<=q<=2.92 and 1<=lo<=hi<=1.14
  lot.append([name,F,G,uc,ul,f(lo),f(hi),f(p),f(q),f(p-.43),f(q+1.12*hi),'仅力窗内' if ok else '拒绝'])
 put('force','工况,11.08读数N,9.98读数N,读数误差N,工装误差mm,刚度低,刚度高,装配力低,装配力高,最小回位N,最大压紧N,判断',lot)
 # Full per-metre upper bound is a batch gate, not the resistance predicted by bare diameter.
 cold=[]
 for T,m,contact,diam in product((60,75,80,85,86,87,90),(13.6123953,13.68,13.72,13.8),(.1,.2,.25,.26),(.220,.226,.227)):
  per=.5657;rh=m*per*(1+.00393*(T-20))+contact
  cap=(10-contact)/(per*(1+.00393*(T-20)))
  Tmax=20+((10-contact)/(per*m)-1)/.00393
  gap=.231206-diam
  fail=[]
  if T>85:fail.append('超温假设')
  if diam>.226:fail.append('漆径')
  if m>13.72:fail.append('线长')
  if rh>10:fail.append('电阻')
  if contact>.20:fail.append('连接')
  cold.append([T,m,contact,diam,f(gap*1000),f(rh),f(10-rh),f(cap),f(Tmax),'、'.join(fail)or'仅预算内'])
 put('winding','铜温℃,长度m,附加Ω,漆径mm,理想间距μm,热阻Ω,余量Ω,10Ω理论限长m,10Ω理论极温℃,判断',cold)
 print('Spring',len(raw),sum(r[-4]for r in raw),sum(r[-3]for r in raw),sum(r[-1]=='另验压缩外径'for r in raw))
 print('Winding',len(cold),[r for r in cold if r[:4]==[85,13.72,.2,.226]])
if __name__=='__main__':
 sources();budgets();radar();lots()
