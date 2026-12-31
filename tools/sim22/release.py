"""Build SIM22 read-only lab data and export the cost & assembly review tables."""
from balance import *
def rows(n,path=out):
 with (path/(n+'.csv')).open(encoding='utf-8-sig')as f:return list(csv.reader(f))
old=root/'docs/SIM21'
budget=[['模块','图号','方案','数量','D21目标元','D22目标元','差额元','偏高元','依据']]
updates={
 'CTRL':(86,180,'双层直插主板，外围模块分立，需报价'),
 'IO':(58,110,'逻辑器件与八路缓冲，含阻容'),
 '保护':(165,300,'保持许可反馈与看门狗，保护定值待核'),
 'P01–06/P08':(195,410,'2 mm 料同板排版，保留3 mm 主板'),
 'P07/P12':(80,165,'柱料共用钻模，端面自加工'),
 'T01–03':(190,435,'60 mm 共宽轮坯同批车削'),
 'T04–13':(100,220,'同规格轴隔套合单'),
 'A/S':(70,155,'左右共图叠切，自行修边'),
 'S11':(120,265,'常闭输出保持与助力组件，待试制'),
 'W':(98,230,'增设机械止退与缓冲'),
 'G':(99,210,'两侧导杆同批配作'),
 'H/C':(118,310,'检修盖共用打印工装，自有设备'),
 'C05':(68,148,'高静压风扇与绝缘热扩散板，需实测'),
 'J':(129,245,'XH 端子与线束按批压接，人工自理'),
 'F':(50,115,'减少分包余料')
}
for stage,k,name,n,price,hi,base,upper,note in rows('budget',old)[1:]:
 unit,stress,why=updates.get(k,(int(price),int(hi),note))
 total=unit*int(n)
 budget.append([stage,k,name,int(n),int(base),total,total-int(base),stress*int(n),why])
save('budget.csv',budget)
print('target, high',sum(r[5]for r in budget[1:]),sum(r[7]for r in budget[1:]))
power=[['支路','端子1','端子2','执行器端接口','截面mm2','单程mm','用途']]
for i,l in enumerate([759,538,285,310,385,385,822,822]):
 power.append(['M'+str(i),'D%d.p%d'%(i//2+1,3+2*(i%2)),'D%d.p%d'%(i//2+1,4+2*(i%2)),'VHR-2N / B2P-VH 转接板',.5 if i<4 else .3,l,['左履带','右履带','左肩','右肩','左腕','右腕','左夹爪','右夹爪'][i]])
save('power.csv',power)
fit=[['接口','名义值','变化或最差量','判断']]
for i in (-1,1):
 for j in (-1,1):
  X,Y=-75+i*42,j*71
  assert [X,Y,3.4] in read('spec.json')['parts']['P05']['holes']
  fit.append(['H'+str({(-1,-1):1,(1,-1):2,(-1,1):3,(1,1):4}[i,j]),f'P05 ({X} / {Y}) mm','3.4孔与M3单侧名义余量0.2mm','坐标相符，双侧各±0.10时需配钻复核'])
fit+=[['E02–E03','12 mm','X向边界 -28 至 -17 共11mm','仅包络净距，连接器上出线'],['E02下方','10 mm','P05上表面189 到 E02下界199','绝缘支柱预留'],['肩部保持','45×22 mm','盒内结构未展开','常闭制动体积待核'],['轮系','Z105 / Z209','末支重轮退20，导轮中心上移3','履带节距与张力待核']]
fit[5][1]='11 mm'
save('fit.csv',fit)
k=['energy','history','usage','track','budget','thermal','brake','wrist','faults','fit','harness','power','FE']
data={key:rows(key)for key in k}
data['orders']=[rows('run0')[0]+['组别']]+[r+[str(i)]for i in range(4)for r in rows('run'+str(i))[1:]]
if (out/'run2_review.csv').exists():data['review']=rows('run2_review')
data['plug']=rows('pcb/plug');data['pcb']=read('pcb/board.json');data['check']=read('pcb/check.json')
data['mass']=read('balance.json')['total']
save('orders.csv',data['orders'])
js('data',data)
print('orders',len(data['orders'])-1,'cumulative s',sum(float(r[3])for r in data['orders'][1:]),'ok',sum(r[10].startswith('配送完成')for r in data['orders'][1:]))
