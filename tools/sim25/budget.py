from pathlib import Path
import csv,json
from decimal import Decimal as D
base=Path('docs/SIM24/BR/damper')
folder=Path('docs/SIM25')
def read(p):
 with p.open(encoding='utf-8-sig') as f:return list(csv.reader(f))
def write(n,rows):
 with (folder/(n+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(rows)
def totals(rows):return [sum(D(x[k]) for x in rows)for k in (5,6,7)]
header,*old=read(base/'tube-budget.csv')
assert totals(old)==[D('5652.24'),D('8995.24'),D('18170.84')]
maix='https://sipeed.taobao.com/'
fit='https://www.dfrobot.com.cn/goods-706.html'
esp='https://www.espressif.com/zh-hans/dev-board/esp32-s3-devkitc-1-cn'
n20='https://www.xytmotors.com/zh_cn/bianmaqi/155.html'
mdata='https://wiki.sipeed.com/hardware/zh/maixcam/maixcam.html'
tof='https://wiki.sipeed.com/hardware/zh/maixsense/'
entries=[
 ['底盘 ×2','DFRobot FIT0185','DFRobot 创客商城','商品页 ¥119/只','131:1，D 轴 6 mm。核法兰、总长、AB 倍频和热态。',fit,'https://wiki.dfrobot.com/fit0185/'],
 ['对照','DFRobot FIT0403','DFRobot 创客商城','商品页 ¥119/只','90:1，122 rpm。低速扭矩裕量较小。','https://mall.dfrobot.com.cn/goods-1064.html','https://wiki.dfrobot.com/fit0403'],
 ['双肩 ×2','FIT0185 + 60:1 单头蜗杆','DFRobot / 国内加工','电机标价，蜗轮待询','保留独立制动。复核低速死区、连接轴与反向间隙。',fit,'https://www.jlc-cnc.com/'],
 ['卷扬 ×2','JGA12-N20-12300 · 210:1','深圳新永泰','原厂目录，待询','12 V 编码版。复核轴长与卷筒效率。',n20,n20],
 ['夹爪 ×2','JGA12-N20-12300 · 298:1','深圳新永泰','原厂目录，待询','60 rpm，按功率反推扭矩。目录扭矩单位待核。',n20,n20],
 ['主控','ESP32-S3-DevKitC-1-N16R8 v1.1','乐鑫官方淘宝入口','指定 N16R8，交期待核','16 MB Flash / 8 MB PSRAM。USB 和 UART0 冲突待核。',esp,'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html'],
 ['视觉','MaixCAM 初代 + GC4653','矽速官方淘宝','官方渠道，套餐待核','SG2002，1 TOPS INT8，256 MB。裸板、排线、TF 必须成套。',maix,mdata],
 ['深度','MaixSense-A010','矽速官方淘宝','系列有境内线索，待确认单品','核准 A010 接口、线束与单品库存，混合促销价不计入。',maix,tof],
 ['驱动 ×4','DRI0041 双路','DFRobot 创客商城','沿用旧表，待复核','复核低压、制动及回灌行为。','https://www.dfrobot.com.cn/goods-1332.html','https://wiki.dfrobot.com.cn/_SKU__DRI0041__12_24V_7A_160W双路直流电机驱动模块'],
 ['备份模组','ESP32-S3-WROOM-1-N16R8','立创商城 C2913202','裸模组，未计价','须另制载板，不能直接替换开发板。','https://item.szlcsc.com/3198300.html',esp]]
write('channels',[['用途','型号','国内入口','证据','复核项','渠道','资料']]+entries)
rows=[x.copy() for x in old]
for r in rows:
 if r[0] in ('17','23'):
  r[3]=r[3].replace('FIT0403','FIT0185');r[9]='131:1 试配，¥119/只，上浮沿用';r[10]=fit
 if r[0]=='01':r[3]='ESP32-S3-DevKitC-1-N16R8 v1.1';r[8:]=['原版参考','同订货号，复核 v1.1 及到货期',esp]
 if r[0]=='40':r[3:]=['MaixCAM 初代 + GC4653 + TF','1',160,230,360,'情景预留','替换旧相机整行',maix]
 if r[0]=='46':r[3]='含双孔 H05 新版头壳，追加打样另列'
rows.extend([
 ['V25','4 全屋感知','H08','MaixSense-A010',1,150,220,330,'情景预留','无实报',maix],
 ['F25','5 联装检验','H05 / H06','头壳开孔、支架和对准增量',1,30,65,140,'情景预留','原壳基础价保留','https://www.jlc-cnc.com/'],
 ['L25','1 控制与保护','E04 / E02','独立供电滤波、串口选通、线束增量',1,25,60,120,'情景预留','含于电气和头部质量配额，料号待定','https://www.szlcsc.com/']])
write('bom',[header]+rows)
print('BOM',len(rows),totals(rows))
write('cost',[['口径','低位','工作','高位'],['P3',*totals(old)],['SIM25',*totals(rows)],['假设沿用整包及起订',*[x+D('529.68') for x in totals(rows)]]])
