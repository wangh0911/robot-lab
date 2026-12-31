"""Internal W35-C alternative in the W35 box. Local Z=0 at forward face, 18 at back.
W38-C is included exactly once here, separately costed in whole-unit bookkeeping.
Spring and turns are swept envelopes. Adhesive and fastener design is unqualified."""
from design import section,box,cyl,cut,move,volume,bounds,intersection,mesh,export
from design import BRep_Builder,TopoDS_Compound,BRepAlgoAPI_Fuse
from balance import *
from math import pi
from magnet import Layout
from OCP.BRepFilletAPI import BRepFilletAPI_MakeFillet
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_EDGE
from OCP.TopoDS import TopoDS
def rounded_pawl(edge):
 s=section(edge,2.8)
 fillet=BRepFilletAPI_MakeFillet(s)
 it=TopExp_Explorer(s,TopAbs_EDGE)
 added=[]
 while it.More():
  edge=TopoDS.Edge(it.Current())
  a,b,c,d,e,f=bounds(edge)
  if abs(a+2.4)<1e-4 and abs(abs(b)-.23)<1e-4 and f-c>2.79 and not any(x.IsSame(edge) for x in added):
   added.append(edge)
   fillet.Add(.15,edge)
  it.Next()
 assert len(added)==2
 fillet.Build()
 assert fillet.IsDone()
 return fillet.Shape()

def tube(R,r,z,Z):
 return cut(cyl(2*R,Z-z,z=(z+Z)/2),cyl(2*r,Z-z+2,z=(z+Z)/2))
def assemble(stroke):
 parts=[]
 def add(code,name,s,material,method,grams=None,group=0):
  rho={'钢':7.85,'纯铁':7.85,'铝':2.70,'铜合金':8.8,'PA-CF':1.23,'PEEK':1.3}
  m=volume(s)*rho[material]/1000 if grams is None else grams
  parts.append((code,name,s,material,method,m,group))
 c=Layout()
 # Carrier and removable guide bushing. Guide bore controls the working gap, not W35's nominal reserved tunnel.
 base=box(18,16,4.9,0,0,2.45)
 for y in [-5,5]:base=cut(base,move(cyl(2.10,7),(6,y,1.5),'x')[0])
 base=cut(base,box(3.84,4.94,6,5,0,2.5))
 # Two wings at y=0 wrap the outside cylinder, two external bonded arcs. Relief leaves W38-C free.
 for side in [-1,1]:
  wing=box(2.05,5.8,11.5,side*7.975,0,10.55)
  wing=cut(wing,cyl(15.60,10,z=11.98))
  base=BRepAlgoAPI_Fuse(base,wing).Shape()
 base=cut(base,box(13.8,8.6,2.5,0,0,6.22))
 # Passage for two winding tails through the return sleeve and carrier.
 wire=box(3.5,1.35,.92,-8.1,0,9.42)
 base=cut(base,wire)
 add('C01','导座及侧翼',base,'PA-CF','固定，螺孔中心距10，侧翼胶层假设0.05')
 liner=cut(box(3.8,4.90,4.86,5,0,2.45),box(2.86,4.022,6,5,0,2.45))
 add('C02','可换导向衬套',liner,'铜合金','分组选配内孔，防松与防串动需验证')
 x,X,z,Z=c.coil
 add('C03','外磁轭',cut(tube(c.outer,c.outer-c.wall,7,18-c.cap),wire),'纯铁','外圆15.5，开线口影响另核')
 add('C04','前导磁环',tube(c.outer-c.wall,c.p+c.radial,7,7+c.ledge),'纯铁','压装工艺和径向缝隙待核')
 add('C05','固定磁芯',tube(c.p,c.bore,7+c.tip,18-c.cap),'纯铁','中心孔3.2，选配')
 add('C06','后端盖',tube(c.outer,c.bore,18-c.cap,18),'纯铁','磁路连接，固定方式未冻结')
 turn=408;wireVol=turn*c.circumference*pi*.1**2
 add('C07','绕组包络',tube(X,x,7+z,7+Z),'漆包铜','13层交错408匝，按裸铜估重，另留绝缘引线',wireVol*8.96/1000)
 add('C08','隔磁挡片',tube(3.68,1.66,7+c.tip-c.rem,7+c.tip),'PEEK','防残磁，标称0.105，实测压缩与冲击')
 add('C09','弹簧堵头',cyl(3.16,1.20,z=17.4),'铝','止退、防松与绝缘待核')
 add('C10','移动衔铁',tube(c.p,c.bore,5.72+stroke,9.22+stroke),'纯铁','运动件，退磁延迟须实测',group=1)
 cross=BRepAlgoAPI_Fuse(cyl(7.4,.72,z=5.36+stroke),box(4.05,3.22,.72,4.375,0,5.36+stroke)).Shape()
 add('C11','偏置连接桥',cross,'铝','最大偏距5，粘接及二次限位未冻结',group=1)
 add('C12','导向压簧包络',tube(1.40,1,5.72+stroke,16.8),'弹簧钢','0.40丝径，中径2.4，17有效圈，19总圈',.00785*19*pi*2.4*pi*.2**2,2)
 add('C14','止动调整环',tube(2.95,1.65,4.90,5.00),'钢','标称0.10，测行程后选配，避免弹簧将锁舌继续前推')
 edge=[[-3.3,-.23],[-2.4,-.23],[-1.35,-2],[3.3,-2],[3.3,2],[-1.35,2],[-2.4,.23],[-3.3,.23]]
 add('W38-C','窄鼻锁舌',move(rounded_pawl(edge),(5,0,1.7+stroke),'x')[0],'钢','40Cr，鼻宽0.46，肩根R0.15，须与衬套配组，原W38对照保留',group=1)
 return parts
def review():
 folder=out/'W35-C';folder.mkdir(exist_ok=True)
 checks=[['退爪mm','件数','组合数','干涉数','最大相交mm3','包络外部件','前伸mm','最小弹簧包络长mm']]
 items=[['代号','部件','材质','运动','名义重g','包络体积mm3','说明']]
 draw=[]
 for idx in range(12):
  p=assemble(idx/10);v=0;bad=[];outside=[]
  for i,(code,name,s,material,method,grams,group)in enumerate(p):
   b=bounds(s)
   if b[0]<-9.001 or b[1]<-8.001 or b[2]<-.001 and code!='W38-C' or b[3]>9.001 or b[4]>8.001 or b[5]>18.001:outside.append(code)
   for q in p[:i]:
    dv=intersection(s,q[2]);v=max(v,dv)
    if dv>.0001:bad.append([code,q[0],dv])
   if idx==0:
    items.append([code,name,material,['固定','平移','压缩'][group],round(grams,6),round(volume(s),5),method])
    export(folder/(code+'.step'),s,1)
    data=mesh(s)
    sliced=mesh(cut(s,box(21,10,24,0,5,9))) if code in ('C01','C02','C03','C04','C05','C06','C07','C08','C09','C10','C11','C14') else None
    assert len(data['pos'])>8 and len(data['idx'])>0
    draw.append(dict(code=code,name=name,group=group,xyz=data['pos'],idx=data['idx'],half=sliced,material=material))
  if idx in (0,11):
   assembly=TopoDS_Compound();builder=BRep_Builder();builder.MakeCompound(assembly)
   for e in p:builder.Add(assembly,e[2])
   export(folder/('W35-C-'+('in'if idx==0 else 'out')+'.step'),assembly,len(p))
  checks.append([idx/10,len(p),len(p)*(len(p)-1)//2,len(bad),round(v,8),'/'.join(outside),round(-bounds(p[-1][2])[2],4),round(11.08-idx/10,4)])
  assert not bad and not outside,(idx,bad,outside)
 # 0.52 g allowance for winding insulation, two tails and bonds added explicitly.
 items.append(['C13','绝缘与导线、零散粘接','预留','固定',.52,0,'未绘制，需称重和绝缘复核'])
 active=sum(r[4]for r in items[1:]if r[3]=='平移')+next(r[4]for r in items[1:]if r[0]=='C12')/3
 boxMass=sum(r[4]for r in items[1:]if r[0]!='W38-C')
 print('W35-C mass g',boxMass,'active incl 1/3 spring',active,flush=True)
 save('W35-C/components.csv',items);save('W35-C/assembly.csv',checks)
 js('cartridge',draw)
if __name__=='__main__':review()
