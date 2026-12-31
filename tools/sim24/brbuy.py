"""China-channel candidates and conditional procurement accounting.
List prices are snapshots. No ordering, supplier contact or stock guarantee."""
from decimal import Decimal as D,ROUND_HALF_UP
from brgate import read,write
from math import ceil
def money(x):return str(x.quantize(D('.01'),rounding=ROUND_HALF_UP))
def build():
    z=[]
    def add(code,ref,name,n,origin,where,url,note,unit='',pack=1,kind='询价'):
        assert url.startswith('https://')
        whole=D(unit) if unit else None
        cash=money(whole*ceil(n/pack)) if whole else ''
        use=money(whole*n/pack) if whole else ''
        z.append([code,ref,name,n,origin,where,kind,unit,pack if whole else '',use,cash,url,note])
    ca='https://www.caloc.cn/'
    eu='https://www.ehsy.com/'
    HR=ca+'product/B01/03/001/6901-2RS.html'
    add('A01','S03','HRB 61901-2RS1',4,'国产优先','高可智选 · 华东',HR,'12×24×6，双接触密封，须核 P0、CN、热配合、外环止口及四只拆零。','2.12',1,'页面参考')
    add('A02','S03','NTN 6901LLU',4,'国外品牌','高可智选 · 华东',HR,'等尺寸备选。渠道页不证明批次产地，须核后缀、游隙、密封及装轴后游隙。','11.60',1,'替代参考')
    add('A03','S03','HRB 61901-2RS1 价格页',4,'国产优先','高可比价',ca+'price/HRB-61901-2RS1','同渠道第二展示价，仅看价差，不重复计。','2.54',1,'比价')
    add('A04','S03','NTN 6901LLU 价格页',4,'国外品牌','高可比价',ca+'price/HRB-61901-2RS1','同渠道第二展示价，不能替代独立报价。','13.92',1,'比价')
    add('A05','S03','KOYO 6901RDC4',4,'国外品牌','高可智选',HR,'单侧与 C4 不能等同双面 CN。原版 6900 内径也不符。',kind='排除')
    add('A06','B03 / S14','GKRW 688-2RS',8,'国内渠道','高可智选',ca+'product/B01/01/001/688-2RS.html','8×16×5 双接触密封。列表价格按单只折算，拆零与实重另核。','2.50',1,'页面参考')
    add('A07','B03 / S14','GKRW 688-2RS 包装情景',8,'国内渠道','高可比价',ca+'price/GKRW-688-2RS','按 50 只包装、3 元每只测算。与 A06 二选一，最小包装不等同最终起订量。','150',50,'包装对照')
    add('A08','RC1','奥峰 MWV909 · GB 894.1 A型 Φ12',12,'国内渠道','西域',eu+'category-51216','304，厚 1。12 道槽用实环包络。核槽径、厚度、耳位、钳口、轴向力、退卸及批次。','27.45',200,'整包')
    add('A09','BRM','鹏驰 EG MWV320 · DIN 912 M3×18',6,'国产优先','西域',eu+'product-MWV320','12.9 级全牙，B01 底孔 2.5，核 40LE 原厂图、有效啮合及端头。','15.79',100,'整包')
    add('A10','RM2','鹏驰 EG MWV295 · DIN 912 M2×6',12,'国产优先','西域',eu+'product-MWV295','12.9 级，核铝座薄壁螺纹及防松，头部按外包络。','24.09',100,'整包')
    add('A11','RS3','鹏驰 EG MWV344 · DIN 912 M4×55',4,'国产优先','西域',eu+'category-50933?f=%7B%22brandId%22%3A%5B%228310%22%5D%7D&p=5','暂代四根 F04。核头径、螺纹长、抱紧面、叠厚和锁紧段。','96.79',100,'整包')
    add('A12','RS4','DIN 985 M4×0.7 304',4,'国内渠道','紧固件平台','https://www.finesz.com/detail.php?id=253762','仅规格线索。须核配副强度、有效牙数、螺纹咬死、尼龙圈温限和螺尾外露。')
    add('A13','K08','RS PRO 270-552 · 3×12',6,'国外品牌','欧时中国','https://www.rsonline.cn/web/p/dowel-pins/0270552','25 只含税包价，C58–63。3×12 只是毛坯，须配磨到 2.998×11.80，检查硬度、倒角与圆度。','63.22',25,'备选毛坯')
    add('A14','K08','GB 119 系列定制配磨销',6,'国产优先','深圳法士威','https://www.fsw2019.com/pr.jsp?g=358&mid=525','核淬硬牌号、磨后公差、表面硬度和试样。目录不能证明能达到微米级配组。')
    add('A15','D02 / D03','TOK TD62R1-300 / TD62L1-300',2,'国外品牌','上海拓阔 / 深圳拓基','https://tok-inc.com/cn/about/index.html','左右各一，按实际放绳方向确认顺逆。国内销售入口，未获型号库存、报价与力平台证据。')
    add('A16','D02 / D03','TD62 15 齿型 · 原厂条件',2,'技术资料','TOK 原厂','https://tok-inc.com/en/products/TD62.pdf','30±9 mN·m @30 rpm，含齿轮约 15 g，径向 13.4 N。需自定义曲线和温度、冲击、耐久复验。',kind='仅资料')
    add('A17','D03','DA12D-B301',2,'国产优先','温州吉姆','https://www.dream-auto.cn/Productd/38.html','300 gf·cm @20 rpm，双向。不得直接换，询单向低扭矩带限力平台改型。',kind='排除直换')
    add('A18','D03','ACE FRT-G2',2,'国外品牌','ACE 中国','https://www.ace-ace.cn/cn/products/motion-control/rotary-dampers/frt-g2.html','目录上限 50 rpm，双向，不覆盖该设计的单向峰速。',kind='排除')
    add('A19','H05','耐寒 ABS 0.8 mm',1,'国产优先','苏州亨达尔','https://www.szhdecl.com/absbc/naihanABS/1333.html','厚度起点 0.8。外观配色、批量、弯折开裂、胶层及防火性能未定。')
    add('A20','H06','透明 PC 1.2 mm',1,'国内渠道','九正建材网','https://goods.jc001.cn/detail/5321560.html','可查厚度档。需问光学透过率、批次雾度、划伤、切口裂纹和裁切起订。')
    add('A21','RS2','20×6×2 聚氨酯试片',2,'国产优先','聚氨酯加工','https://www.puzp.com.cn/index.html','按实装力位移曲线与压缩永久变形选配，硬度牌号不能代替组合刚度。')
    add('A22','S04-G','11.99×6×139.5 开槽空心肩轴',2,'国内定制','嘉立创 CNC','https://www.jlc-cnc.com/','先审深孔同轴度、偏心、去毛刺、磨削与六道卡槽。加工平台不代表承接。')
    add('A23','S04-G','Ø6 深孔工艺备查',2,'国内定制','德州深孔加工','https://www.dzguanlu.com/','工艺线索，需核长径比、端部漂移与孔壁厚度。',kind='工艺线索')
    add('A24','K01 / K02 / K03','非标键条成组研配',6,'国内定制','米思米中国','https://www.misumi.com.cn/pr/vf/2021/07/pingjian/','K02 高 3.60，K01 长 6.60。现货尺寸不可直接代换。')
    add('A25','B02','瑞迪 REB18 · 40LE',2,'国产优先','成都瑞迪','https://www.reachgroup.cn/ProductList/info.aspx?itemid=217','须取得完整订货代码、最大轴向偏心、扭矩与热衰减、内转子、释放及动态曲线。沿用原预算保留额。')
    add('A26','B02 / B07','40LE 接口资料',2,'技术资料','瑞迪目录','https://www.reachmachinery.com/uploadfiles/2025/03/20250311102527447.pdf#page=6','1.3 Nm 只按静态读数。方孔、深度与角部限径为待核假设。',kind='仅资料')
    add('A27','D01 / D04','M1 12齿变位小轮、支架与D05套筒',2,'国内定制','嘉立创 CNC','https://www.jlc-cnc.com/','按成对跨齿测量、轴距和齿侧隙验收，另核齿根强度和载荷下偏心。')
    add('A28','D08 / D11','Φ1.49×9.5 / 13.8 配磨销',4,'国内定制','深圳法士威','https://www.fsw2019.com/pr.jsp?g=358&mid=525','轴孔同钻、短销端面止退、接触应力与装拆方向开放。')
    add('A29','D06 / D07 / D09 / D10','M2.5×14 与 M3×8 配螺母',8,'国内渠道','西域',eu+'category-50933','每规格 4 套。外径用间隙包络，螺纹伸出、扳手行程和头高未确认，不能据此下单。')
    write('damper/market','索引,部位,型号或条件,用量,渠道分类,复核入口,口径,包或单价元,包装数,按耗元,整购参考元,链接,限制',z)
    return {q[0]:q for q in z}

def costs(z):
    budget={q[0]:q for q in read('budget')}
    B=[sum(D(q[j])for q in budget.values())for j in (7,8,9)]
    assert B[1]==D('8194.40')
    less=[sum(D(budget[n][j])for n in ('25','26'))for j in (7,8,9)]
    assert less[1]==D('88')
    # Delta only. Costs of the original matched components are already in the baseline.
    # No discounts for removed rings, lighter sheet or former hardware.
    est=[
      ('E1','32/33','S04-G 深孔、六槽、压盖与轴套增量',45,128,300,'A22–24，量测工序含在本项，不重复计键坯'),
      ('E2','32','A01 双窗、RS1 座、RS2 垫与备用垫',30,85,220,'A21，两臂合计'),
      ('E3','新增','单向限力阻尼组件两套',80,240,640,'A15，加工平稳放绳的目标曲线，未取得样品价'),
      ('E4','36','小齿轮、支架、两销、轴改造与接合',35,118,310,'A27–29，含未标价的紧固件及复验'),
      ('E5','45/46','ABS、PC 与轴套的薄壳试做差额',0,26,110,'A19–20，原面窗和头壳预算保留'),
      ('E6','8–15','双侧诊断、采样和配线改动预留',28,76,210,'独立回流诊断只作改板预研，未生成正式物料号'),
      ('E7','49','RS4 螺母及肩端补充小料',2,9,28,'含未定规格的螺母，已核整包项另列')]
    write('damper/extras','编号,原项,增量情景,低位元,工作预留元,高位元,假设非报价',est)
    extra=[sum(D(q[j])for q in est) for j in (3,4,5)]
    # 4 added lots only. 49 still funds all original fasteners. K08 stays under 33.
    def use(keys):return sum(D(z[k][9])for k in keys.split())
    def cash(keys):return sum(D(z[k][10])for k in keys.split())
    staples='A08 A09 A10 A11'
    fees=use(staples)
    over=cash(staples)-fees
    avail=D(read('cash')[0][4])
    assert avail==D('244.92')
    alt=read('alternates')[-1]
    scenarios=[]
    for name,choice,pack,importPin,alternate,includeCn,why in [
        ('国内优先按耗','A01',False,False,False,False,'25/26 换为 A01 与 A06，新增整包小件按耗，另加七项增量预留'),
        ('NTN 国内按耗','A02',False,False,False,False,'仅替换四只肩轴承，不假定含税运费包邮'),
        ('国内按整包','A01',True,False,False,False,'688 改用 A07 整包，A08 至 A11 四包，HRB 暂按可拆零'),
        ('国内含起订额','A01',True,False,False,True,'加得捷人民币订单覆盖差额。非用料，不能计入物料单耗'),
        ('NTN 加欧时毛坯','A02',True,True,False,True,'另购 25 销整包作替代试样。原键销加工费保留，未计额外运费'),
        ('替代试配按耗','A01',False,False,True,False,'蓝板与裸膜需重新标定。沿用原替代情景，未扣优惠或宣传价')]:
        base=[D(alt[j])for j in (1,2,3)] if alternate else B
        bearings=use(choice+' A06')
        difference=over+cash('A07')-use('A06') if pack else D(0)
        increment=difference+(cash('A13') if importPin else D(0))+(avail if includeCn else D(0))
        value=[base[i]-less[i]+bearings+fees+extra[i]+increment for i in range(3)]
        scenarios.append([name,*map(money,value),*map(money,[base[1],less[1],bearings,fees,extra[1],difference,increment-difference,value[1]-base[1]]),why])
    write('damper/cost','方案,低位,中位,高位,原中位,扣原轴承,换后单耗,新增紧固单耗,增量中位,整包差,其余现金,较原中位增减元,费用口径',scenarios)
    # Full, machine-readable adjusted budget, with no duplicate link-only catalog lines.
    detail=[]
    for q in budget.values():
        if q[0] in ('25','26'):
            idx='A01' if q[0]=='25'else 'A06'
            t=z[idx]
            detail.append([q[0],q[1],t[1],t[2],t[3],t[9],t[9],t[9],'按页面单耗，拆售待核',idx,t[11]])
        else:
            note={'27':' · 轮缘与轮芯改配钻 Ø3','32':' · 12 mm 开槽轴及双窗改型',
                  '33':' · 改匹配键、K08','36':' · 新增 D 传力接口','45':' · PC 窗',
                  '46':' · 新 ABS 薄壳','49':' · 基线紧固预留'}.get(q[0],'')
            detail.append([*q[:3],q[3]+note,q[4],*q[7:10],q[6],q[5],q[12]])
    for id in staples.split():
        q=z[id];detail.append([id,'3 双臂防坠',q[1],q[2],q[3],q[9],q[9],q[9],'四舍五入摊至本机',q[0],q[11]])
    for code,w,desc,l,b,h,note in est:detail.append([code,'改型增量',w,desc,1,l,b,h,'工程预留',note,''])
    assert [money(sum(D(q[i]) for q in detail))for i in (5,6,7)]==scenarios[0][1:4]
    write('damper/budget','项目,阶段,索引或图号,内容,用量,低位元,中位元,高位元,计价性质,查价或假设,参考页',detail)
    print('D budget',len(detail),scenarios[0],scenarios[3][:4])
if __name__=='__main__':costs(build())

