"""A3 sheets and true-size local profiles. Source is the same CAD part manifest."""
from pathlib import Path
import csv,json,math
from collections import Counter
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A3,landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from pypdf import PdfReader
import ezdxf
root=Path(__file__).resolve().parents[2];out=root/'docs/SIM19'
dest=root/'output/pdf';dest.mkdir(exist_ok=True,parents=True)
pdf=dest/'XL650-19-drawings.pdf'
src=json.loads((out/'spec.json').read_text('utf8'))
items={k:p for k,p in src['parts'].items() if p['make']}
qty=Counter(a['id']for a in src['instances'])
pdfmetrics.registerFont(TTFont('Hei','C:/Windows/Fonts/simhei.ttf'))
c=canvas.Canvas(str(pdf),pagesize=landscape(A3))
c.setTitle('小砾 XL650 / SIM 19 · 零件加工评审图册')
ink='#102f3d';teal='#00685e';grey='#516e78';border='#bfd1d2';org='#a74111'
def txt(x,y,v,size=10,color=ink,align='left',width=0):
 v=str(v).replace('Ø','Φ').replace('³','^3').replace('−','-').replace('–','-')
 if width:size=min(size,width*size/max(.001,pdfmetrics.stringWidth(v,'Hei',size)))
 assert size>=7,(v,size)
 c.setFont('Hei',size);c.setFillColor(HexColor(color))
 getattr(c,{'left':'drawString','middle':'drawCentredString','right':'drawRightString'}[align])(x,y,v)
def ln(x,y,u,v,col=grey,l=.6,dash=None):
 c.setLineWidth(l);c.setStrokeColor(HexColor(col));c.setDash(dash or []);c.line(x,y,u,v);c.setDash([])
def rect(x,y,w,h,color=ink,bg=None,l=.8,r=0):
 c.setStrokeColor(HexColor(color));c.setLineWidth(l)
 if bg:c.setFillColor(HexColor(bg))
 c.roundRect(x,y,w,h,r,stroke=1,fill=int(bool(bg)))
def dim(x,y,x2,y2,label):
 c.saveState();c.translate(x,y);c.rotate(math.degrees(math.atan2(y2-y,x2-x)))
 a=math.hypot(y2-y,x2-x);ln(0,0,a,0,teal,.75)
 for z in [0,a]:
  ln(z,-5,z,6,teal);ln(z-3,-3,z+3,3,teal,1)
 txt(a/2,6,label,11,teal,'middle')
 c.restoreState()
def fmt(x):return '0' if x==0 else f'{x:.4f}'.rstrip('0').rstrip('.')
def frame(k,title,i,note):
 rect(24,22,1142,796)
 rect(24,765,1142,53,ink,ink)
 txt(44,783,k,21,'#77e2cb');txt(150,783,title,22,'#ffffff')
 txt(1145,784,'小砾    /    XL–650     +     SIM 19      /      机械设计',13,'#ffffff','right')
 ln(24,108,1166,108)
 for x in [770,990]:ln(x,22,x,108)
 txt(43,83,'设计评审稿   /   仅软件验证   /   不得直接投产',13,org)
 txt(43,59,note,11,ink,width=705)
 txt(43,38,'未注线性 ±0.20 mm，孔中心 ±0.10 mm，普通通孔 +0.10 / 0。特殊配合按专门标注。去毛刺，锐边倒钝。',10,grey,width=705)
 txt(787,79,'版本　D19.1　　单位　mm',12);txt(787,56,'孔坐标以图示面中心为原点',10,grey);txt(787,37,'+U 向右　+V 向上　槽沿 U',10,grey)
 txt(1005,76,'XL650  /  '+k,15,teal);txt(1005,51,'A3　·　按标注读数',10,grey);txt(1005,33,f'{i:02}  /  {len(items)+1:02}',10)
notes={
 'P08':'两端面各 2 × M5，中心 U=±109，厚度居中。底孔 Ø4.2 深 17，拟有效螺纹深 12，攻丝前复核。',
 'A01':'双端 Ø10.05 定位孔 +0.02/0，孔距 288 ±0.05。每端 4 × Ø3.4。对称减重槽，端部不得留尖角。',
 'W01':'腕管四级套合。各级截面外尺寸 ±0.10，壁厚 ±0.05。内外角半径与防脱结构待复核。',
 'G05':'双向导程 2。以轴心为零，轴段 −85 至 −37 左旋，37 至 85 右旋，两端各 9 为支承段。牙型待锁定，STEP 为毛坯。',
 'G03':'Ø8.1 孔为螺母接口包络，需按左右牙各制 2 件，配套牙型与止转结构未冻结。导孔 5.10 至 5.13，孔距 18 ±0.02。',
 'G04':'导杆孔中心距 18 ±0.02，装入后在有效行程内检查两导杆相对偏差不大于 0.02。端部夹紧另行评审。',
 'T03':'轮轴孔 7.10 至 7.15。间隙仅为装入评估，轮毂衬套、润滑与轴向保持待定。',
 'A02':'中心孔 10.02 至 10.04。法兰面与轴线垂直度目标 0.03，夹紧方式待评审。',
 'G06':'导杆工作外径 4.98 至 5.00，匹配滑块导向孔 5.10 至 5.13。检查双导杆平行度及润滑。',
 'S04':'轴承档外径 9.980 至 9.990。肩轴与轮毂采用夹紧连接，止推及锁紧细节待实物接口冻结。',
 'T06':'轮轴直径 6.98 至 7.00。侧板为安装避空，按隔套及端部锁紧定位，紧固件图待复核。',
 'P07':'矩形立柱，外形 18 × 18，壁厚 2。端部需配连接块，接口待复核。',
 'G01':'夹指先与滑块试装。两孔均为通孔，衬垫有效长度 60。不得用夹持力试算值替代驱动实测。',
 'S01':'轴承座名义 Ø22，拟定 22.000 至 22.015。主动轴槽中心调节 ±2.5。电机孔距 21，装配后复测同轴度。',
 'S02':'轴承座拟定 22.000 至 22.015。两板成对定位加工，轴承外圈需另设轴向保持。',
 'G09':'腕底过渡片，连接界面需补工装定位和粘接或紧固工艺评审。',
 'P03':'支重孔 Ø7.5，导轮张紧槽中心行程 8。左右板共用轮廓，装配时按机身前后方向定位。'}
def dxf(k,d,w,h,t):
 doc=ezdxf.new('R2010');doc.units=4
 m=doc.modelspace()
 def path(x,y):
  m.add_lwpolyline([(-x/2,-y/2),(x/2,-y/2),(x/2,y/2),(-x/2,y/2)],close=True)
 def slot(u,v,b,l):
  r=b/2
  if not l:m.add_circle((u,v),r);return
  for s in [-1,1]:m.add_line((u-l/2,v+s*r),(u+l/2,v+s*r))
  m.add_arc((u-l/2,v),r,90,270);m.add_arc((u+l/2,v),r,270,90)
 if d['kind']=='round':
  slot(0,0,w,0)
  if d['size'][1]:slot(0,0,d['size'][1],0)
 else:
  path(w,h)
  if d['kind']=='tube':path(w-2*d['wall'],h-2*d['wall'])
 for x,y,b,*s in d['holes']:slot(x,y,b,s[0]if s else 0)
 f=out/'parts'/(k+'.dxf')
 doc.saveas(f)
 chk=ezdxf.readfile(f)
 assert not chk.audit().has_errors and chk.units==4
frame('00','零件图索引与读图说明',1,'此册不含供应商内部件、齿形和螺纹详图。装配体与单件使用同一编号。尺寸、公差及材料均须复核后放行。')
txt(45,727,'零件与图号',17,teal)
txt(1145,728,'DXF 采用 1∶1 局部端面或板面轮廓，孔位表中 L 为两端圆心距，槽总长为 L + D。',11,grey,'right')
for j,(k,d)in enumerate(items.items()):
 col=j//19;line=j%19;x=46+col*371;y=692-line*29
 ln(x,y-7,x+341,y-7,border)
 txt(x,y,k,12,teal);txt(x+58,y,d['name'],12)
 txt(x+260,y,'× '+str(qty[k]),11);txt(x+334,y,'P'+str(j+2).zfill(2),11,grey,'right')
c.showPage()
for i,(k,d) in enumerate(items.items(),2):
 w,h,t=d['size'];roundstock=d['kind']=='round';bore=h if roundstock else 0
 if roundstock:h=w
 dxf(k,d,w,h,t)
 default='板面加工，孔槽均贯穿。图中数字对应右表。外形及接口按同图号 STEP 复核。'
 if roundstock:default='圆柱端面和轴向视图。端面孔贯穿，未建螺纹、键槽和挡圈，轴向保持方式待评审。'
 if k.startswith('W'):default='套合管截面外尺寸 ±0.10，壁厚 ±0.05。内外角半径与防脱结构待复核。'
 elif d['kind']=='tube':default='矩形空心管，壁厚 '+fmt(d['wall'])+'。按支柱安装位置配对，端部连接与防脱止挡待复核。'
 frame(k,d['name'],i,notes.get(k,default))
 c.bookmarkPage(k);c.addOutlineEntry(k+' '+d['name'],k)
 ln(799,108,799,765)
 txt(46,729,'01  /  '+('轴端面'if roundstock else '主视与孔位'),13,teal)
 txt(766,728,'局部原点 O　·　虚线为中心线或内轮廓',10,grey,'right')
 cx,cy=413,512
 scale=min(596/w,294/h,9)
 a=w*scale;b=h*scale
 def outline(w,h,r=0,fill=None):
  rect(cx-w*scale/2,cy-h*scale/2,w*scale,h*scale,ink,fill,1,r*scale)
 outline(w,h,w/2 if roundstock else 0,'#e7f2f0')
 if bore:outline(bore,bore,bore/2,'#ffffff')
 if d['kind']=='tube':outline(w-2*d['wall'],h-2*d['wall'],0,'#ffffff')
 ln(cx-a/2-18,cy,cx+a/2+18,cy,grey,.6,[8,3,2,3]);ln(cx,cy-b/2-14,cx,cy+b/2+14,grey,.6,[8,3,2,3])
 for j,(u,v,diam,*slot)in enumerate(d['holes']):
  span=slot[0] if slot else 0;px=cx+u*scale;py=cy+v*scale
  rect(px-(diam+span)*scale/2,py-diam*scale/2,(diam+span)*scale,diam*scale,ink,'#ffffff',.9,diam*scale/2)
  ln(px-3,py,px+3,py,teal);ln(px,py-3,px,py+3,teal)
  txt(px+5,py+4,j+1,8.5,org)
 for z in [-1,1]:
  ln(cx+z*a/2,cy+b/2+3,cx+z*a/2,cy+b/2+33,teal)
  if not roundstock:ln(cx-a/2-4,cy+z*b/2,cx-a/2-35,cy+z*b/2,teal)
 dim(cx-a/2,cy+b/2+28,cx+a/2,cy+b/2+28,('Ø' if roundstock else '')+fmt(w))
 if not roundstock:dim(cx-a/2-30,cy-b/2,cx-a/2-30,cy+b/2,fmt(h))
 ln(43,338,772,338,border)
 txt(46,310,'02  /  '+('轴向视图' if roundstock or d['kind']=='tube' else '厚度与侧视'),13,teal)
 ex=413;ey=207
 wide=max(t,w) if roundstock or d['kind']=='tube' else w
 if roundstock or d['kind']=='tube':sw,sh=t,h
 else:sw,sh=w,t
 scale2=min(570/sw,106/sh,10)
 sw*=scale2;sh*=scale2
 rect(ex-sw/2,ey-sh/2,sw,sh,ink,'#edf3f5',1)
 inner=bore if roundstock else h-2*d['wall'] if d['kind']=='tube' else 0
 if inner:
  for sign in [-1,1]:ln(ex-sw/2,ey+sign*inner*scale2/2,ex+sw/2,ey+sign*inner*scale2/2,grey,.75,[4,2])
 if roundstock or d['kind']=='tube':dim(ex-sw/2,ey+sh/2+20,ex+sw/2,ey+sh/2+20,fmt(t))
 else:dim(ex-sw/2-26,ey-sh/2,ex-sw/2-26,ey+sh/2,fmt(t))
 txt(822,726,'规格与工艺',15,teal);txt(822,695,d['material']+'     /     每机 '+str(qty[k])+' 件',13)
 label='Ø'+fmt(w)+('    内孔 Ø'+fmt(bore)if bore else '')+'    长 '+fmt(t) if roundstock else ' × '.join(map(fmt,[w,h,t]))+('    壁厚 '+fmt(d['wall']) if d.get('wall') else '')
 txt(822,670,label,13,ink,width=309)
 txt(822,645,'实体净体积  '+format(d['vol']/1000,'.3f')+' cm³',10,grey)
 if d['holes']:
  rect(818,590,328,27,teal,teal)
  for j,z in enumerate(['#','U','V','D','L']):txt(840+j*68,599,z,10,'#ffffff','middle')
  for n,(x,y,D,*slot)in enumerate(d['holes']):
   y0=572-20*n;ln(818,y0-6,1146,y0-6,border)
   for j,z in enumerate([n+1,fmt(x),fmt(y),fmt(D),fmt(slot[0])if slot else '—']):txt(840+j*68,y0,z,10,ink,'middle')
  txt(823,131,'槽总长 = D + L　 /　孔中心以表内数值为准',10,grey)
 else:
  ln(821,610,1145,610,border)
  txt(822,574,'基准与检验',14,teal)
  for j,line in enumerate(['01  检查端面尺寸与轴向长度。','02  复核装配间隙和基准方向。','03  记录首件测量值，确认后再批量加工。']):txt(822,543-j*28,line,11)
 c.showPage()
c.save()
r=PdfReader(pdf)
assert len(r.pages)==len(items)+1
for k,p in zip(items,r.pages[1:]):assert k in p.extract_text()
print('verified',pdf,len(r.pages),'pages')
