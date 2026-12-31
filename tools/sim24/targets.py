"""Cost differences for an equivalent complete set. Scenarios are never quotes."""
from decimal import Decimal as D
from itertools import product
from card import table,save

def run():
 kits=table('alternates')[1:]
 laser=next(r for r in table('budget')if r[0]=='39')
 dk=next(r for r in table('vendor-orders')if r[0]=='得捷中国')
 assert D(laser[7])==D(laser[8])==549 and D(dk[6])==D('244.92')
 refs=[['来源','含义','参考元','是否计入主表','网址','要求'],
 ['DFRobot 中国','SEN0547 套件',549,'是',laser[-1],'标题和发货清单不一致，核本体、转接板、线束和波特率'],
 ['烟台塔克电子','D500 / STL-19P 供货线索','','否','https://www.xtark.cn/product/show.php?itemid=69','要求与结构图、首批实发件和通信参数逐项对应'],
 ['优惠信息页','D500 / STL-19P 线索',449,'否','https://www.taouq.com/id-9zNY0mvaFBtODaPjrz3C22ACQt6-NeRBBocnmq2zAnztV/','第三方展示。不能证明现货、交期、型号或成交价格'],
 ['优惠信息页','D500 / LD19P 线索',299,'否','https://www.taouq.com/id-jxJqkbxT0tJ7r5QjRZsBBbuJte-OpRwwaF03ber75NH8/','促销与型号均待核。不得把 LD19、LD19P 和 STL-19P 当成同一实物'],
 ['得捷中国','人民币最低订购金额',dk[3],'仅资金情景',dk[7],'BOM 用料价格和采购现金占用分列，不建议凑单']]
 save('target-sources.csv',refs)
 rows=[['组合','雷达含配套元','新增净额元','低位用料元','中位用料元','低位含起订元','中位含起订元','较原用料增减元','含起订较原用料增减元','套件及净增元','套件及净增加起订元','性质']]
 for group,price,e in product(kits,[549,449,299],[0,40,80,120]):
  low,mid=[D(val)-D(laser[8])+price+e for val in group[1:3]]
  minimum=D(dk[6])
  change=price+e-D(laser[8])
  rows.append([group[0],price,e,low,mid,low+minimum,mid+minimum,change,change+minimum,price+e,price+e+minimum,'低位试算，不构成报价' if price!=549 or e else '沿用原组合'])
 assert rows[-2][3]==D('4997.72') and rows[-2][5]==D('5242.64')
 save('targets.csv',rows)
if __name__=='__main__':run()
