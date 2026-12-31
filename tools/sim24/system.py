"""Tie the three review boards, module loads and the fault model to terminal numbers."""
from balance import *
from life import table
from collections import Counter
from itertools import product
from math import pi,sqrt,exp
import shutil,hashlib
def inherited():
 root23=root/'docs/SIM23'
 evidence=[['设计','前代文件','本版文件','原文件SHA256','铜路与孔位']]
 for source,dest,old,new in [('pcb','control','XL22','XL22'),('power','dist','XP23','XP24')]:
  d=out/dest;d.mkdir(exist_ok=True)
  for p in sorted((root23/source).glob('*')):
   if p.suffix not in ('.kicad_pcb','.kicad_sch','.svg','.csv','.json','.GTL','.GBL','.GTO','.GTS','.GBS','.GKO','.drl'):continue
   if p.stem in ['loss','faults']:continue
   file=d/p.name.replace(old,new)
   raw=p.read_bytes()
   if old!=new:
    raw=raw.replace(old.encode(),new.encode()).replace(b'xp23',b'xp24').replace(b'SIM 23',b'SIM 24')
    for a,b in [(b'5A DC axial P20 TBD',b'0251005.NAT1L 5A P20'),(b'3A DC axial P20 TBD',b'0251003.NRT1L 3A P20'),(b'TP1.5KE16A K1 A2',b'1.5KE16A K1 A2')]:
     raw=raw.replace(a,b).replace(a.replace(b' ',b'_'),b.replace(b' ',b'_'))
   file.write_bytes(raw)
   evidence.append([new,source+'/'+p.name,dest+'/'+file.name,hashlib.sha256(p.read_bytes()).hexdigest(),'沿用'])
  z=json.loads((d/'board.json').read_text('utf8'))
  oldb=json.loads((root23/source/'board.json').read_text('utf8'))
  for k in ('pads','vias','tracks'):assert z[k]==oldb[k]
 save('inheritance.csv',evidence)
def harness():
 rows=[['总成','接口','脚号','网名','远端','线芯截面mm²','长度预算mm','工艺']]
 def mate(asm,port,n,other,wire,L,notes):
  dic={(r['ref'],r['pin']):r['net'] for r in table(('power'if asm=='XR24'else 'dist')+'/pins')}
  assert len(other)==len(n)==len(wire)
  for i,(v,w,a) in enumerate(zip(n,other,wire),1):
   assert dic[port,str(i)]==v,(asm,port,i,v,dic[port,str(i)])
   rows.append([asm,port,i,v,w,a,L,notes])
 mate('XP24','J1',['K1_OUT','PGND'],['STAR+','STAR–'],[2.5]*2,160,'主馈线。2.5平方能否入端子及持续电流必须查实')
 for i,(net,dev,A,L) in enumerate([('D1_TRACK','DRV1',.75,170),('D2_ARM','DRV2',.75,190),('D34_TOOL','DRV3/4 分线',.75,225),('AUX_BRAKE','E10',.75,174)],2):
  mate('XP24','J'+str(i),[net,'PGND'],[dev+' +',dev+' –'],[A,A],L,'前三路各驱动输入紧贴端子跨接单向TVS，阴极朝+，共4只。末路为闸控制。')
 for i,c in enumerate('AB'):
  mate('XR24','J'+str(1+3*i),['K1_'+c,'G_'+c],['STAR+','STAR–'],[1.5]*2,144,'独立成对绞合，星点位于K1后、XP24分支保险丝之前')
  mate('XR24','J'+str(2+3*i),['FUSED_'+c,'DRAIN_'+c],['E08-'+c+' 1','E08-'+c+' 2'],[1.0]*2,[223,298][i],'短环路。电阻浮置，DRAIN严禁接车壳或地')
  mate('XR24','J'+str(3+3*i),[x+'_'+c for x in ['AUX','G','PG_RAW','ACT']],['Faux'+c,'末端信号参考','门限板PG'+c,'门限板ACT'+c],[.22,.22,.14,.14],255,'诊断仅进高阻缓冲，外接失效低下拉。严禁直接作安全许可或与另一支路串接')
 for asm,path in [('XR24','power'),('XP24','dist')]:
  expected={(r['ref'],int(r['pin']))for r in table(path+'/pins') if r['ref'].startswith('J')}
  actual={(r[1],r[2])for r in rows if r[0]==asm}
  assert actual==expected and len(actual)==sum(r[0]==asm for r in rows)
 save('terminals.csv',rows)
 raw=[['出线','起点','终点','设计截面mm²','检查重点'],
      ['P1','成品电池正','主熔断F0 → 开关 → K0 → K1 → STAR+','2.5候选','主线过流、反接、上电冲击、触点焊死和接地绝缘'],
      ['P2','电池负','STAR–','2.5候选','禁借用底板，电气回流与测量参考分开'],
      ['P3','F0后','FauxA/B → XR24 各自AUX','0.22各','一路一熔，逻辑供电不允许反送电机'],
      ['P4','K0后','Kp → 10Ω 25W预充 → STAR+','0.5候选','绕K1但不绕K0。动力禁止，监测压差与超时。合K1后检查Kp退开'],
      ['P5','急停双常闭与两只热触点','双路许可锁存 → K0/K1 与驱动禁止端','0.22候选','温控仅断开低流许可。软件不得强制恢复。人工复位前确认母线和回读'],
      ['P6','双路存在与支路电流','PG/ACT与实际电流比较 → 硬件锁存','0.14候选','命令与电流不符、支路隔离或母线异常则锁停'],
      ['P7','E10','左右REB18独立回路','0.5各','先托载、后松闸。失电抱闸。节能控制和去磁回读未锁定'],
      ['P8','E04','控制和舵机独立稳压','待核','逻辑可保留日志，舵机随动力许可切断'],
      ['P9','E03四板','驱动器每块正负端并1.5KE16A','短线','避免支路开断造成孤岛。不能依赖TVS吸收反复制动能量'],
      ['P10','STAR+','3.9kΩ ×2 独立并接至 STAR–','0.22各','断电泄放，放电时间仅作预估。两路母线确认低于 1 V 前不复位，不据时间判断可检修'],
      ['P11','主回路触点前后','双通道隔离诊断 → 锁存','待核','供电、K0后、STAR、Kp状态和熔丝连续性独立回读。辅助触点与电压测量须能发现粘连'],
      ['P12','W35退爪控制','双侧回读 → 硬件锁停','待核','释放力与保持功耗待实件核验。急停必须直接切断释放能量，不能靠MCU软件计时']]
 save('offboard.csv',raw)
 # PTH copper resistance screen. Trace lengths include thermal and bridge allowance.
 loss=[['路径','峰值A','铜厚μm','截面长宽mm','板损耗W','线环长度mm','线芯mm²','线损W','总压降V']]
 for cable,L,I in [('A',223,7.8),('B',298,7.8)]:
  for th in (35,70):
   copper=.021*(24/3.2+8/2.2+54/4.8+18/2.6)/th
   wire=.021*2*(L/1000+(.144/1.5))
   loss.append([cable,I,th,'24/3.2+8/2.2+54/4.8+18/2.6',round(I*I*copper,3),2*L,1,round(I*I*wire,3),round(I*(copper+wire),3)])
 save('copper.csv',loss)
def audit():
 # Net values are read from the serialized PCBs. KiUtils round-trip: pin labels versus pads.
 import sys
 sys.path.insert(0,str(root/'tmp/parser23'))
 from kiutils.schematic import Schematic
 from kiutils.board import Board
 rows=[['板','位号数','信号脚','网络','导线段','过孔','原理图一致','最小异网mm','板边mm','检查限度']]
 for folder,code in [('control','XL22'),('dist','XP24'),('power','XR24')]:
  d=out/folder
  meta=json.loads((d/'check.json').read_text('utf8'))
  sch=Schematic().from_file(str(d/(code+'.kicad_sch')))
  brd=Board().from_file(str(d/(code+'.kicad_pcb')))
  at=lambda p:(round(p.X,3),round(p.Y,3))
  labels={at(v.position):v.text.strip('"') for v in sch.labels}
  nc={at(v.position)for v in sch.noConnects}
  pins={}
  for f in brd.footprints:
   ref=next(t.text for t in f.graphicItems if t.type=='reference').strip('"')
   if not ref.startswith('H'):
    for p in f.pads:pins[ref,str(p.number).strip('"')]=p.net.name.strip('"')
  if (d/'net-alias.csv').exists():
   mapping={t[1]:t[0]for t in list(csv.reader((d/'net-alias.csv').open(encoding='utf-8-sig')))[1:]}
   pins={k:mapping.get(v,v)for k,v in pins.items()}
  count=len(pins)
  typed=flags=0
  for a in sch.schematicSymbols:
   ref=a.properties[0].value.strip(chr(34))
   if ref.startswith('#FLG'):
    assert at(a.position)in labels and labels[at(a.position)]in ('VDD_A','VDD_B','D1_TRACK','D2_ARM','D34_TOOL','AUX_BRAKE')
    flags+=1
    continue
   z=next(l for l in sch.libSymbols if l.entryName==ref)
   for p in z.units[-1].pins:
    pt=round(a.position.X+p.position.X,3),round(a.position.Y-p.position.Y,3)
    name=pins.pop((ref,p.number.strip('"')))
    if p.electricalType=='no_connect':
     assert name.startswith('NC_')and pt not in labels and pt not in nc
     typed+=1
    else:assert pt in nc if name.startswith('NC_')else labels[pt]==name,(ref,p.number,name)
  assert not pins and len(labels)+len(nc)+typed-flags==count
  assert count==meta['pads'] and not meta['shorts'] and not meta['opens']
  rows.append([code,meta['parts'],count,meta['nets'],meta['tracks'],meta['vias'],'一致',meta['clearance'],meta['edge'],'几何与连网脚本核对。原生检查另见 kicad.csv。未做板厂DFM及实载验证'])
 save('board-review.csv',rows)
 print('board labels',sum(r[2] for r in rows[1:]))
if __name__=='__main__':inherited();harness();audit()
