"""Domestic channel evidence for D24. No checkout, live inventory or supplier contact.
Unit display prices are single-unit references and not offers. Custom parts remain open.
"""
from balance import *
from collections import Counter,defaultdict
from decimal import Decimal
import numpy as np
from itertools import groupby
def table(name):return list(csv.DictReader((out/(name+'.csv')).open(encoding='utf-8-sig')))
S={}
def source(key,model,via,link,proof,condition,price=None,origin='国产品牌'):
 S[key]={'编号':key,'候选型号或规格':model,'品牌类别':origin,'国内路径':via,'依据':proof,'参考单价元':price or '','复核与缺口':condition,'国内页面':link}
def cn(i):return 'https://item.szlcsc.com/'+str(i)+'.html'
def df(i):return 'https://www.dfrobot.com.cn/goods-'+str(i)+'.html'
def dk(path):return 'https://www.digikey.cn/zh/products/detail/'+path
imp='进口品牌';cst='国内定制';pending='规格待定'
source('MCU','ESP32-S3-DevKitC-1-N16R8','贸泽中国 / 乐鑫','https://www.mouser.cn/zh/ProductDetail/Espressif-Systems/ESP32-S3-DevKitC-1-N16R8?qs=sGAEpiMZZMutXGli8Ay4kP1QnR2Eijw%252Bsm9%252B%2F3qRv88%3D','商城标价','贸泽 356-ESP32S3DKC1N16R8，单只含税展示价，16 MB Flash、8 MB PSRAM。按 v1.1 版选配，须另核实发版次。',109.52)
source('MCU11','ESP32-S3-DevKitC-1 v1.1 引脚定义','乐鑫中文文档','https://docs.espressif.com/projects/esp-dev-kits/zh_CN/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html','原厂数据','板载 RGB 为 GPIO38，35、36、37 让给 8 线存储器。旧版 RGB 占用 48，与 XL22 的 SCL 冲突。')
source('MCUCN','ESP32-S3-DevKitC-1-N16R8 板载天线版','乐鑫中国 / 官方店','https://www.espressif.com/zh-hans/products/devkits/esp32-s3-series/esp32-s3-devkitc-1','原厂商城入口','按 N16R8 行的淘宝或京东入口核实 S3 与实发 v1.1。C5、1U 或旧版均不得按同板替换。')
source('DGM','得捷中国人民币订单限制','得捷中国','https://www.digikey.cn/zh/help/features','订购条件','页面列明人民币最低订购金额300元。单台三种用料未达门槛。询价或改由其它境内渠道采购，独立下单预算另列。',origin='国内渠道')
source('SMCN','SMC SB10100 原厂境内渠道','桑德斯南京','https://www.sangdest.com.cn/contact','境内厂商','核实 SB10100 的 DO-201AD 轴向版、最小包装及零散供货，不以厂商联系页面代替现货。',origin='国内渠道')
source('SMCD','SB10100 N1492 / DO-201AD','SMC 原厂','https://www.smc-diodes.com/propdf/SB10100%20N1492%20REV.-.pdf','原厂数据','核引线直径、弯折半径、轴向孔距及温升，不能只按同名器件替换。',origin='技术资料')
source('LASCN','乐动 D500 / STL-19P','烟台塔克电子','https://www.xtark.cn/product/show.php?itemid=69','原厂商城入口','国内产品页含淘宝入口。与 LD19 不同，发货时按雷达本体铭牌、控速板、供电与固件波特率复核。')
source('FIT','FIT0403 12 V 90:1 编码电机','DFRobot 中国',df(1064),'商城标价','122 rpm 空载，205 g。38 kgf·cm 是堵转值，0.88 N·m 连续能力未证实。',119)
source('DRI','DRI0041 双路驱动','DFRobot 中国',df(1332),'商城标价','55×55 mm、32 g。每块两路，四块共八路。需核散热、回灌及刹车方式。',99)
source('LAS','SEN0547 / LD19 12 m 套件','DFRobot 中国',df(3566),'商城标价','按国内套件整套计价。核实发货批次。商品标题LD19，但配送清单写STL-19P。必须核实实发规格及安装孔。',549)
source('CAM','DFR0975 FireBeetle 2 ESP32-S3-U N16R8','DFRobot 中国',df(3681),'商城标价','独立联网相机板，保留 ESP32 主控。到货摄像头型号、镜头和排线长度需确认。',129)
source('N20','JGA12-N20-12300 210:1 12V','深圳新永泰','https://www.xytmotors.com/zh_cn/bianmaqi/155.html','厂家型号','12V 空载142、额定117 rpm。由 0.45 W 反推约0.0367 N·m，仅作筛查。核转矩单位、轴长、编码器与间歇温升。')
source('NOLD','JGA12-N20-12300 298:1 12V','深圳新永泰','https://www.xytmotors.com/zh_cn/bianmaqi/155.html','厂家型号','空载100、额定83 rpm。网站转矩单位疑误，按0.45 W反推约0.052 N·m只作筛查。须确认轴长与编码器版总长。')
source('B02','REB18 / 40LE 超薄失电制动器','成都瑞迪智驱','https://www.reachgroup.cn/ProductList/info.aspx?itemid=217','厂家系列','目录尺寸号40LE并非完整订货号。确认转子方口、线圈、释放与吸合时间、动态制动力矩、样品起订量。')
source('B02D','REB18 40LE 选型手册','瑞迪英文站原厂手册','https://www.reachmachinery.com/uploadfiles/2025/03/20250311102527447.pdf','原厂数据','查表40LE。1.30 N·m 静态，24 V 释放/7 V 保持，160 g。目录不能代替按轴配图。')
source('BELT','1050-HTD5M，210齿，拟宽50','慈溪永动','https://www.cxyongdong.com/list_23/134.html','厂家规格','只核节线、节距与齿数。闭环50宽、钢丝层、反复弯曲半径、背覆4.945及开槽均待接单。',origin=cst)
source('WORM','m0.8 q18 单头 / 60T 蜗轮副','浙江台玖 / 定制能力','https://essor-cn.com/product/worm-gear-and-worm-24.html','加工渠道','确认中心距31.2、铜圈、效率与整链回差，尚无现货或报价证据。',origin=cst)
source('GEAR','m0.8 18T / 64T，20°','格扬传动 / 定制能力','https://www.geyontech.com/zh/custom-gear-manufacturing/','加工渠道','节圆14.4/51.2，齿宽8，需出齿根、材质、齿形公差及键槽图。',origin=cst)
source('B68','688-2RS，8×16×5','高可智选国内目录','https://www.caloc.cn/product/B01/01/001/688-2RS.html','渠道规格','选钢球密封型，S14 和 B03 共8只。禁用聚合物同尺寸件代入。',origin='国产优先')
source('B69','6900-2RS，10×22×6','江苏厂商产品目录','https://jssjdbearing.com/product-series.php?id=9','厂家规格','四只，核游隙、径向承载与配合。进口备选另列。')
source('B69I','RS PRO 6900-2RS / 234-6979','欧时中国','https://www.rsonline.cn/web/p/ball-bearings/2346979','国内商品页','进口备选，不重复计价。确认数量单位与货期。',origin=imp)
source('FAN','JC6015B12LC1，12 V','健策产品页','https://jence.cn/cn/product/product-85-148.html','厂家型号','60×60×15、标称13.7 CFM。须复核接插件、低压启动和装罩风量，不能以自由风量代入。')
source('RX','N RX24 50W 2R J P','奥创电子','https://www.aotrou.com/product/pro-detail-534.html','厂家系列','两只各2Ω±5%，低感、扁端子按厂家编码拟配。按40×21.5对角孔配图，需确认交期与脉冲额定。')
source('RXD','RX24 图A / 50W','奥创尺寸资料','https://www.aotrou.com/d/file/down/RX24.pdf','原厂数据','50×29×15 mm，孔位40±1、21.5±0.5，26 g。本版另计安装辅料。')
source('CTL','LM393P / C5209，PDIP-8','立创商城',cn(5630),'国内商品页','XR24 U1、U3。开集电极。核0～70℃器件温度。',origin=imp)
source('MSHIP','贸泽中国的免运费条件','贸泽中国','https://www.mouser.cn/zh/new-customers/','订购条件','一般无最低订货量，厂商限制另核。300元为含税免运门槛。低于该金额时另核运费，不能与得捷订单合并。',origin='国内渠道')
source('CTLM','TI LM393P / PDIP-8','贸泽中国','https://www.mouser.cn/zh/ProductDetail/Texas-Instruments/LM393P?qs=1K8%2FAQHn5WT5g4otW1rg%2Fg%3D%3D','商城标价','一只档显示4.3844元，按页面一只金额4.38元，仅备查。未替换第07项计价。',4.38,imp)
source('CTLQ','TI LM393P','得捷中国',dk('texas-instruments/LM393P/277045'),'商城标价','单只含税参考，未计运费。',4.38,imp)
source('REF','TL431BCLP / C1575567','立创商城',cn(1666381),'国内商品页','XR24 Z1、Z2。TO-92，按1 REF、2 A、3 K，2.54成形孔距须验。',origin=imp)
source('DRV','TC4420CPA / C48733','立创商城',cn(49741),'国内商品页','非反相，PDIP-8。不可用反相 TC4429 直接替换。',origin=imp)
source('DRVQ','Microchip TC4420CPA','得捷中国',dk('microchip-technology/TC4420CPA/267369'),'商城标价','单只含税参考，国内商城有型号入口。',16.71,imp)
source('SW','IRF3205PBF / C2561','立创商城',cn(2938),'国内商品页','TO-220AB，G-D-S，散热片接漏极。低门压、SOA和温升待核。',origin=imp)
source('F10','0251010.NRT1JL / C3166108','立创商城',cn(3728045),'国内商品页','Littelfuse PICO II 251，10 A 轴向。引线须核P25.4成形，DC分断与短路电流待协调。',origin=imp)
source('F5','0251005.NAT1L，5A','立创商城',cn(1610079),'国内商品页','XP24 F1、F2 候选。核端帽成形、时间电流、降额和堵转电流。',origin=imp)
source('F3','0251003.NRT1L，3A','立创商城',cn(190321),'国内商品页','XP24 F3、F4 候选。制动释放浪涌须单路验证。',origin=imp)
source('TV','瑞隆源 1.5KE16A / C7529567','立创商城',cn(8631377),'国内商品页','单向DO-201。XR24两只、XP24一只、四个驱动端各一只。不能当持续耗能器。')
source('FLY','SMC Diode Solutions SB10100 DO-201AD','得捷中国',dk('smc-diode-solutions/SB10100/21705466'),'商城标价','10 A 100 V 轴向。可向桑德斯南京核实。排除同名C36499371贴片。P15和引线直径须核实。',6.45,'国内渠道')
source('SCH','鲁晶 1N5819 / C49318088','立创商城',cn(51789330),'国内商品页','DO-41，仅用于辅助偏置二极管或逻辑。')
source('ZD','鲁晶 1N4742A / C53058782','立创商城',cn(56008521),'国内商品页','12 V 1 W DO-41G，仍需核热降额。')
source('CAP','Rubycon 35YXJ1000M12.5X20 / C88743','立创商城',cn(89923),'国内商品页','1000µF 35 V，直径12.5×20。需确认纹波电流、ESR与安装最大高度。',origin=imp)
source('J2','地博 DB128L-5.08-2P-OG-S / C430603','立创商城',cn(426248),'国内商品页','16 A 标称。XP24 五只、XR24 四只，核朝向与导线截面，主路须按温升降额。')
source('J4','创都 XH-4A 2.50mm','立创商城',cn(767074),'国内商品页','XR24两只诊断座，须按配套壳与端子校验锁扣方向。')
source('EST','正泰 NP2 系列自锁急停','正泰选型中心','https://www.chint.cn/series/NP2','厂家系列','拟用两组常闭触点驱动低流互锁，实物需核强制断开、开孔与触点组合。')
source('K1','宏发 HFV4-012-1Z1GR','立创商城',cn(73382),'国内商品页','K0/K1 主触点候选。12V线圈，需核低压吸合、熔焊检测、DC分断和浪涌。不是安全继电器。')
source('T70','KSD9700 70℃ 常闭低流型','国产温控器系列','https://ksdntc.com/chanpinzhanshi/173.html','厂家系列','用于低流停机回路。须核热惯性、复位温度，禁止按交流额定直接切断直流泄放电流。')
source('BAT','3S 11.1V 5.2Ah 带保护成品包','东莞钜大 / 成组定制','https://cn.large.net/lithium-ion-battery/list-119/','加工渠道','57.72 Wh 为目标。申明可用电流、过流与回灌策略、合规文件、650g上限和匹配充电器后再评估。',origin=cst)
source('ADC','ADS1115IDGSR','立创商城',cn(38573),'国内商品页','采样模块候选，另需转接和调理，不能代替硬件过流比较器。',origin=imp)
source('PWM','PCA9685PW,118','立创商城',cn(2770670),'国内商品页','独立模块，需验电平与掉线输出。',origin=imp)
source('KEY','B型平键及键条','米思米中国','https://www.misumi.com.cn/pr/vf/2021/07/pingjian/','标准件渠道','3×3和2×2，按K01～K07定长和研配，短键须定制。',origin=cst)
source('SHIM','成组导带背衬与量规垫片','米思米中国','https://techinfo.misumi.com.cn/faq/detail/4499/','材料渠道','0.005/0.010/0.015/0.05/0.10 mm拟配。须核厚度实差、固定方式和滑移。',origin=cst)
source('DISC','Ø24/12×1.5 干式双面摩擦副','祥龙制动材料能力','https://gb.hsxlbrake.com/technology.html','加工渠道','要求老化干摩擦系数0.23～0.36，无样品曲线。须验证油雾隔离和热态残余力矩。',origin=cst)
source('SPR','Ø22/9×6 碟簧组','碟簧加工渠道','https://www.18luosi.com/product_detail_5278.html','材料渠道','须按力-位移曲线选多片串联或波簧，不假定现货标准碟簧直接满足35N。',origin=cst)
source('CNC','铝板、钢轴、POM及结构件','嘉立创 CNC','https://www.jlc-cnc.com/','加工渠道','仅标国产加工能力，未上传图纸、未取得报价。',origin=cst)
source('CABLE','高柔信号线与护套','易格斯中国','https://www.igus.cn/zh-CN/product/CF240','系列参考','仅参考高柔线系列。最终外径、细丝、芯数与弯曲半径按运动空间另选，不按该系列名锁定。',origin=imp)
source('VERIFY','按图匹配或未确认成品','待复核','','未核','没有足够证据确认可从中国境内采购，保持阻断。',origin=pending)
source('STLD','STL-19P v0.1 外廓、接口与光窗','DFRobot 中国资料','https://ws.dfrobot.com.cn/FsZSX9V7Hy852sg1o5K3X7uotNnl','原厂数据','第4至7页。安装外廓54×46.29×34.80，孔距46.80与31.92，重量TBD。需实核固件协议和电流。')
source('LASD','LD19 v2.5 规格','DFRobot 中国资料','https://ws.dfrobot.com.cn/Fi2C_5ICX6v1yCkN1mJls6WYbLvt','原厂数据','以第7页安装图为准。主体数据未计全安装耳，按54×46.29×34.80外廓复核，47g只作预留。')
source('595','SN74HC595N(XBLW)','立创商城',cn(51666558),'国内商品页','芯伯乐 DIP16。核3.3V下阈值与输出能力。')
source('165','SN74HC165N(XBLW)','立创商城',cn(19916638),'国内商品页','芯伯乐 DIP16，核输入上电默认状态。')
source('INA','INA180B1IDBVR','立创商城',cn(565315),'国内商品页','TI 电流检测放大器候选，B1脚位不可与A1混焊。需另设快速窗口比较与锁存。',origin=imp)
source('TOF','SEN0245 VL53L0X','DFRobot 中国',df(1643),'商城标价','前后两只，各自XSHUT分配地址，环境光和近地盲区待测。',99)
source('IMU','SEN0692 BMI323','DFRobot 中国',df(4330),'商城标价','六轴IMU，姿态与电源噪声待测。',49)
source('VOICE','DFR0715 中文离线语音','DFRobot 中国',df(3673),'商城标价','离线词条和自学习，不能替代物理急停及人工复位。',105)
source('SER','SER0044 DSS-M15S 270°反馈式','DFRobot 中国',df(1587),'商城标价','水平与俯仰各1。需另验回差、堵转、额定轨电压及支座。',88)
source('ZH','JST ZHR-4','立创商城',cn(171757),'国内商品页','备件备查，1.5mm 4P，线序和壳体须与实际LD19核对。',origin=imp)
source('SBL','SB10100 C36499371（不适配）','立创商城',cn(38222716),'排除','TO-277B贴片，与XR24轴向通孔不兼容。不可只按型号字符串替换。')
source('PTECH','LM393 系列技术手册','德州仪器原厂','https://www.ti.com/lit/ds/symlink/lm393b.pdf','原厂数据','U1/U3 引脚与输出。实际传播时间待测。',origin=imp)
source('TTECH','TL431 技术手册','德州仪器原厂','https://www.ti.com/lit/ds/symlink/tl431.pdf','原厂数据','核TL431 LP，避免与TL432引脚混用。',origin=imp)
source('DTECH','TC4420 技术手册','Microchip 原厂','https://ww1.microchip.com/downloads/jp/DeviceDoc/21419c.pdf','原厂数据','PDIP-8 的1、8供电，4、5地，6、7输出。',origin=imp)
source('MTECH','IRF3205 数据表','Infineon 原厂','https://www.infineon.com/assets/row/public/documents/24/49/infineon-irf3205-datasheet-en.pdf','原厂数据','55V，RDS 在VGS=10V条件。开关模型不代表SOA。',origin=imp)
source('DTECH2','DRI0041 数据','DFRobot 技术站','https://wiki.dfrobot.com/dri0041/','原厂数据','确认电压与双通道。')
source('FTECH','FIT0403 数据','DFRobot 技术站','https://wiki.dfrobot.com/fit0403','原厂数据','堵转电流7A，空载350mA，减速比90。')
source('WTECH','蜗杆自锁适用限制','SEW 技术资料','https://download.sew-eurodrive.com/download/html/33346739/en-EN/891277837948168607755.html','原厂数据','不把蜗杆自锁计入独立防坠保证。',origin=imp)
source('PRE','RX24 25W 10R 铝壳','深圳特加特','https://www.tejiate.com/productsdetail/13893169','国内商品页','预充候选，必须复核公差、脉冲能量、底座散热与安装。')
source('BLD','MF0207FRD52-3K9 / 3.9kΩ','立创商城',cn(3995919),'国内商品页','国巨 1% 0.6 W，两路星点泄放，不作为已无电的证明。',origin='国内渠道')
source('BUCK','DFR1015 多输出降压模块','DFRobot 中国',df(3551),'商城标价','27×20 mm，5 V 自然散热 3 A 是 25°C 数据。逻辑与舵机各一块，不并联，核 5 V 双舵堵转及热降额。',25)
source('BOOST','URB2424YMD-40WR3 / C6731963','立创商城',cn(7689980),'国内商品页','金升阳 9～36 V 输入，24 V / 1.667 A，25.4×25.4×11.7 mm。只作 E10 前级，抱闸节能及去磁需另核。')
source('MAG','AS5600-ASOT / C499458','立创商城',cn(511984),'国内商品页','两侧肩角独立观测候选。12 位，0.088° / 码不足以单独判定 1°/s 瞬时越速，另用电机编码与独立保护。',origin=imp)
source('MICRO','D2F-01L-D / C2734471','立创商城',cn(2850640),'国内商品页','欧姆龙系列。核板侧端子、动作距离与最小负载。只作状态反馈，单只微动不能作为安全断电器。',origin=imp)
source('FSR','SEN0616 柔性薄膜电阻式压力','DFRobot 中国',df(4015),'商城标价','30 g～1.5 kg，57.5×22 mm。每指1片，调理板须另放，弯折、漂移和夹持标定待测。不能作为唯一限力手段。',32)
source('LED','WS2812B-2020-V6 / C52917434','立创商城',cn(55827425),'国内商品页','表情面板，需限亮度并验证 5 V 逻辑电平及总耗流。')
source('AMP','PAM8302AASCR','立创商城',cn(114602),'国内商品页','可选单声道功放。核前级音频接口，不直接连接数字总线。',origin=imp)
source('ROPE','Φ0.8 裸径 7×7 不锈钢安全绳及端头','东莞国为 / 中国制造网','https://cn.made-in-china.com/gongying/guowei-w-lXMnvOCPkchL.html','加工渠道','页面仅支持有钢丝绳加工选项，须另核裸径、端接后残余强度、弹性和 D/d=20 弯曲寿命。',origin=cst)
source('LIFT','微型框架退爪器 / 峰值吸合与节能保持','深圳宗泰','https://www.zanty.com/ProductsSt_omjkdq.html','加工渠道','通电时间、1.1 mm 处力、回位速度和空间同时受限。公开短时型不直接适配，保持待定。',origin=cst)
source('UBEC','UBEC-5A 2～8S','好盈 / 说明书','https://oss.hobbywing.com/pdf/pdfcn/UBEC5Acn.pdf','原厂数据','6 V 备用供电方案，21 g，50×17×10 mm。核销售版与安装，不计入主方案。')
# All price columns are extensions per complete robot. For verified references, quantity x single-unit price.
source('QH','NCE01P18K P沟道 100V','无锡新洁能 / 立创商城',cn(117242),'国内商品页','每侧两只高边，关断后切断慢续流回路。独立许可、浮动栅极保护、反向寄生与瞬态SOA均待验证。')
source('QL','NCE0115K N沟道 100V','无锡新洁能 / 立创商城',cn(109856),'国内商品页','低侧调流候选，核RDS、栅电荷、结温与短路保护。')
source('DCOIL','SS310 100 V / 3 A','永裕泰 / 立创商城',cn(44291976),'国内商品页','线圈泄放与续流方向、漏电和热设计需复核。')
source('ZCOIL','SMBJ15A 单向','江苏长电 / 立创商城',cn(6038691),'国内商品页','每个退磁支路两只串联，另有两只反向隔离二极管。模型未使用原厂动态曲线。')
source('ZREF','SMBJ15A 600W 参考资料','Diodes','https://www.diodes.com/part/view/SMBJ15A','设计参考','不能替代江苏长电的实测和规格书。',origin='技术资料')
source('DRVD','DRV110 电流参数与时钟','TI 原厂手册','https://www.ti.com/lit/ds/symlink/drv110.pdf','技术资料','第6页。默认在1Ω下峰值270～330mA、保持40～65mA，须另校调与回读。',origin='技术资料')
source('DT4','DT4E 电磁纯铁棒材','东莞加工渠道 / 供应商网','https://m.gys.cn/tie/5208289080.html','材料线索','页面包含多牌号。要求材证、加工后退火、实物 B/H 与剩磁。数值材料参数仅为设计假设。',origin=cst)
source('40CR','40Cr 调质料 / 锁舌','上海有象','https://www.ushinedev.com/h-product-ead','材料渠道','确认供料截面、硬度梯度、屈服不低于785 MPa及圆角加工。目标需同批检验。',origin=cst)
source('40STD','GB/T 3077—2015 合金结构钢','国家标准全文公开系统','https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=78606D953D9BCAE203395F3FDF2991C6','标准目录','不以材料标准代替成品和材料批次证明。',origin='技术资料')
source('CUCN','聚氨酯或聚酯亚胺漆包铜圆线','铜陵精达','https://www.jingda.cn/channels/48.html','国产系列','必须提供0.200纯铜、一级漆膜、外径与电阻证明。定制小批起订待核。')
source('CUMT','QZY-1/180 漆包铜线','浙江美田','https://www.zjmtty.cn/index.php/products/','负面对照','公开范围0.21～1.50mm，不能按0.20mm直接计入。')
source('E180','Estersol 180 E180 0.200 mm Grade 1','益利素勒杭州 / 惠州','https://www.elektrisola.com/zh/Contact','国内厂与销售处','外资品牌有境内工厂和销售点。需核等级、现货、起订量、工厂与小批分装渠道。',origin=imp)
source('E180D','E180 一级漆膜与电阻表','益利素勒型号手册','https://www.elektrisola.com/Download/Enamelled%20wire_eng.pdf','产品手册','第3、4页。铜径0.200±0.003，外径0.214～0.226，20℃电阻上界0.5657Ω/m，禁用铜包铝。',origin=imp)
source('COILSPR','压簧 φ0.40 × 中径2.40，19圈','上海广磊','https://www.sh-guanglei.cn/h-col-101.html','加工渠道','定制询规格。有效17圈、装长11.08mm测力2.78～2.92N。成交前需复核最小线径、回弹、疲劳。',origin=cst)
source('LEESPR','进口品牌压簧备选','力司百灵中国','https://www.leespring.cn/zh-hans/learn-about-custom-springs','国内渠道','仅作按图定制备选，确认小批量和中国内地交付。',origin=imp)
source('DRV110','DRV110PWR 螺线管峰值与保持控制器','TI 中国','https://www.ti.com.cn/product/cn/DRV110/part-details/DRV110PWR','厂家中国站','须加外置MOS、采样、钳位和独立限时。不是直驱功率开关，未定板。中国境内开票与到货待核。',origin=imp)
source('DRV110Q','TI DRV110PWR / 595-DRV110PWR','贸泽中国','https://www.mouser.cn/zh/ProductDetail/Texas-Instruments/DRV110PWR?qs=sGAEpiMZZMvYc73DDAmzVjgnljl%252BwTfmDJcK8Vcu0gE%3D','商城标价','TSSOP-8，单只档含税23.8995元，两片剪切带约47.80元。未含定制卷带、运费和阻容。复核包装和供货。',23.90,imp)
source('C1','RPLIDAR C1 360° 12m','DFRobot 创客商城','https://mall.dfrobot.com.cn/goods-3865.html','备查标价','先核安装空间和串口速率，可能需改头壳与协议，未纳入主预算。',449)
source('C1D','C1 参数','思岚科技','https://www.slamtec.com/cn/c1/spec','技术资料','TTL UART 460800，需重查机械光路、带宽与导航。')
source('LD14','D200 LiDAR Kit / LD14P','阿尔普商城','https://shop.aerpu.com/product/d200-lidar-kit/','备查标价','三角测距0.1～8m，默认6Hz。需重做安装、量程和感知验证，未纳入预算。',301.99)
# Two arms. Only E10-B has a named catalog price. Other subitems use engineering reserves.
control_cost=round(2*S['DRV110Q']['参考单价元'],2)
subitems=[
 ('31','E10-A','24 V 升压与滤波',1,'BOOST',37,63,125),
 ('31','E10-B','退爪电流控制芯片',2,'DRV110 DRV110Q',control_cost,control_cost,84),
 ('31','E10-C','外部开关、采样、阻容与快速退磁',2,'QH QL DCOIL ZCOIL VERIFY',12,26,60),
 ('31','E10-D','双路肩闸节能、独立限时与许可',1,'B02D VERIFY',17,45,120),
 ('31','E10-E','小板打样与连接',1,'CNC VERIFY',12,27,75),
 ('36','W31–34,37,39–41','鼓轴、支架、配销、止跌轮等',2,'CNC',64,126,296),
 ('36','W36/42','安全绳、卷簧与端部',2,'ROPE VERIFY',24,64,156),
 ('36','W35.C03–06/C10','磁轭、芯、衔铁与热处理',2,'DT4 CNC',42,118,290),
 ('36','W35.C07/C13','绕组、引线与绝缘',2,'CUCN E180 E180D LIFT',16,42,140),
 ('36','W38-C/C02','锁舌配磨与导套配组',2,'40CR 40STD CNC',28,86,260),
 ('36','W35.C12','小压簧与选配',2,'COILSPR LEESPR',12,34,80),
 ('36','W35.C01/08/09/11/14','导座、桥、调整环与止动附件',2,'CNC',12,32,110)]
def extended(code):return [sum(i[j]for i in subitems if i[0]==code) for j in (5,6,7)]
A=[]
def line(stage,keys,name,n,src,low,base,high,kind='预算',note=''):
 ref=S[src.split()[0]]
 if base is None:
  base=round(n*float(ref['参考单价元']),2);kind='标价' if ref['依据']=='商城标价' else '样品价'
  if low is None:low=base
 assert 0<=low<=base<=high,(keys,low,base,high)
 A.append([str(len(A)+1).zfill(2),stage,keys or '附属',name,n,src,kind,low,base,high,ref['国内路径'],note or ref['复核与缺口'],ref['国内页面']])
a='1 控制与保护';b='2 双履带';c='3 双臂防坠';d='4 全屋感知';e='5 联装检验'
line(a,'E02','乐鑫 N16R8 v1.1',1,'MCU MCU11 MCUCN MSHIP',None,None,135)
line(a,'','XL22 主板、插座和逻辑外围',1,'CNC 595 165',58,95,185,'定制','含2片595、3片165、缓冲、电阻阵列及电平转换，不重复计主控。')
line(a,'E03','DRI0041 双路驱动',4,'DRI DTECH2',None,None,456)
line(a,'','采样、驱动与电流调理',1,'ADC PWM INA',65,118,225,'预算','ADS1115×3、PCA9685、采样放大与分流、独立保护接口。')
line(a,'E06','XP24 分配板及元件',1,'F5 F3 TV J2',38,65,112,'定制','含2×5A、2×3A候选熔丝、TVS、电容、5个端子，不含上游保护。')
line(a,'E07','XR24 双层2oz板与小料',1,'CNC',35,60,125,'定制','含30电阻、2个47μF、4个100nF和安装料。其余位号另列。')
line(a,'','U1/U3 比较器',2,'CTLQ CTL CTLM DGM MSHIP',None,None,14)
line(a,'','U2/U4 栅极驱动',2,'DRVQ DRV DGM',None,None,43)
line(a,'','D1/D6 轴向肖特基',2,'FLY SMCN SMCD DGM',None,None,18)
line(a,'','Q1/Q2 MOSFET',2,'SW MTECH',8,16,36)
line(a,'','Z1/Z2 基准',2,'REF TTECH',2,4,12)
line(a,'','XR24 保险丝与电容、二极管、端子',1,'F10 CAP SCH ZD J2 J4 TV',35,63,115,'预算','两路供电和诊断，含板上两只TVS及4个驱动端本地TVS。')
line(a,'E08 E09','泄放电阻与均热板',2,'RX RXD T70',26,55,100,'定制','两只电阻、两只热触点、一块E09及绝缘导热辅料。')
line(a,'','急停、预充与总电保护',1,'EST K1 PRE BLD INA',90,158,322,'预算','含双主触点、预充、泄放、灭弧、熔断、启动许可、诊断与掉电锁止，需独立硬件验证。')
line(a,'E01','受保护成品电池与匹配充电器',1,'BAT',195,275,490,'定制')
line(a,'E04','两路稳压与滤波',1,'BUCK UBEC',60,99,190,'预算','含两块DFR1015共50元及散热、滤波、保护和支架。逻辑与舵机分轨。')
line(b,'T07 T11','FIT0403 底盘电机',2,'FIT',None,None,280)
line(b,'P01 P02 P03 P04 P05 P08 P09','铝板、侧梁与两侧承力件',1,'CNC',175,335,870,'定制','按套拼板并共夹具，薄壁与双面铣单列复核。')
line(b,'P07 P10 P11 P12 P13 H13 H14','立柱、隔柱、后跨梁与端塞',1,'CNC',76,148,305,'定制','含两根后柱端部加工、H13 与两件 H14。较旧结构加计18 / 40 / 85元。')
line(b,'T01 T02 T03','POM轮坯、减重车削及74齿圈',1,'GEAR CNC',135,248,660,'定制','含2驱动轮、2导轮、6支重轮。74齿配合图仍待与带厂确认。')
line(b,'T04 T05 T06 T09 T10 T12 T13','轮轴、张紧、隔套及联轴器',1,'CNC',87,149,320,'定制')
line(b,'T08 T14','1050-5M-50 加覆履带总成',2,'BELT',170,326,720,'定制','带芯与105槽覆层按两条整件计，单件开模费不确定。')
line(c,'S08 S11','FIT0403 肩驱动电机',2,'FIT',None,None,280)
line(c,'W05 G10','新永泰 N20 210:1',4,'N20 NOLD',72,120,188,'询价','两卷扬、两夹爪。低压采用210:1候选。298:1为对照，另核轴长与编码器。')
line(c,'S03','6900-2RS',4,'B69 B69I',20,36,100,'询价')
line(c,'B03 S14','688-2RS',8,'B68',25,52,135,'询价')
line(c,'S05 S06 S07 S10 S13','单头蜗杆、轮缘、轮芯和联轴器',2,'WORM GEAR',148,326,830,'定制','m0.8 钢杆与青铜轮配对，含两套，未取得配磨报价。')
line(c,'S18 S19 S20 S21 S22 S23 S25 S26 S27','常压摩擦组、顶座、调整与轴承',2,'DISC SPR CNC',72,164,375,'定制','含4摩擦环、两套拉栓及轴向承载件，需校准夹具。')
line(c,'B02','瑞迪失电制动器',2,'B02 B02D',250,480,1050,'询价','两只总额为风险占位，不代表厂家售价。')
line(c,'B01 B04 B05 B06 B07 B08 B09 B10','制动齿轮、双支承、轮毂总成',2,'GEAR CNC',107,205,475,'定制')
line(c,'E10','升压、双闸节能及退爪电流调节',1,'BOOST DRV110 DRV110Q MSHIP QH QL DCOIL ZCOIL VERIFY',*extended('31'),'待核','两侧峰值互斥，需核原厂控制器、退磁实测及硬线许可。明细已含于本项。')
line(c,'S01 S02 S04 S09 S12 S15 S16 S17 S24 A01 A02 A03','铝臂、法兰、肩轴与支承',1,'CNC',90,198,460,'定制')
line(c,'K01 K02 K03 K04 K05 K06 K07 K08','键条、配磨与合钻销',1,'KEY CNC',18,48,145,'定制')
line(c,'W01 W02 W03 W04','四级薄壁导管、主绳与卷筒滑轮',2,'CNC',88,169,370,'定制')
line(c,'W11 W12 W13 W21 W22 W23','可换导带、选配背衬',12,'SHIM',18,39,110,'定制','共12段，含首次选配，不含后续维修。')
line(c,'W31 W32 W33 W34 W35 W36 W37 W38 W39 W40 W41 W42','止跌轮、绳仓、W35-C与W38-C配套',2,'CNC LIFT ROPE DT4 40CR CUCN E180 E180D COILSPR LEESPR VERIFY',*extended('36'),'定制','48槽小轮、绳端头、退爪器为定制候选。按左右两套计，无供应商承诺。')
line(c,'G01 G02 G03 G04 G05 G06 G07 G08 G09 G11L G11R G12','夹爪、丝杠、导杆、丝母和销',2,'CNC',131,242,540,'定制')
line(c,'','位置、力与止跌反馈',1,'FSR MAG MICRO VERIFY',165,248,480,'待核','含4片SEN0616共128元。磁角、两侧限位和退爪回读另留预算，未含安全认证。')
line(d,'H11','SEN0547 雷达套件，核实发货版',1,'LAS LASCN LASD STLD ZH',None,None,650)
line(d,'H08','联网相机板和相机',1,'CAM',None,None,150)
line(d,'','双轴反馈舵机',2,'SER',None,None,206)
line(d,'','离线语音及板载音频',1,'VOICE',None,None,132)
line(d,'','前后测距',2,'TOF',None,None,225)
line(d,'','六轴IMU',1,'IMU',None,None,66)
line(d,'H06 H07','表情灯、面窗及扩音',1,'LED AMP CNC',26,55,140,'预算')
line(e,'H01 H02 H03 H04 H05 H09 H10 H12 C01 C02 C03 C04 C06 C07 C08 E05','头壳、盖板、拉手与连接',1,'CNC',88,168,435,'定制','含ABS和PA-CF，低位按自有打印设备。')
line(e,'C05','6015风扇、护网与导热绝缘',1,'FAN',32,59,119,'询价')
line(e,'','动力线、柔性线束与插接件',1,'CABLE J4 ZH',95,167,335,'预算','含护套、压接和线夹，不含已计入各板的固定端座。')
line(e,'F01 F02 F03 F04 F05 F06 F07 F08','紧固件、锁止、耗材',1,'CNC',45,81,172,'预算')
line(e,'','分批运费、损耗及复核工装',1,'VERIFY',65,170,420,'预算','未含税费差、人工、专机工装、认证和外部测试。')

source('TOFT','VL53L0X 双孔蓝板 / 0_4','欣薇商城','https://zave.xin/index.php?c=show&id=3406','商城标价','页面0_4双孔蓝板报价。5.84元选项是光学盖片；不能混为传感器。需另配支架、信号转接并验证XSHUT与近障。',20.66,'国内渠道')
source('FSRT','RFP602 兼容膜 1kg 档 / 按片','极客万象','https://lei.la/store/p-3040','商城参考','按8元起做敏感性。另需分压调理、限流及接触面均载，不得将裸膜接入5V ADC。量程、漂移、配套与国内发货待核。',8,'国内渠道')
source('DEPTH','Gemini 2 L 深度相机','奥比中光中国','https://www.orbbec.com.cn/index.php/index/Product/info.html?cate=38&id=53','备查','RGB-D 路径研究备查，受视场、安装、接口及算力限制，不能直接接入本版单片机。未计价计重。')
def write():
 proof={r['页面型号']:float(r['展示参考元'])for r in table('catalog-proof')}
 for key,sku in zip(['FIT','DRI','LAS','CAM','SER','IMU','VOICE','TOF','BUCK','FSR'],['FIT0403','DRI0041','SEN0547','DFR0975','SER0044','SEN0692','DFR0715','SEN0245','DFR1015','SEN0616']):assert S[key]['参考单价元']==proof[sku],(key,sku,proof)
 for r in A:
  for i in r[5].split():assert i in S,i
 save('channels.csv',[list(S['MCU']),*[list(r.values())for r in S.values()]])
 save('W35-cost.csv',[['预算项','范围','内容','用量','证据编号','低位合计元','中位合计元','高位合计元','口径']]+[[*item,'贸泽含税档，两片合计，未核库存' if item[1]=='E10-B' else '工程预留，已计入整机一次'] for item in subitems])
 save('budget.csv',[['项号','阶段','图号','内容','数量','证据索引','计价性质','低位元','中位元','高位元','渠道','说明','首选页面'],*A])
 assigned={}
 for r in A:
  for k in r[2].split():
   if k=='附属':continue
   assert k not in assigned,k
   assigned[k]=r
 W=table('weights');B=table('BOM')
 mapped=[['图号','零件','数量','制造方式','净重或预算g','质量依据','预算项','来源索引','口径','说明']]
 for row in B:
  k=row['图号'];z=assigned.pop(k)
  entries=[r for r in W if r['实例'].split('-')[0]==k]
  assert int(row['数量'])==len(entries)
  mapped.append([k,row['部件'],len(entries),row['类型'],round(sum(float(t['kg'])*1000 for t in entries),4),entries[0]['依据'],z[0],z[5],z[6],z[11]])
 assert not assigned,assigned
 save('part-index.csv',mapped)
 sums=[['阶段','低位','中位','高位','标价','样品价','待核部分中位','累计中位']]
 sub=0
 for stage in [a,b,c,d,e,'整机']:
  rows=[r for r in A if stage=='整机' or r[1]==stage]
  tot=[round(sum(r[j]for r in rows),2)for j in [7,8,9]]
  fixed=round(sum(r[8]for r in rows if r[6]=='标价'),2)
  sm=round(sum(r[8]for r in rows if r[6]=='样品价'),2)
  if stage!='整机':sub+=tot[1]
  sums.append([stage,*tot,fixed,sm,round(tot[1]-fixed-sm,2),round(sub,2)])
 save('stage.csv',sums)
 print('Budget',sums[-1],len(B),sum(int(r['数量'])for r in B))
 alt=next(r for r in A if r[5]=='TOF')
 delta=2*S['TOFT']['参考单价元']+20-alt[8]
 plans=[['方案','低位元','中位元','高位元','相对主案中位增减元','说明'],
        ['主方案',*sums[-1][1:4],0,'不含工时、设备、认证和不可预见开模费用'],
        ['双孔蓝板试配',round(sums[-1][1]+delta,2),round(sums[-1][2]+delta,2),sums[-1][3],round(delta,2),'替换两只SEN0245，各20.66，另留20转接，失败回原方案。低位不是报价。']]
 # DFR1015, DRV110PWR and SEN0616 are subassemblies of rows 16 and 38. No double counting.
 from decimal import Decimal as D
 refs=[['项号','来源','个数','可查单价元','标价部分元','样品价部分元','估算余额元','预算合计元']]
 for id,stage0,keys,name,n,src,kind,lo,base,hi,via,comment,url in A:
  code,qty=(src.split()[0],n)if kind in ('标价','样品价')else {'16':('BUCK',2),'31':('DRV110Q',2),'38':('FSR',4)}.get(id,('',0))
  unit=D(str(S[code]['参考单价元'])) if code else 0
  fixed=unit*qty if kind!='样品价'else 0
  trial=unit*qty if kind=='样品价'else 0
  rem=D(str(base))-fixed-trial
  assert rem>=0
  refs.append([id,code,qty,unit,fixed,trial,rem,base])
 save('quote-split.csv',refs)
 # Price floor from public channels plus explicit adaptation reserve.
 saving=4*S['FSR']['参考单价元']-4*S['FSRT']['参考单价元']-24
 baseSaving=4*32-4*12-24
 plans.append(['蓝板与裸膜联合试配',round(plans[2][1]-saving,2),round(plans[2][2]-baseSaving,2),plans[1][3],round(plans[2][2]-baseSaving-sums[-1][2],2),'叠加4片RFP602，低位8元中位12元，调理另计24元。高位回原方案。需同时通过近障与夹持标定。'])
 save('alternates.csv',plans)
 # Mass sensitivity: common factor within a part family. Values below are bounded
 # engineering assumptions and NOT tolerances taken from manufacturers.
 groups=defaultdict(list)
 for r in W:
  k=r['实例'].split('-')[0]
  name='CAD-'+next(item['材料或接口'] for item in B if item['图号']==k) if r['依据']=='净体积' else k
  if name in ('T07','S08'):name='FIT'
  if name in ('S14','B03'):name='688'
  groups[name].append(r)
 data=[['质量族','数量','名义g','负偏g','正偏g','下界g','上界g','模型']]
 rng=np.random.default_rng(240612)
 samples=np.zeros(100000);joint=np.zeros_like(samples)
 low=high=0;nom=0
 for k,rows in groups.items():
  mass=sum(float(r['kg'])for r in rows)*1000
  frac=.03 if k.startswith('CAD-') else .15
  if 'PA-' in k or 'ABS' in k:frac=.08
  if k in ('B02','H11','FIT','E03','688','S03'):frac=.05
  if k in ('E01','E02','E04','E07','E10','X01','X02','H05','W35','W42'):frac=.25
  minus,plus=mass*frac,mass*frac
  if k=='T14':minus,plus=mass*.09,mass*.12
  if k=='E01':minus,plus=120.,150.
  if k=='X01':minus,plus=100.,150.
  if k=='E07':minus,plus=15.,25.
  if k in ('S11','T11'):minus=plus=0.
  data.append([k,len(rows),*[round(x,4)for x in [mass,minus,plus,mass-minus,mass+plus]],'同家族完全相关，族间独立三角分布'])
  if plus:
   samples+=rng.triangular(mass-minus,mass,mass+plus,len(samples))
   joint+=mass+rng.triangular(-min(minus,0.025*mass),0,min(plus,0.025*mass),len(joint))
  else:samples+=mass;joint+=mass
  low+=mass-minus;high+=mass+plus;nom+=mass
 assert abs(nom-read('balance.json')['total'][0]*1000)<.0001
 save('mass-groups.csv',[data[0],*sorted(data[1:],key=lambda a:-a[4])])
 mass=[['情景','数量','名义kg','绝对低kg','绝对高kg','P05kg','P50kg','P95kg','超12.5样本','超14样本','单位']]
 for n,x,l,h in [('当前家族带宽',samples,low,high),('各族限制在±2.5%以内',joint,nom*.975,nom*1.025),('当前另带150g',samples+150,low+150,high+150)]:
  mass.append([n,len(x),*[round(v/1000,5)for v in [nom+(150 if n.endswith('150g')else 0),l,h,*np.percentile(x,[5,50,95])]],int((x>12500).sum()),int((x>14000).sum()),'情景灵敏度，非良率'])
 save('mass-study.csv',mass)
 print('Mass',mass[1])
 caps=[['称重分组','名义g','建议上限g','剩余g','范围']]
 ids=set()
 for name,rule in [('电池',lambda k:k=='E01'),('总线束与紧固预留',lambda k:k.startswith('X')),('履带两套',lambda k:k in ('T08','T14')),('头部器件',lambda k:k in ('H05','H06','H07','H08','H11')),('电气总成',lambda k:k.startswith('E')),('电机与制动',lambda k:k in ('T07','S08','W05','G10','B02')),('剩余机械',lambda k:True)]:
  subset=[r for r in W if r['实例'] not in ids and rule(r['实例'].split('-')[0])]
  ids.update(r['实例'] for r in subset)
  value=sum(float(r['kg'])*1000 for r in subset)
  cap=math.ceil(1.009*value)
  caps.append([name,round(value,3),cap,round(cap-value,3),' '.join(sorted(set(r['实例'].split('-')[0] for r in subset)))])
 assert len(ids)==len(W) and sum(r[2] for r in caps[1:])<=12500
 save('weigh-in.csv',caps)
 # Allocate the reserve explicitly. X01 and X02 are already included.
 reserves=[['汇总项','用途','数量','预算单重g','计入g','说明']]
 def split(code,lines):
  for label,n,g,why in lines:reserves.append([code,label,n,g,round(n*g,3),why])
  actual=sum(float(r['kg'])*1000 for r in W if r['实例'].split('-')[0]==code)
  assert abs(sum(n*g for _,n,g,_ in lines)-actual)<.01,code
 split('X01',[('双主触点与底座',2,39,'宏发单体约32.3g，另留底座'),('急停、预充、低流锁存与总路保险',1,95,'需称重与安装支架'),('固定动力及信号线束',1,135,'按截面与实际回路长度再核'),('固定端插接件、护套、线夹',1,60,'不含各板已列端座'),('补充紧固、垫圈与镶件',1,90,'不重复计F01～F08杆部'),('传感、支架、隔振和胶',1,92,'含两只前后测距与IMU，需分拆复核')])
 split('X02',[('腕部柔性尾线、锚头、调垫及应变释放',2,22,'每臂一套，未计入W36的独立绳端')])
 split('E03',[('DRI0041',4,32,'国内商品页'),('本地TVS与短线、绝缘',4,4,'按驱动端计'),('支架、罩与固定',1,48,'预估')])
 split('E07',[('120×76双面铜与基材',1,30,'2oz预计，不按满板铜'),('直插件及功率器件',1,34,'电解、二极管、驱动、管、保险与阻容'),('端子与安装、导热及固定',1,41,'按6个连接器预留，需样件称重')])
 split('E08',[('RX24 50W',2,26,'奥创资料图A'),('固定及导热辅料',2,3,'预估')])
 split('H05',[('双轴反馈舵机',2,65,'含连接盘，待核'),('头壳、相机板与连接件',1,140,'摄像头镜组另列H08')])
 split('H06',[('面窗、离线语音、音频',1,67,'表情光条另列H07')])
 save('reserve.csv',reserves)
if __name__=='__main__':write()

