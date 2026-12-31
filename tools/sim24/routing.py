"""D24-L candidate harness. 20 fixed corridors, 431 mechanical solids incl alternate rear panel,
plus a proposed 1 mm grommet. Cable OD is the full bundle keep-out, not a single wire.
"""
from loom import *
import ezdxf
from balance import js
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
R=lambda x:round(float(x),6)
L=out/'loom'
routes={
 'J01':[6.4,21,[[102,138,46],[102,149,86],[102,247,86],[29,250,86],[29,244,49]]],
 'J02':[3.8,24,[[-78,232,0],[-78,267,0],[0,267,0],[0,463,0]]],
 'J03':[3.2,12,[[45,225,-35],[45,302,-35],[0,302,-35],[0,302,-132]]],
 'J04':[4.6,16,[[86,226,-31],[119,222,-12],[173,218,-31]]],
 'J05':[4.6,16,[[-11,233,-62],[-132,235,-62],[-134,218,-31],[-173,218,-31]]],
 'J06':[4.6,16,[[-10,229,12],[-54,237,86],[-102,235,86],[-102,144,86],[-102,144,-130],[-60,144,-130],[-60,93,-130],[-60,92,-145]]],
 'J07':[4.6,16,[[104,213,-28],[104,146,-28],[104,146,-130],[65,146,-130],[65,91,-132]]],
 'J08':[6.4,21,[[4,244,45],[-21,245,45],[-21,245,-34]]],
 'J09':[5.2,18,[[-87,286,-37],[-87,286,57],[-46,286,57],[-46,286,97]]],
 'J10':[5.2,18,[[-50,293,-54],[-50,293,28],[38,293,28],[38,293,98]]],
 'J11':[5.9,42,[[73,282,-69],[80,308,-58],[94,323,-23]]],
 'J12':[5.9,42,[[30,287,-59],[0,291,-50],[-92,321,-22]]],
 'J13':[2.8,13,[[-96,232,-78],[-96,238,-121],[-96,365,-121],[-96,365,-198],[0,365,-198],[0,622,-198],[0,622,-32]]],
 'J14':[2.8,12,[[-41,232,-10],[101,236,-10],[132,218,-40],[173,218,-42]]],
 'J15':[2.8,12,[[-90,234,-15],[-119,233,-16],[-140,218,-18],[-173,218,-19]]],
 'J16':[2.8,12,[[-54,220,72],[-54,182,79],[-54,145,79],[-54,145,-124],[-50,92,-124],[-50,92,-144]]],
 'J17':[2.8,12,[[-43,220,72],[-43,182,79],[-43,155,79],[-43,155,-136],[51,155,-136],[51,92,-136]]],
 'J18':[6.4,21,[[4,245,67],[-32,245,67],[-32,245,-42]]],
 'J19':[3.8,24,[[-82,245,-69],[-82,232,-19]]],
 'J20':[3.8,24,[[-52,245,-69],[-52,232,-19]]]
}
labels=['电池到配电区','头部信号固定段','排风供电','左肩动力','右肩动力','右履带动力','左履带动力','A路星点到回灌板','泄放一','泄放二','左制动','右制动','雷达到主控','左肩编码','右肩编码','右履带编码','左履带编码','B路星点到回灌板','A路诊断与辅助','B路诊断与辅助']
# supply key, core count, conductor section, max/nominal single OD, Ω/km @20 C, g/m complete cable if stated
models={
 'TX25':('天信 FLRY-B 2.50',2,2.5,3,7.6,0),'TX15':('天信 FLRY-B 1.50',2,1.5,2.4,12.7,0),
 'TX10':('天信 FLRY-B 1.00',2,1,2.1,18.5,0),'TX35':('天信 FLRY-B 0.35',2,.35,1.4,54.4,0),
 'JH28':('佳慧 UL1061 28 AWG',4,7*pi*.127**2/4,.90,239,0),
 'ZL53':('兆龙 ZL5309005',4,.25,3.8,None,25.38),'ZL54':('兆龙 ZL5416031',2,.5,5.9,None,46.54)}
groups='TX25 ZL53 TX35 TX10 TX10 TX10 TX10 TX25 TX15 TX15 ZL54 ZL54 JH28 JH28 JH28 JH28 JH28 TX25 ZL53 ZL53'.split()
def cover(world):
 index=next(i for i,(e,_)in enumerate(world)if e['tag']=='C02-1')
 e,orig=world[index]
 # new local (-96,+68), through 1 mm outer skin. Assembly datum (0,297,-155).
 hole=cyl(16,11,-96,365,-155)
 plate=cut(orig,hole)
 slug=BRepAlgoAPI_Common(orig,hole).Shape()
 b=bounds(slug);z=(b[2]+b[5])/2
 print('port',b,volume(slug),flush=True)
 assert abs(volume(orig)-volume(plate)-pi*64)<1.e-4 and abs(b[5]-b[2]-1)<1.e-4
 # Abstract grommet, 20 flange / 15.8 waist / 12 bore / 1.2 groove opening.
 ring=cut(cyl(20,5,-96,365,z),cyl(12,11,-96,365,z))
 ring=cut(ring,cut(cyl(22,1.2,-96,365,z),cyl(15.8,3,-96,365,z)))
 assert BRepCheck_Analyzer(ring).IsValid()and abs(intersection(ring,plate))<1.e-7
 world[index]=(e,plate);world.append((dict(e,tag='L-G1'),ring))
 return orig,plate,ring
def cutlist():
 rows=[['编号','名称','渠道键','物料','芯数','每芯mm²','束径mm','轴线R','轴线长mm','单根备长mm','铜重g','束重g','依据','20℃回路mΩ','85℃回路mΩ','内弯余量mm','半径依据']]
 for (k,c),code,title in zip(lines().items(),groups,labels):
  desc,n,area,od,ohm,gm=models[code]
  mm=ceil(c['length']*1.15+30);length=mm/1000
  cu=length*n*area*8.96
  mass=gm*length if gm else cu+length*n*(pi*(od/2)**2-area)*1.40
  resistance=2*length*ohm if ohm else None
  # assume a 5D stationary screen per individual conductor for unsheathed leads. Not a part guarantee.
  co=(5 if code!='ZL54' else 6)
  fixed=(od+.2)*co if gm else od*co
  inner=c['r']-1-(c['d']+.2)/2-fixed
  assert inner>=0,(code,inner)
  assert gm or c['d']>=od*(2 if n==2 else sqrt(2)+1)
  rows.append([k,title,code,desc,n,R(area),c['d'],c['r'],R(c['length']),mm,R(cu),R(mass),'目录净重'if gm else '铜和绝缘体积估算',''if ohm is None else R(resistance),''if ohm is None else R(resistance*(1+.00393*65)),R(inner),'目录'if gm else '5D假设，待厂商确认'])
 return rows
def lines():return {k:dict(curve(p,r),d=d,r=r)for k,(d,r,p)in routes.items()}
def generate(quick=False):
 L.mkdir(exist_ok=True)
 cs=lines();world=list(items())
 orig,plate,ring=cover(world)
 q=closest(cs['J13'],[('原盖',orig,bounds(orig),0)])[0][0]-cs['J13']['d']/2
 assert q<0
 states=cases()[:1]if quick else cases()
 bodies,ids=atlas(states,world)
 for s,name in [(plate,'C02-1'),(ring,'L-G1')]:
  # The panel only lost material. Check the added grommet vs every solid, including the new panel.
  if name=='L-G1':
   opts=[v for v in bodies if v[0]!=name];bb=bounds(s)
   for tag,ss,b,_ in opts:
    if any(min(bb[i+3],b[i+3])<max(bb[i],b[i])for i in range(3)):continue
    assert intersection(s,ss)<1.e-6,tag
 detail=[['姿态','肩°','伸腕mm','开口mm','转头°','俯仰°','线','至实体mm','最近件','至线mm','最近线']]
 res=[['线','用途','束径mm','弯曲R','姿态','距实体mm','最近件','距其他线mm','最近线','净距下界mm','结论']]
 seg=[['编号','段','直长或弧长mm','起X','起Y','起Z','终X','终Y','终Z','圆心X','圆心Y','圆心Z','半径mm']]
 keepout=TopoDS_Compound();bb=BRep_Builder();bb.MakeCompound(keepout)
 display=[]
 for (k,c),title in zip(cs.items(),labels):
  g,parts=closest(c,bodies,ids);t=int(np.argmin(g))
  wx,wires=closest(c,lineset(k,cs,5.9));wire=wx[0]-c['d']/2
  solid=g[t]-c['d']/2;guard=min(solid-1.6,wire-2.2)
  res.append([k,title,c['d'],c['r'],len(g),R(solid),parts[t],R(wire),wires[0],R(guard),'余距满足假设'if guard>=1 else '需调整'])
  print(*res[-1],flush=True)
  for ix,state in enumerate(states):detail.append([ix+1,*state,k,R(g[ix]-c['d']/2),parts[ix],R(wire),wires[0]])
  display.append([k,c['d'],c['sample']])
  seg.extend([[k,p[0],R(p[1]),*p[2:]]for p in c['parts']])
  obj=sheath(c,c['d']);bb.Add(keepout,obj)
 rows=cutlist()
 print('grams',sum(r[11]for r in rows[1:]),flush=True)
 if quick:return
 assert min(r[9]for r in res[1:])>=1 and len(detail)==8741
 for name,o,count in [('L20',keepout,20),('G1',ring,1),('C02-L',move(plate,(0,-297,155))[0],1)]:
  s=export(L/(name+'.step'),o,count)
  assert abs(volume(o)-volume(s))<.015
 doc=ezdxf.readfile(out/'parts/C02.dxf');doc.layers.add('L20_16_THROUGH',color=3)
 doc.modelspace().add_circle((-96,68),8,dxfattribs={'layer':'L20_16_THROUGH'})
 doc.saveas(L/'C02-L.dxf')
 assert not ezdxf.readfile(L/'C02-L.dxf').audit().has_errors
 save('loom/L20-pass.csv',res);save('loom/L20-sweep.csv',detail)
 save('loom/L20-segments.csv',seg);save('loom/L20-cut.csv',rows)
 js('loom20',display)
 js('gland',{'panel':mesh(plate),'gland':mesh(ring)})
 # Independent overlay with the cover changed once, the ring and the 20 clearance envelopes.
 # No connectors, branch clips or dynamic loops. Not a manufacturing assembly.
 alt=TopoDS_Compound();ab=BRep_Builder();ab.MakeCompound(alt)
 for _,solid in world:ab.Add(alt,solid)
 ab.Add(alt,keepout)
 loaded=export(L/'XL650-24L.step',alt,452)
 assert abs(volume(loaded)-volume(alt))<.02 and abs(bounds(loaded)[4]-bounds(loaded)[1]-650)<.001
 print('L20 assembly',len(world)+len(cs),flush=True)
if __name__=='__main__':generate('--preview'in sys.argv)
