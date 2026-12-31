"""Typeset the D24 review in Chinese from CSV, native FE arrays and CAD plates.
No external images. Use plates.mjs first. Page units are points and y increases downward.
"""
from balance import *
import numpy as np,sys,os
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics as pm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from functools import lru_cache
from hashlib import sha256
from collections import Counter
from math import floor,ceil
preview='--preview'in sys.argv
W,H=1190,842
tmp=root/'tmp/pdfs/sim24'
tmp.mkdir(exist_ok=True,parents=True)
dest=root/'output/pdf/XL650-24-P31.pdf' if preview else root/'output/pdf/XL650-24-review.pdf'
dest.parent.mkdir(parents=True,exist_ok=True)
fonts=Path(os.getenv('WINDIR','C:/Windows'))/'Fonts'
for key,n in [('M','msyh.ttc'),('B','msyhbd.ttc'),('S','segoeui.ttf'),('D','segoeuib.ttf')]:
 pm.registerFont(TTFont(key,str(fonts/n),subfontIndex=0))
navy='#12313e';deep='#112d38';ink='#152f3b';gray='#496473';mist='#edf3f2';linec='#c8d8d8'
teal='#037a74';gold='#e2aa53';red='#ac4a29';warn='#fff2e1';white='#ffffff';blue='#286c9a'
c=canvas.Canvas(str(dest),pagesize=(W,H),pageCompression=1,invariant=1)
c.setTitle('小砾 XL650  |  SIM 24  制造风险与耐久性评审')
c.setAuthor('小砾机器人实验室')
c.setSubject('P3.1  +  T9  |  仅供软件评审，未采购，未放行制造')
@lru_cache(None)
def C(color):return HexColor(color)
def box(x,y,w,h,col):
 c.setFillColor(C(col));c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def line(x,y,X,Y,col=linec,w=.9):
 c.setStrokeColor(C(col));c.setLineWidth(w);c.line(x,H-y,X,H-Y)
def dot(x,y,r,col):
 c.setFillColor(C(col));c.circle(x,H-y,r,fill=1,stroke=0)
def width(s,f='M',n=14):return pm.stringWidth(str(s),f,n)
def tx(x,y,s,n=14,col=ink,b=False,align='l',maxw=0,latin=False):
 f=('D' if b else 'S')if latin else ('B'if b else'M')
 text=str(s)
 if maxw and width(text,f,n)>maxw:
  n1=n*maxw/width(text,f,n)
  if n1<.77*n:print('FIT',pno,round(n1,1),text[:36])
  n=n1
 assert 0<=y<=H,(y,s)
 c.setFont(f,n);c.setFillColor(C(col))
 {'l':c.drawString,'r':c.drawRightString,'c':c.drawCentredString}[align](x,H-y,text)
def wrap(s,w,n,f):
 lines=[]
 import re
 for p in str(s).split('\n'):
  current=''
  for tok in re.findall(r'[a-zA-Z0-9._%/°×+-]+|.',p):
   if current and width(current+tok,f,n)>w and tok not in '，。！？、）]”':
    lines.append(current.rstrip());current=tok.lstrip()
   else:current+=tok
  if current:lines.append(current.rstrip())
 return lines
def para(x,y,s,w,n=15,col=gray,lead=1.56,b=False,limit=None):
 rows0=wrap(s,w,n,'B' if b else'M')
 if limit and len(rows0)>limit:print('LONG',pno,x,y,len(rows0),s[:31])
 for j,r in enumerate(rows0):tx(x,y+n+j*n*lead,r,n,col,b,maxw=w+3)
 return y+len(rows0)*n*lead
def head(x,y,s,w=0):
 box(x,y-15,4,18,teal);tx(x+13,y,s,18,navy,True,maxw=w-13 if w else 0)
def note(x,y,w,title,s,h=85,danger=False):
 box(x,y,w,h,warn if danger else mist)
 tx(x+15,y+24,title,14,red if danger else teal,True)
 z=para(x+15,y+31,s,w-30,13,ink,1.47)
 if z>y+h+2:print('NOTE',pno,z-(y+h),title)
def table(x,y,ws,headers,rs,rh=32,n=12,accent=(),num=()):
 w=sum(ws)
 for j,row in enumerate([headers,*rs]):
  t=y+j*rh;color=navy if not j else '#dbefe9' if j in accent else '#f1f5f5' if j%2 else white
  box(x,t,w,rh,color)
  assert len(row)==len(ws),(pno,len(row),len(ws),row)
  left=x
  for i,(item,cell) in enumerate(zip(row,ws)):
   right=i in num
   tx(left+cell-9 if right else left+9,t+rh/2+n*.34,item,n,white if not j else teal if j in accent else ink,not j or j in accent,'r'if right else'l',cell-17)
   left+=cell
 line(x,y+(len(rs)+1)*rh,x+w,y+(len(rs)+1)*rh)
 return y+(len(rs)+1)*rh
def kpi(x,y,w,lab,value,unit='',color=teal,sub=''):
 tx(x,y+14,lab,13,gray,True)
 n=29
 val=str(value);latin=all(ord(i)<128 for i in val)
 tx(x,y+52,val,n,color,True,maxw=w-45,latin=latin)
 tx(x+min(w-44,width(val,'D'if latin else'B',n))+7,y+52,unit,13,color,True)
 if sub:tx(x,y+76,sub,12,gray,maxw=w-6)
def pic(name,x,y,w,h):
 path=(tmp/'plates'/(name+'.png')) if '/' not in name else root/name
 img=ImageReader(str(path));a,b=img.getSize();s=min(w/a,h/b)
 c.drawImage(img,x+(w-a*s)/2,H-y-h+(h-b*s)/2,a*s,b*s,mask='auto')
@lru_cache(None)
def rows(k):return list(csv.reader((out/(k+'.csv')).open(encoding='utf-8-sig')))[1:]
def lookup(k,id):return next(a for a in rows(k) if a[0]==id)
def rnum(a,i,d=2):return ('%.*f'%(d,float(a[i])))if a[i]else'—'
def money(v):return f'{float(v):,.2f}'
def get(k,i):return [r[i]for r in rows(k)]
def top(k,i):return max(float(r[i])for r in rows(k)if r[i])
def direct(x,y,label,url,maxw=240):
 assert url.startswith('https://')
 tx(x,y,label,12,teal,True,maxw=maxw)
 w=min(width(label,'B',12),maxw)
 line(x,y+4,x+w,y+4,'#7db5ad',.65)
 c.linkURL(url,(x,H-y-6,x+w,H-y+13),relative=0,thickness=0)
def link(x,y,label,id,maxw=195):
 url=lookup('channels',id)[-1]
 assert url.startswith('http')
 tx(x,y,label,12,teal,True,maxw=maxw)
 w=min(width(label,'B',12),maxw)
 line(x,y+4,x+w,y+4,'#7db5ad',.65)
 c.linkURL(url,(x,H-y-6,x+w,H-y+13),relative=0,thickness=0)
pno=0
def page(section,title,summary,ref):
 global pno
 if pno:c.showPage()
 pno+=1;c.bookmarkPage('p'+str(pno));c.addOutlineEntry(title,'p'+str(pno),level=0)
 box(0,0,W,H,white);box(48,34,16,16,teal);box(52,38,8,8,gold)
 tx(76,48,'小砾   /   XL650      '+section,14,navy,True)
 tx(1140,48,'SIM 24     /     P3.1  +  T9     /     软件评审',13,gray,True,'r')
 line(48,66,1142,66)
 tx(48,113,title,31,navy,True,maxw=1090)
 tx(49,145,summary,15,gray,maxw=1090)
 line(48,782,1142,782)
 tx(48,807,'数据   /   '+ref,11,gray,maxw=820)
 tx(1064,807,'未采购   ·   未放行制造',11,red,True,'r')
 tx(1140,809,f'{pno:02d}',18,navy,True,'r',latin=True)
 if preview:tx(770,47,'阶段稿',11,red,True,'r')
def graph(x,y,w,h,series,xmax,ymax,ylab,xlab,xmin=0,ymin=0,ref=None,nd=1):
 # Each series carries its own time axis. Retain peak and trough in each display bin.
 left=x+56;bottom=y+h-36;up=y+52;right=x+w-18
 X=lambda v:left+(right-left)*(v-xmin)/(xmax-xmin)
 Y=lambda v:bottom-(bottom-up)*(v-ymin)/(ymax-ymin)
 for i in range(5):
  v=ymin+(ymax-ymin)*i/4;yy=Y(v);line(left,yy,right,yy,linec,.6)
  tx(left-8,yy+4,f'{v:.{nd}f}',11,gray,False,'r')
 for i in range(6):
  v=xmin+(xmax-xmin)*i/5;xx=X(v)
  tx(xx,bottom+18,f'{v:g}',11,gray,False,'c')
 tx(x,y+19,ylab,12,gray,True);tx(right,bottom+33,xlab,11,gray,False,'r')
 if ref:
  for v in ref:
   c.setDash([3,3]);line(left,Y(v),right,Y(v),red,1);c.setDash()
 lx=right
 for name,xx,yy,col in reversed(series):
  lx-=width(name,'M',11)+43
  line(lx,y+15,lx+20,y+15,col,2.3);tx(lx+25,y+19,name,11,ink)
  xs=np.array(xx,dtype=float);ys=np.array(yy,dtype=float)
  take=np.where((xs>=xmin)&(xs<=xmax)&np.isfinite(ys))[0]
  if len(take)>1600:
   ids=[take[0],take[-1]]
   for blob in np.array_split(take,600):
    ids.extend([blob[np.argmax(ys[blob])],blob[np.argmin(ys[blob])]])
   take=np.unique(ids)
  p=c.beginPath()
  for j,k in enumerate(take):
   if j:p.lineTo(X(xs[k]),H-Y(ys[k]))
   else:p.moveTo(X(xs[k]),H-Y(ys[k]))
  c.saveState()
  cp=c.beginPath();cp.rect(left,H-bottom,right-left,bottom-up);c.clipPath(cp,stroke=0)
  c.setStrokeColor(C(col));c.setLineWidth(1.65);c.setLineJoin(1);c.drawPath(p,fill=0,stroke=1)
  c.restoreState()
def series(k,i,name,col):
 a=rows(k)
 return name,[r[0]for r in a],[r[i]for r in a],col
def field(key,x,y,w,h):
 fs=json.loads((site/'fields.mjs').read_text(encoding='utf8')[15:])
 data=next(r for r in fs if r['code']==key)
 P=np.array(data['xy']).reshape(-1,2)/1.e5;T=np.array(data['tri']).reshape(-1,3);z=np.asarray(data['level'])/1.e5
 up=data['upper'];unit=data['unit']
 colors=np.array([[16,46,80],[29,89,121],[20,137,150],[41,171,147],[128,202,144],[234,207,101],[239,147,71],[216,79,54],[168,29,66]])
 rgb=np.stack([np.interp(np.linspace(0,8,100),np.arange(9),v)for v in colors.T],1).round().astype(int)
 palette=['#%02x%02x%02x'%tuple(v)for v in rgb]
 scale=min((w-88)/np.ptp(P[:,0]),(h-32)/np.ptp(P[:,1]))
 pts=((P-(P.max(0)+P.min(0))*.5)*scale+[x+(w-58)/2,H-y-h/2]).round(3)
 box(x,y,w,h,'#f2f6f5')
 items=np.clip(np.rint(z*99/up).astype(int),0,99)
 c.setLineJoin(1);c.setLineWidth(.33)
 for j,col in enumerate(palette):
  subset=T[items==j]
  if len(subset):
   c.setStrokeColor(C(col));c.setFillColor(C(col))
   for i in range(0,len(subset),650):
    path=c.beginPath()
    for A,B,D in pts[subset[i:i+650]]:
     path.moveTo(*A);path.lineTo(*B);path.lineTo(*D);path.close()
    c.drawPath(path,stroke=1,fill=1)
  box(x+w-51,y+37+(99-j)*(h-78)/100,9,(h-78)/100+.6,col)
 tx(x+w-47,y+26,str(up),11,ink,True,'c');tx(x+w-47,y+h-22,'0  '+unit,10,gray,True,'c')
 tx(x+11,y+20,key,11,gray,True)
 dot(*[float(pts[T[z.argmax()]].mean(axis=0)[0]),float(H-pts[T[z.argmax()]].mean(axis=0)[1])],3.3,white)
 dot(*[float(pts[T[z.argmax()]].mean(axis=0)[0]),float(H-pts[T[z.argmax()]].mean(axis=0)[1])],1.95,red)
def kv(k,col):
 return [r[col]for r in rows(k)]
def drawbar(x,y,w,items,lim,unit,n=1):
 for j,(name,val,col)in enumerate(items):
  t=y+j*36;tx(x,t+14,name,13,ink,maxw=125)
  box(x+132,t+3,w-218,12,mist);box(x+132,t+3,(w-218)*val/lim,12,col)
  tx(x+w,t+15,('%.*f'%(n,val))+' '+unit,13,col,True,'r')
def update_pages():
 B='BR/damper/'
 q=lambda k:rows(B+k)
 page('00   新一轮试配','P3 的重量控制只余 15 克配组空间','本节为当前试配。后续章节保留 D24.10 历史计算，旧版采购额、重量与任务成功数只适用于各自构型。','BR/damper/tube-mass.csv   /   tube-weigh.csv   /   tube-budget.csv   /   tube-cost.csv   /   XL650-24D-P3.step')
 head(48,192,'整机质量    /    分组称重，禁止跨组抵消')
 table(48,211,[177,105,105,122],['分组','名义 g','上限 g','余量 g'],[[r[0],rnum(r,1,2),r[2],rnum(r,3,2)]for r in q('tube-weigh')],34,13,num=(1,2,3))
 kpi(49,523,171,'空机名义','12.283','kg')
 kpi(223,523,173,'载物 150 g','12.433','kg')
 kpi(397,523,162,'分组上限','12.335','kg')
 note(48,626,509,'按质量带宽抽样 100,000 次','空机与带载超重分别有 4,947 与 39,333 次。该比例对分布假设敏感。整机还须分别称重，新增件须重新记账。',118,True)
 head(597,192,'国内采购估算    /    人民币元')
 t=q('tube-cost')
 table(597,211,[148,121,124,149],['口径','低位','工作值','高位'],[[r[0],*[money(v)for v in r[1:4]]]for r in t],34,13,(1,4),(1,2,3))
 note(597,439,542,'与 24D 的差额为 169 元','2 只 GKRW SS6702-2RS 按展示合价 15 元。支承座与铜套暂列 90 元，管料、配磨、端板及槽孔加工暂列 64 元。E3 限矩与阻尼仍是预留，待整套替换报价。',125)
 note(597,581,542,'进口件按境内可询渠道保留','安全、功能和性能优先，不设总价上限。整包与起订另占 529.68 元。T8 台架、测力设备及 HL3 另计。型号后缀、国内仓、价格和交期待核。',118,True)
 direct(598,736,'高可   /   6702 系列国内查询',q('tube-stock')[0][-1],270)
 direct(880,736,'薄壁管材   /   国内渠道',q('tube-budget')[-1][-1],249)
 page('00   新一轮试配','失去全部助力时，腕部仍须限制收绳速度','防坠模型不计主制动贡献。肩部转动与腕部升降分开验证，禁止把单轴边界推及双臂并发、行走冲击或绳索断裂。','BR/damper/cases.csv   /   tube-compare.csv   /   tube-pad-max.csv   /   tube-block-max.csv   /   tube-3d.csv')
 head(48,194,'150 g 载荷下的五种动力学组合')
 table(48,211,[148,120,174,138,142,168,202],['组合','空程 mm','角点数','附加搜索','步长复核','单指需求 N','与 5 N 相差 N'],[[r[0],r[1],f'{int(r[4]):,}',f'{int(r[5]):,}',r[7]+' + '+r[8],rnum(r,13,4),rnum(r,14,4)]for r in q('tube-compare')],31,13,(4,),(1,2,3,4,5,6))
 note(48,417,531,'肩端与腕端的互锁','S04-G 配合双窗臂与双托座。双肩坐实后单腕收回限 6 mm/s。完全收腕后才许单肩以不超过 0.35°/s 转动。24D 肩端边界分别为 9.887 与 8.537 mm。',107)
 note(599,417,541,'0.20 mm 空程仍拒绝','把钳口测量误差与保持力衰退叠加后，放宽组有 5 / 24 种组合不满足，保留 0.14 mm。限矩器的温漂、低速摩擦、绳头松脱和制动延迟均缺实测。',107,True)
 head(48,561,'夹爪导孔与管材    /    每组 384 个端点')
 drawbar(49,583,521,[(r[0],float(r[2]),teal if r[2]=='0'else red)for r in q('tube-block-max')],384,'超界',0)
 note(599,563,541,'中座和薄壁管必须成套装配','四根 304 管外径 5 mm、名义壁厚 0.8 mm。三维线弹性计算取壁厚 0.72 mm，局部峰值约 85.32 MPa。漏装中座使挠曲从约 0.048 增至 0.518 mm。仅在 10 至 45 ℃ 试配，孔径磨耗含测量误差不得超过 6 µm。',164)
 page('00   新一轮试配','保留失败订单，复测夹爪计时和落点误差','每条路线从独立房间开始，路线内保持物品位置和机器人状态。20 毫米落点门槛、动态行人和原有整单授权时限均保留。','BR/damper/p30-cases.csv   /   p30-proof.csv   /   p31-snapshot.csv   /   web/pickupP3.mjs')
 snap=q('p31-snapshot')
 cases=q('p30-cases')[:4]
 trial=[]
 for old,label in zip(cases,['跨房混合','连续送盒','连续送杯','人机交叉']):
  group=[r for r in snap if r[0]==old[0]]
  ok=[r for r in group if r[10]=='通过']
  trial.append([label,old[1],old[2],str(len(group)),str(len(ok)),str(sum(int(r[7])for r in group)),f'{max(float(r[8])for r in ok):.3f}'if ok else '—',f'{min(float(r[9])for r in group):.2f}'if group else '—'])
 table(49,186,[155,112,134,145,123,108,145,168],['授权路线','计划单量','旧版末单','本次已记录','满足判据','接触','成功最差 mm','插值净空 mm'],trial,38,13,num=(1,2,3,4,5,6,7))
 note(48,402,526,'混合路线第 8 单    /    旧版超时','P3.0 在 143.44 秒停止。夹爪每分钟 60 转，31 mm 单向全程需要 15.5 秒，超过原 15 秒限制。新计时器按起始开度及目标计算时长，最多 16 秒，停滞 0.30 秒即锁停。',131,True)
 obs=q('p30-drop') if (out/B/'p30-drop.csv').exists() else []
 why=('只读跟踪得到旧版落点偏差 %.3f mm。'%float(obs[-1][23]))if obs else'正在复算旧版落点。'
 note(595,402,545,'送盒路线第 12 单    /    旧版落点超差',why+'旧版提起后沿指偏移 −14.30 mm，开爪前 −18.11 mm。按摩擦 0.50 复测，提起后偏移 1.99 mm，最终落点误差 3.53 mm。',131,True)
 note(48,562,1092,'怎样阅读这张表','已记录的订单只计完整日志，未完成路线保留空缺。旧版 4 条常规路线的订单、动作和间距文件共 12 份，两次记录逐字节相同。表中排除独立偏角测试。若某条路线异常停止，不重置房间续接成功订单。\n本页为生成报告时的快照。第 7 页按固定 44 单外推，完整回放另作核对。',142)
 tx(49,744,'仿真条件    /    20 ms 物理步长、虚拟深度相机、夹具代理与预设口令。尚无实机抓取成功率。',13,gray)
 page('00   新一轮试配','T8B 增加差分观测后，双路开路仍会过压','在原回路上模拟两路独立检测。诊断只记录告警，不能替代隔离、耗能和独立的硬线故障保护。','loom/t8/test.csv   /   ready.csv   /   active.csv   /   gain.csv   /   blind.csv   /   steps.csv')
 gain=rows('loom/t8/gain')
 live=[r for r in rows('loom/t8/test')if r[1]!='P'and float(r[8])==1]
 bad=[r for r in live if r[11]]
 late=[r for r in bad if not r[15]or float(r[15])>=float(r[11])]
 extra=rows('loom/t8/blind')
 head(48,193,'静止自检    /    每类 6 个独立线组与电压组合')
 table(48,214,[164,81,92,91,104],['注入条件','原拦截','联合全报','报出端点','总端点'],[[r[0],r[3],r[4],r[5],r[6]]for r in gain if r[0]in('完整','A诊断地短接','B诊断地短接','A主正增阻','A远端钳地','A取样开路','A断','双断')],32,13,num=(1,2,3,4))
 note(48,533,532,'新测量通道的失效风险',f'额外注入 {len(extra)} 组测量故障，其中 {sum(r[5]=="0"for r in extra)} 组联合未报。短接至零或读数冻结，均可能使真实压差消失。独立探头和输入保护仍须建模。',129,True)
 head(612,193,'运行与途中增阻    /    不含重复的加密步长')
 kpi(612,233,164,'主网表数',str(len(live)),'组')
 kpi(786,233,158,'越过 14.8 V',str(len(bad)),'组',red)
 kpi(957,233,174,'未全数提前报',str(len(late)),'组',red)
 drawbar(612,341,522,[(label,max(float(t[10])for t in live if t[3]==label),red if label!='完整'else teal)for label in ('完整','A增阻','A断','双断')],19,'V',3)
 note(612,533,528,'判断口径','运行阶段检查 4 种采样相位、3 种通道错时和 3 种偏差。任一组合未报或最晚报警不早于首次过压，均计入右上角。提前告警也不代表执行器来得及切断。',129)
 note(48,687,1092,'工程边界','14.8 V 为项目筛查线。T8B 仅为对网表波形进行数值观测的独立方案。无实物检测板、主控针脚分配或通电测试。',72,True)

 page('00   新一轮试配','星点新增独立耗能支路，复核双路断线','T9 用迟滞检测、滤波、栅极响应、局部电感与续流二极管的行为模型做筛查。检测和驱动按可用处理，T8B 告警不参与开关。','loom/t9/results.csv   /   T9_*.cir   /   tools/sim24/t9.py')
 t9=rows('loom/t9/results')
 focus=[r for r in t9 if r[1]=='T8_R_05_1_126_11_000_100']
 labels=['基准试配','低阻快速','步长 0.25 µs','慢滤波','支路开路','负载增阻']
 head(49,190,'同一组双断工况    /    11 A 回灌，原峰值 18.008 V')
 table(49,211,[161,97,100,101,119,124,121,123,144],['对照','滤波 µs','负载 Ω','峰值 V','开关峰 A','负载峰 W','负载 J','开通次数','14.8 V 筛查'],[[label,r[5],r[4] if r[2]!='O'else '开路',rnum(r,10,4),rnum(r,13,3),rnum(r,15,2),rnum(r,16,4),r[19],r[21]]for label,r in zip(labels,focus)],35,13,(1,3),(1,2,3,4,5,6,7))
 head(48,501,'三类极端事件与正常工况的对照')
 h=[r for r in t9 if r[2]=='H']
 drawbar(48,523,525,[(label,max(float(r[10])for r in h if key in r[1]),teal)for label,key in [('主回线正常','R_00'),('双断 4 A','R_05_0_126_04'),('双断 11 A','R_05_0_126_11'),('途中双侧增阻','M_11')]],15,'V',3)
 note(602,484,537,'延迟和负载决定保护结果','检测滤波从 3 增至 30 µs 后，峰值越过筛查线。支路开路时保护效果消失。标准组最高约 13.9774 V。单次电阻吸能接近 0.72 J，连续回灌必须另算温升与冷却间隔。',130,True)
 note(602,630,537,'尚未纳入主板','高频开关、电磁兼容、短路熔断、关断耐压和供电共因故障未定。未增加实物 BOM、成本和重量。',104)
 tx(48,731,'仅比较 16 份网表，不外推到其余回灌工况。',13,gray)

 page('00   新一轮试配','44 单固定样本揭示了散热和磨损短板','按四条路线各取前 8、12、12、12 单，包含 28 次送杯和 16 次送盒。续航、温升与磨耗采用这些记录循环外推，均不代表实测寿命。','BR/damper/probe-orders.csv   /   probe-energy.csv   /   probe-range.csv   /   probe-thermal24.csv   /   probe-maint.csv')
 head(48,193,'按 12.5 kg 包络估算耗电')
 e=next(r for r in q('probe-energy') if r[:2]==['中值假设','合计'])
 drawbar(48,222,511,[(z,float(e[k]),teal)for k,z in enumerate(['履带','腕部和夹爪','退爪器','主控和头部'],6)],27,'Wh',2)
 note(48,395,511,'负载电压先于容量触发停车','中值功率 16.43 W。按标称 57.72 Wh、电量保留 20%、回路 0.11 Ω 循环任务，约 139.39 分钟后因负载低于 10.2 V 停车。实际还需电池放电曲线。',111)
 head(594,193,'允许补电的八小时热仿真    /    11 组中有 6 组越界')
 heat=q('probe-thermal24')
 table(594,211,[152,93,98,95,105],['工况','气温 ℃','机内 ℃','线圈 ℃','首超限 s'],[[r[0],r[1],rnum(r,8,1),rnum(r,10,1),rnum(r,11,1)]for r in [heat[i]for i in (0,1,2,3,5,6,8,10)]],32,13,(6,7),(1,2,3,4))
 head(48,551,'以 2 µm 复查、4 µm 预换，另留 1 µm 量测误差')
 table(48,574,[125,104,111,113,137],['模型','首检前单号','首换前单号','不换超界','20 万单换件数'],[[r[i]for i in range(5)]for r in q('probe-maint')[:4]],33,13,(2,),(1,2,3,4))
 note(668,575,471,'计次只作上限筛查','导孔配磨后，污染、偏载和材料改变会使复查间隔迅速缩短。磨耗计次以单臂偏用估算。卡涩或摩擦异常应立即停用，更换成对滑块后重核导杆、摩擦和夹力。',157,True)

 if not preview:
  page('00   新一轮试配','全程 96 单核对与 20 万单维护投影','P3.1 与 R6 各自初始化场景并独立重放。四条路线内连续配送，偏角测试另计。热工况假定可补电，导孔磨损按单臂偏用估算。','BR/damper/p3-summary.csv   /   p3-files.csv   /   p3-range.csv   /   p3-coil.csv   /   tube-maint.csv   /   r6-summary.csv')
  ss=q('p3-summary')
  head(49,189,'逐路线记录    /    20 ms 物理步长，落点上限 20 mm')
  table(49,209,[147,83,83,90,142,124,133,132,150],['路线','单量','杯','盒','行驶 m','礼让','P95 mm','最差 mm','净空下界 mm'],[[name,*r[1:4],rnum(r,10,2),r[11],rnum(r,12,3),rnum(r,13,3),rnum(r,14,2)]for name,r in zip(['跨房混合','连续送盒','连续送杯','人机交叉','合计'],ss)],32,13,(5,),(1,2,3,4,5,6,7,8))
  active=ss[-1]
  rr=q('r6-summary')[-1]
  energy=next(x for x in q('p3-energy')if x[:2]==['中值假设','合计'])
  pack=next(x for x in q('p3-range')if x[:3]==['中值假设','1','0.11'])
  note(49,424,525,'回放一致性',f'P3.1 的 28 份文件和 R6 的 21 份文件分别逐字节一致。R6 总历时 {float(rr[5])/3600:.3f} 小时，P3.1 总历时 {float(active[5])/3600:.3f} 小时。P3.1 最少时限余量为 {float(active[9]):.2f} 秒。',109)
  note(593,424,549,'相同电池与回路条件下的全程外推',f'均功率 {float(energy[10]):.2f} W，预计每次满电可运行 {float(pack[6]):.2f} 分钟。8 小时热仿真有 {sum(x[-1]=="需锁停"for x in q("p3-thermal24"))} / 11 组越界。供电、安装热阻及堵风失效仍须实测。',109,True)
  head(49,575,'导孔磨损敏感性    /    全程任务谱')
  table(49,599,[156,131,142,123,131],['条件','首检前单号','首换前单号','无维护越界','20 万单换件数'],[r[:5]for r in q('tube-maint')[:4]],31,13,(2,),(1,2,3,4))
  note(755,597,386,'保持停机条件','计次不能覆盖灰尘、冲击和卡涩。出现实测超差、偏磨、温升或双侧异常立即停用。不得用等效循环替代真实可靠性试验。',154,True)
def body():
 global pno
 m=read('balance.json')['total'][0]
 s=rows('stage')[-1]
 fsum=sum(float(r[4])for r in rows('quote-split'))
 orders=[a for r in rows('missions') for a in rows('run'+r[0])[:int(r[3])]]
 if not preview:assert len(orders)==96
 err=[float(a[8])for a in orders];nc=sum(int(a[7])for a in orders)
 pno=1;c.bookmarkPage('p1');c.addOutlineEntry('评审结论','p1',level=0)
 box(0,0,W,H,'#f0f5f3')
 box(0,0,520,H,navy);box(50,53,28,28,gold);box(57,60,14,14,navy)
 tx(91,76,'小砾机器人实验室',19,white,True)
 tx(50,161,'SIM 24    /    P3.1  +  T9',18,'#79d7c4',True,latin=True)
 tx(47,248,'小砾   XL650',53,white,True)
 tx(51,306,'制造风险与耐久性评审',32,white,True)
 line(52,348,463,348,'#496675')
 para(52,378,'P3 试配可满足名义重量目标。夹爪需成对配磨，防坠依赖严格的运动限制。断线过压与监测漏报仍阻断制造。',408,18,'#e2eeef',1.68)
 tx(52,540,'软件验证范围',15,gold,True)
 for i,label in enumerate(['650 mm 总高与双履带机架','双臂防坠、模块磨损与配组','供电保护、三板互联与主控自检','跨房间识别、避障与配送回放']):
  tx(52,576+32*i,('%02d'% (i+1))+'     '+label,16,white)
 box(52,731,409,49,'#274b55')
 tx(67,762,'仅供软件评审    /    未采购    /    未放行制造',15,'#ffe0a4',True)
 tx(557,71,'历史总装示意    /    当前 P3 试配从第 2 页开始',15,teal,True)
 tx(1133,71,'阶段稿'if preview else'仿真评审版',14,gray,True,'r')
 pic('hero',547,95,614,535)
 line(558,659,1134,659)
 kpi(558,692,185,'P3 空机估算','12.283','kg')
 kpi(748,692,183,'单指峰值','4.597','N')
 kpi(931,692,202,'P3 用料工作值','8,995.24','元',red)
 tx(560,798,'名义余量不覆盖全部制造偏差，关键规格与实测结果须再次确认。',12,gray)

 update_pages()
 page('01   机械结构','重量目标只在名义组合下达到','加装后跨梁和端塞，减轻轮芯、托板、转台和顶盖。减重以实体净体积复算，购入件仍含质量预留。','balance.json   /   weigh-in.csv   /   mass-study.csv   /   FE.csv   /   XL650-24C.step')
 ms=rows('mass-study')[0];caps=rows('weigh-in')
 box(48,174,503,432,mist);pic('parts',51,187,496,391)
 tx(63,590,'分解示意   /   双侧 W35-C 替换后共 431 件，运动件见三维台',12,gray)
 head(584,189,'含电池空机的七组称重指标')
 table(584,209,[192,127,118,120],['分组','名义 g','建议上限 g','组内余量 g'],[[r[0],rnum(r,1,1),r[2],rnum(r,3,1)]for r in caps],33,13,num=(1,2,3))
 kpi(584,500,176,'带 150 g 估算',f'{m+.15:.3f}','kg',teal)
 kpi(767,500,181,'带载名义余量',f'{12500-(m+.15)*1000:.1f}','g',red)
 kpi(955,500,180,'假设空机 P95',rnum(ms,7,3),'kg',red)
 para(585,575,f'按部件家族相关带宽抽样 10 万次，空机超过 12.5 kg 的样本有 {int(ms[8]):,} 个。该比例反映设定分布的敏感性，不能解释为制造良率。',550,14,gray,1.5)
 note(48,646,507,'两套退爪器只计一次',f'总质量沿用 W35 和 W38 的保守预算。按子件替换复算为空机 {float(lookup("W35-budget","成对替换空车")[2]):.5f} kg。机械模型含 150 种图号及采购件包络。',108)
 note(580,646,562,'称重关口',f'七组上限合计 {sum(int(r[2])for r in caps)/1000:.3f} kg，仅约束空机。若要求带载也不超过 12.5 kg，放入 150 g 物品前须实称空机不超过 12.35 kg。',108,True)
 page('01   机械结构','雷达的支承力传到两根后立柱','H13 铝跨梁绕开顶盖薄皮，H14 端塞定位。H09 改成双肋后柱。摄像头可独立俯仰，雷达固定。','head-sweep.csv   /   head-holes.csv   /   head-load.csv   /   H09–H14 与 P13 零件图   /   LASD、STLD')
 box(48,176,475,358,mist);pic('radar',55,184,452,341)
 head(551,190,'俯仰范围和偏重校核')
 tx(552,219,'俯仰 −45° 至 +35°    /    每 0.05° 检查一次    /    共 1,601 个位置',13,gray)
 scan=[a for a in rows('head-load') if a[0]=='C版偏重' and a[4]=='3500']
 table(552,243,[68,93,101,110,102,114],['倍率','托臂','柱及根座','跨梁和支承','剩余净空','接触风险'],[[v[1]+' g',rnum(v,5),rnum(v,6),f'{float(v[11])+float(v[12]):.2f}',rnum(v,8),'可能接触'if float(v[8])<=0 else '保留净空']for v in scan],34,12.5,(4,),(1,2,3,4))
 para(553,468,'单位为毫米。连续角度域的名义下界 9.080 mm，另留 1.2 mm 装配与热偏差。雷达按 60 g、托臂按 82 g、后柱等效弹性模量按 3,500 MPa 计算。',587,14,gray,1.5)
 head(48,574,'安装基准')
 para(49,594,'H10 平面以雷达转轴投影为原点。三耳孔位 X、Z 分别为 (±23.40, 8.525) 与 (0, −23.395) mm。H12 以四颗 M3 连接 H13。后柱顶、底各两个嵌件孔，中心距 22 mm。孔位需按实物配钻。',485,14,ink,1.54)
 link(49,738,'LD19 外形资料   ↗','LASD');link(237,738,'STL-19P 外形资料   ↗','STLD')
 note(551,560,591,'串口和固定件需分别确认','两版外廓均按 54 × 46.29 × 34.80 mm 建模。LD19 资料列 230400，STL-19P V0.1 资料列 921600。还须确认连接器、线序、供电和转速控制。未确认时不启动车体。',116,True)
 link(552,722,'DFRobot 中国   SEN0547   ↗','LAS',270);link(825,722,'烟台塔克   D500 / STL-19P   ↗','LASCN',274)
 page('01   机械结构','开孔减重需要保留轮毂和四个托板支点','从实际 STEP 面建立网格，分别对驱动轮腹板做平面应力分析、对电控托板做薄板弯曲分析。','T01-FE.csv   /   P05-FE.csv   /   T01-field.npz   /   P05-field.npz   /   FE.csv')
 head(48,190,'T01   /   六孔 POM 轮芯')
 head(616,190,'P05   /   铝制电控托板')
 field('T01',48,210,524,283);field('P05',616,210,524,283)
 wcases=[r for r in rows('T01-FE')if r[0]=='六孔'and r[1]=='0.85'and r[7]=='880']
 pcases=[r for r in rows('P05-FE')if r[0]=='新开孔' and r[1]=='2.25' and r[6]=='3']
 peak=max(float(v[9])for v in wcases);off=max(float(v[7])for v in pcases if v[5]=='3')
 tx(49,518,'0° 相位    /    300 N 径向力和 0.88 N·m 扭矩    /    20,368 个单元',12,gray)
 tx(617,518,'四点支承    /    3g 等效载荷    /    17,443 个单元',12,gray)
 para(48,541,f'轮芯两侧合计减轻 32.39 g。5 mm 厚腹板保留六个直径 22 mm 的减重孔。图示相位峰值为 8.04 MPa，完整 60° 周期内取 12 个方向，最大值为 {peak:.2f} MPa。轮缘、偏载、齿形和键槽仍需复核。',524,14,ink,1.58)
 para(616,541,f'托板从 250.99 g 减为 189.10 g。3g 下四点齐全时，峰值位移 {float(pcases[0][7]):.3f} mm。依次缺少一个支点时，最大值升到 {off:.3f} mm。孔周局部峰值对网格敏感，不能当作螺纹强度。',524,14,ink,1.58)
 note(48,671,1093,'整机梁系的独立检查',f'六个工况中，T06 支重轮轴的最大截面指标 {top("FE",3):.2f} MPa，最大节点位移 {top("FE",1):.3f} mm。双臂制动采用每侧 250 g 的结构压力测试，日常单件操作仍限 150 g。梁系未包含全部接触、实体应力集中或环境老化。',88)
 page('02   防坠','失去全部助力时，肩部与腕部须分时运动','下落目标取 10 mm。计算不计反平衡助力、蜗杆自锁和电磁制动的动态救援作用。失电制动器独立复核。','arrest.py   /   coupled.csv   /   brake-energy.csv   /   W35-catch.csv   /   drive-margin.csv')
 box(48,178,516,262,mist);pic('shoulder',54,182,505,248)
 box(580,178,561,262,mist);pic('brake',592,184,530,242)
 tx(62,462,'单头蜗杆与摩擦压紧组   /   S18、S20',13,teal,True)
 tx(589,462,'独立失电制动器与支承   /   REB18 系列尺寸包络',13,teal,True)
 head(48,510,'150 g 载荷下的保守位移')
 drawbar(49,536,538,[('先收腕，再转肩',6.6793,teal),('双肩锁定后升降',9.110722,teal),('同时运动反例',13.31854,red)],14.5,'mm',3)
 para(49,653,'肩部扫描 9,000 组边界条件，另积分复核 240 组。并发反例取 8 ms 退爪器响应。执行联锁按肩部实速不超过 1°/s、腕部实速不超过 16.756 mm/s 核对。',528,13.5,gray,1.55)
 head(616,510,'两个独立的保持条件')
 para(617,531,'S18 总阻矩需保持在 0.118496 至 0.255 N·m。磨后预紧力 32 至 38 N，折算回差达到 0.070 mm 时锁停。受油污或受热后须重新核对。',521,14,ink,1.5)
 para(617,617,'B02 候选为瑞迪 REB18 / 40LE。目录静态转矩 1.30 N·m，释放 24 V、保持 7 V。转子后缀、热态转矩、啮合冲击和实物失电时序未定。',521,14,ink,1.5)
 link(617,733,'成都瑞迪系列页   ↗','B02');link(823,733,'原厂 40LE 尺寸与选型表   ↗','B02D',257)
 page('02   防坠','W35-C 退爪器采用可换导套和窄鼻锁舌','止跌轮每圈 48 个位置。弹簧促使锁舌回位。通电仅用于退爪，升降前须先张紧主绳并等待位置回读。','W35-C/assembly.csv   /   W35-C/sweep.csv   /   W35-C/components.csv   /   W35-budget.csv   /   W35-C 目录的 STEP')
 box(48,176,575,286,mist);pic('exploded',57,186,558,255)
 tx(63,449,'14 件实体分解   /   C13 只留重量，未建引线与胶层实体',11.5,gray)
 box(48,480,575,277,mist);pic('cut',64,489,543,244)
 tx(63,743,'纵剖与槽轮   /   退爪全行程 1.10 mm，最小轮舌间隙约 0.50 mm',11.5,gray)
 head(653,191,'单侧止跌器的质量与接口')
 cs=rows('W35-C/components')
 table(653,210,[80,163,111,68,67],['局部号','部件','材料','动作','质量 g'],[[a[0],a[1],a[2],a[3],rnum(a,4,3)]for a in cs],24.7,11.2,(2,12,14),(4,))
 para(654,626,'单套不含锁舌 15.922 g。把整根压簧计入动件时共 1.673 g，低于 1.8 g 的筛查上限。每侧从 0 到 1.10 mm 分 12 个行程位置检查，与周边静态硬件未发现重叠。',482,13.3,ink,1.53)
 tx(654,741,'锁舌、导套与槽轮作为量测配组，禁止与旧宽舌混装。',13,red,True)
 page('02   防坠','设计边界只余 0.070 毫秒，达到边界即停用','按 150 g 物品、腕伸出 218 mm、速度 16.756 mm/s 和失电至有效回位 10 ms，对两个卷绕半径逐相位计算。','W35-catch.csv   /   W35-budget.csv   /   catchcheck.py   /   interlock.csv')
 z=[a for a in rows('W35-catch')if a[1:4]==['150','10','16.756']]
 assert len(z)==6
 for x,k,v,u,t in [(48,'相位取样最大位移','8.902','mm','两种半径各 4,096 个起点'),(327,'连续保守上界','9.111','mm','小于项目目标 10 mm'),(604,'最短入槽窗口','0.881','ms','入槽所需 0.811 ms'),(873,'剩余时间','0.070','ms','热态、偏置和反弹须实测')]:
  kpi(x,185,268,k,v,u,red if x==873 else teal,t)
 table(48,301,[147,112,113,112,122,117,117,103,149],['状态','动件 g','偏置 mm','鼻宽 mm','相位数','漏锁数','窗口余量 ms','上界 mm','处置'],[[a[0],rnum(a,4,3),rnum(a,5,3),rnum(a,6,2),a[7],a[8],rnum(a,14,4),rnum(a,11,3),a[-1] if a[-1] in ('设计范围内','边界停用') else '锁停并复核']for a in z],36,13,(2,),(1,2,3,4,5,6,7))
 note(48,586,532,'为什么样本里没有漏锁也要停','2.3 g 超重对照虽然在这些离散起点未漏锁，连续窗口余量已经为负。失电响应、锁舌总偏置、有效回位力或运动质量中任一项不合格，都撤销动作许可。',155,True)
 note(598,586,543,'保持条件的边界','偏置达到 0.040 mm 或导套总隙达到 0.024 mm 时停用。此处单列力学边界。作用力达到 2.30 N 的时刻才算有效回位。峰值绳力约 18.27 N，单指需约 4.34 N。',155)

 page('02   防坠','把量测误差和单面磨损算入停用条件','每次改变读数，重新计算两个半径共 8,192 个止跌轮起始位置。只核本页列出的六项和额外磨损，其他装配条件仍需另验。','W35-gauge.csv   /   web/metrology24.mjs   /   tools/sim24/metrology.py   /   interlock.csv   /   native.csv')
 trial=rows('W35-gauge');q=trial[-1]
 for x,l,v,u,msg in [(48,'复核用组合',len(trial),'组','同一几何与负载'),(326,'收紧后最大偏置',f'{float(q[10])*1000:.2f}','µm','到 40 µm 即停用'),(603,'入槽时间余量',rnum(q,15,4),'ms','窗口减去插入所需时间'),(882,'指端下落上界',rnum(q,17,3),'mm','150 g，单腕伸出 218 mm')]:
  kpi(x,174,252,l,v,u,teal if x!=603 else red,msg)
 head(48,301,'收紧后的读数上限或下限')
 table(48,323,[134,113,107,139],['量测项','示例读数','假定误差 ±','最差侧'],[
  ['总侧隙 / µm','19','1','22'],
  ['加载偏置 / µm','34','2','38.182'],
  ['鼻宽 / µm','464','2','466'],
  ['运动件 / g','1.76','0.02','1.78'],
  ['有效回位力 / N','2.40','0.05','2.35'],
  ['回位响应 / ms','9.50','0.20','9.70']],33,13,(1,2),(1,2,3))
 head(579,301,'部分对照    /    有时间余量仍可能拒绝')
 table(579,323,[159,93,80,111,119],['假设组合','余量 ms','失捕数','下落 mm','判定'],[
  [trial[j][0],rnum(trial[j],15,4),trial[j][16],rnum(trial[j],17,3),'条件内' if trial[j][17] else '拒绝'] for j in (0,12,1,2,4,5,10)],33,12.5,(2,),(1,2,3))
 para(49,570,'总侧隙另留 2 µm，基准情景两面各 1 µm。偏置取带载读数和导套摆动推算的较大者，再计不均匀磨损引起的中心偏移。',490,13.5,ink,1.54)
 para(580,601,'双面合计相同的磨损，集中在单面达到 2 µm 就要停用。结果留空表示不能采用位移上界。',557,13.5,ink,1.54)
 note(48,665,1093,'力学边界与允许运行是两次判断','原配组上限 9.111 mm 为设计边界对照。偏置达到 40 µm、总侧隙达到 24 µm 或折算回差达到 70 µm 时，浏览器和单片机自检都按停用处理。仿真记录不构成真实动作许可。',90,True)
 chapters(m,s,fsum,orders,err,nc)
def chapters(m,s,fsum,orders,err,nc):

 page('02   防坠','锁舌强度和磁吸力要一起核算','加厚锁舌会缩短入槽时间窗，增加弹簧力又会提高退爪吸力要求。按配组后的同一几何和载荷复核。','W35-strength.csv   /   W35-refine.csv   /   W35-wound.csv   /   W35-coil.csv   /   W35-open.npz   /   W35-hold.npz')
 for i,(key,title,desc) in enumerate([('W38','锁舌  /  等效应力','接触宽 0.42 mm，图示峰值 272.23 MPa'),('open','退爪  /  磁通密度','轴隙 1.245 mm   ·   546 安匝'),('hold','保持  /  磁通密度','轴隙 0.125 mm   ·   136 安匝')]):
  x=48+370*i;head(x,191,title);field(key,x,211,352,242)
  tx(x,478,desc,12,gray,maxw=348)
 r3=[a for a in rows('W35-strength')+rows('W35-refine')if a[0]=='3']
 r2=[a for a in rows('W35-strength')if a[0]=='2']
 tx(48,526,'W38-C  /  40Cr 候选',17,navy,True)
 para(48,546,f'按 29.24 N 切向设计力计算。计入窄接触带和最小截面后，二维上界 {max(float(v[9])for v in r2):.1f} MPa，三维上界 {max(float(v[9])for v in r3):.1f} MPa。785 MPa 是拟验收的材料屈服指标，仍须做热处理与冲击验证。',348,13.4,ink,1.53)
 tx(419,526,'电磁与排线',17,navy,True)
 para(419,546,'两组网格取较小值，退爪吸力 3.581 N，所需 3.487 N。保持吸力 7.088 N，所需 4.891 N。弱磁材对照达不到要求。静态曲线采用假设磁性参数，未覆盖涡流和迟滞。',346,13.4,ink,1.53)
 tx(789,526,'13 层交错  /  408 匝',17,navy,True)
 para(789,546,'裸线 0.200 mm，含漆最大外径 0.226 mm。原 12 层方案出现重叠，改排后截面最小余量仅 5.2 微米。必须验证跨层、起绕、焊点绝缘和热态电阻。',347,13.4,ink,1.53)
 link(49,729,'40Cr 材料渠道   ↗','40CR');link(419,729,'益利素勒   线规表   ↗','E180D');link(789,729,'中国境内生产与销售联络   ↗','E180',313)
 page('03   供电与保护','退爪电流必须尽快消退','E10 的行为模型把慢续流、双高侧异常和钳位故障分别注入。电流降到 10 mA 仅是电气参照点。','E10/drop.csv   /   E10/peak.csv   /   E10/plain.csv   /   W35-linkage.csv   /   decay.py')
 kpi(48,175,262,'峰值电流目标','1.36','A',teal,'允许偏差 ±0.02 A，峰段 ≤60 ms')
 kpi(321,175,262,'保持电流目标','0.342','A',teal,'允许偏差 ±0.008 A')
 kpi(594,175,260,'合格电气案例最慢','3.511','ms',teal,'要求整套机构 ≤10 ms')
 kpi(874,175,262,'双高侧短接','18.551','ms',red,'无法满足失电时间条件')
 graph(48,293,547,286,[series('E10/peak',1,'快速退磁',teal),series('E10/plain',1,'慢续流',red),series('E10/hold',1,'保持后退磁',blue)],20,1.6,'电流 / A','时间 / ms')
 er=[lookup('E10/drop',id)for id in ['peak','hold','H1_short','TVS_short','both_short','all_short']]
 table(623,294,[160,83,87,85,104],['情景','初始 A','耗时 ms','管压差 V','时限判据'],[[title,rnum(r,5),rnum(r,9,3)if r[9]!='未衰减'else'持续',rnum(r,14),'电气内'if '预算内'in r[-1]else'禁止']for title,r in zip(['峰段释放','保持段释放','单高侧短接','一路钳位短路','双高侧短接','所有开关短接'],er)],36,12,num=(1,2,3))
 para(625,570,'假设 55 mH 等效电感。62 组中有 59 组落入电气时间预算，最大器件压差约 64.52 V。双高侧与全短路是不同失效路径。',510,13,gray,1.5)
 note(48,632,1093,'实测前不能把电气时间当成锁止时间','失电到弹簧净回位力达到 2.30 N 的整段时间须计入控制延时、线圈剩磁、回路寄生、动铁卡滞和温度影响。峰段约 19.04 W，保持约 1.225 W。驱动器、电流调节和双通道切断还需要独立验证。',96,True)
 link(50,757,'TI   DRV110PWR   ↗','DRV110');link(302,757,'金升阳 24 V 前级   ↗','BOOST')
 page('03   供电与保护','回灌支路需要独立切断与局部钳位','XR24 设置两个独立泄放支路。比较器、基准、驱动、功率管和外接电阻共同限压。主回路失联时仍需就地保护。','power/XR24.kicad_pcb   /   power/XR24.kicad_sch   /   spice/test.csv   /   normal.cir   /   both.cir')
 pic('XR24',48,175,516,336)
 tx(50,532,'XR24   /   120 × 76 mm   /   2 oz 设计假设   /   双支路',13,teal,True)
 graph(590,170,550,323,[series('spice/normal',1,'4 A',teal),series('spice/both',1,'11 A',red)],15,16,'星点电压 / V','时间 / ms',ymin=12,ref=[14.8])
 tx(637,520,'虚线为 14.8 V 撤销执行器许可的阈值。两次脉冲各 10 ms。',12.5,gray)
 q=[lookup('spice/test',k)for k in ['normal','both','overload','blindA','isolated_drive','local_TVS']]
 table(48,563,[175,85,85,105,99],['场景','回灌 A','星点 V','驱动节点 V','全网峰 V'],[[n,a[1],rnum(a,7),rnum(a,10),rnum(a,11)]for n,a in zip(['常规脉冲','双路参与','过载','A 路检测丢失','驱动孤岛反例','局部钳位对照'],q)],26.8,12,num=(1,2,3,4))
 note(616,563,525,'孤岛故障不能只看星点','驱动与中央保护断开时，理想化寄生模型可产生约 300 V 的数值尖峰，实际值未知。局部钳位对照降至约 17.35 V，仍须复核能量、器件耐压、热量、分断和线束布置。',131,True)
 link(618,737,'立创   IRF3205PBF   ↗','SW');link(872,737,'立创   TC4420CPA   ↗','DRV')
 page('03   供电与保护','阈值调低后，还要检查两路的动作次序','同一套扩展偏差下，比较五种分压网络。每套每路各扫 1,024 个端点。温漂按 50 K，基准与失调合计按 ±42 mV，偏流按 ±525 nA。','tune/design.csv   /   tune/bounds.csv   /   tune/test.csv   /   switches/test.csv   /   damping/test.csv')
 design=rows('tune/design')
 head(48,192,'动作上限和下限之间还剩多少余量')
 table(48,213,[59,82,100,97,88,111],['方案','11 A 峰值 V','次序余量 mV','退出余量 mV','回差 mV','处置'],[[r[0],rnum(r,11,3),rnum(r,7,1),rnum(r,8,1),rnum(r,9,1),r[14]]for r in design],31.5,12,(5,),(1,2,3,4))
 para(48,414,'次序余量取 B 最低触发值减 A 最高触发值。退出余量取 A 最低退出值减满电电压 12.6 V。T1 至 T3 在不利组合下可能反转。T0 沿用原电阻，偏差条件比前页更宽。',528,13)
 graph(609,171,533,296,[series('tune/T0_p11',1,'T0',red),series('tune/T4_p11',1,'T4',teal)],15,16,'星点电压 / V','时间 / ms',ymin=12,ref=[14.8])
 tx(653,496,'11 A 持续 10 ms。虚线为 14.8 V 锁停线。',12.5,gray)
 head(48,530,'T4 的电压下降了，开关次数仍然过高')
 a4=lookup('tune/test','T4_p4');dr=rows('damping/test')
 kpi(48,555,248,'T4  /  4 A 持续 10 ms',f'{int(a4[21]):,}','次',red,'A 路在不利组的开通次数')
 kpi(329,555,245,'对照  /  4 A 持续 2 ms',f'{int(lookup("damping/test","bare_82_4")[44]):,}','次',red,'相同输出模型，未加滤波')
 kpi(608,555,245,'T5  /  4 A 持续 2 ms',lookup('damping/test','both_82_4')[44],'次',teal,'与左列同为 82 mΩ 串阻')
 kpi(881,555,244,'T5  /  64 组漂移',str(sum(int(r[46])>0 for r in dr if r[0].startswith('drift'))),'组异常',red,'各有 26 个不足 1 µs 的短脉冲')
 note(48,660,532,'T4 使用独立取值的电阻网络','A 路为 44.2 kΩ、10.2 kΩ、2.2 MΩ，B 路为 46.4 kΩ、10 kΩ、1 MΩ。91 组瞬态和 86 组功率管试验分别保留。',99)
 note(606,660,534,'对照只在同模型、同脉宽下成立','T5 的 185 组试验加入开集电极灌电流约束。短脉冲可能增加开关损耗。限压达标仍需同时检查动态与故障行为。',99,True)

 page('03   供电与保护','T6 用双串并联滤波，仍需检出潜伏故障','从板后向前看，已按实际焊盘坐标做水平镜像。每组四只电容同值，两只串联成一条支路，再将两条支路并联。','stable/back.svg   /   stable/pads.csv   /   stable/verified.csv   /   stable/cases.csv   /   stable/test.csv')
 pic('back',48,177,547,313)
 head(620,197,'310 组试验中的五种重点情景')
 z=rows('stable/test')
 subset=[lookup('stable/cases',g) for g in ('独立偏差','元件漂移','寄生耦合','单故障','双故障')]
 table(620,218,[104,62,104,249],['情景','组数','最高值 V','组内处置'],[[r[0],r[1],rnum(r,2,3),txt] for r,txt in zip(subset,['三档电量，11 A 持续 10 ms','未见短于 1 µs 的脉冲','附加寄生取 0 至 18 pF','逐位开路或短路，均须停用','4 例超压，另有 2 例输入超窗'])],32,12.5,(1,2,3),(1,2))
 para(621,427,'另有 40 组基线重放、12 组功率管对照及 42 组反馈值比较。三轮板卡的 160、166、192 个电气脚位分别比对，当前 KiCad 规则内无报错。',517,13)
 graph(46,502,550,252,[series('stable/T6_pair9S',1,'C9 与 C10 同时短路',red)],9,18,'星点电压 / V','时间 / ms',ymin=12,ref=[14.8])
 note(620,518,520,'单故障的电压正常，也要停止使用','64 个单故障工况均未超过 14.8 V，但一个潜伏故障会让下一次损坏更危险。现有检测尚不能保证识别所有故障。',100,True)
 note(620,631,520,'双短路使整条支路失效','左图注入 11 A、4 ms 反向电流。电压超过 17 V。应独立验证硬件断开、驱动侧能量吸收、故障指示和人工排故后重启。图板一致性检查不能替代这些试验。',124,True)

 page('03   供电与保护','四个诊断信号相同，电容也可能已经损坏','T6 比较 J3 与 J6 各自的 PG_RAW 和 ACT。输入端均假设高阻，1.25 V 用于本页二值比较。主控未实装此诊断链，禁止将读数直接用作运动许可。','observer/cases.csv   /   observer/compare.csv   /   observer/summary.csv   /   observer/frames.csv   /   terminals.csv')
 head(49,192,'同一事件换 16 个采样起点')
 trials=[q for q in rows('observer/summary')if q[0]=='单故障'and q[1]=='1.25']
 table(48,214,[100,97,109,121,108],['周期 µs','样本数','码流相同','整组相同','统计超窗'],[[a[j]for j in (2,4,6,7,9)]for a in trials],35,13,(),(0,1,2,3,4))
 para(49,410,'每个周期按 64 个单故障和 16 个起相计算，共 1,024 次比较。码流相同指四路的每一位都与同起相的健康对照一致。整组相同按 16 个起相全部相同的故障数量计算。',531,13)
 head(611,192,'以 4 A 时的 C24 短路为例')
 z=next(q for q in rows('observer/frames') if q[:4]==['T6_C24S_4','1000','1.25','0'])
 assert z[4]==z[5]
 for j in range(2):
  y=214+j*127
  box(610,y,530,116,'#f1f5f5')
  tx(625,y+23,'健康'if not j else'故障',13,navy,True)
  for k,label in enumerate(('PG A','PG B','ACT A','ACT B')):
   tx(670,y+23+k*23,label,12,gray,False)
   for i,code in enumerate(z[4+j]):
    box(724+i*81,y+10+k*23,76,16,teal if int(code,16)&(1<<k)else'#d6e3e1')
 tx(616,486,'深绿为高电平。图中每列间隔 1 ms，健康、故障两组完全相同。',12.5,gray)
 head(49,526,'采样更快，仍然无法凭这四路判定健康')
 note(48,549,535,'逐点不同与可诊断是两件事','2 µs 的 1,024 次比较里没有完全相同的码流。把两路活动次数、跳变次数与供电异常次数放到 17 组健康参数的统计范围内比较，只有 320 次超出范围。其他样本仍可与正常漂移混淆。',137,True)
 note(607,549,532,'每个负载分别建立健康对照','4 A 与 11 A 各持续 5 ms，另设 11 A 持续 4 ms。共 51 组健康和 72 组故障，三档接收门限、四个采样周期。星点电压另行统计。测量带宽、噪声、隔离与接收电路仍需实测。',137)
 tx(49,729,'情景只描述指定模型下的漏读。任何已知故障都应撤销许可，禁止依据采样频率或该组数值判断真实检出率。',14,red,True)
 tx(49,757,'操作    /    回灌保护 → 诊断可见性、四路采样回放。切换起点和采样周期，观察同一电容故障如何消失在采样间隙内。',13,gray)

 page('03   供电与保护','T7 将每组改为三条支路，每条串联三只电容','11 A、4 ms 的同条件试验中，T6 的同串双短路都超过 17 V。T7 的八组双故障复演均低于 14.8 V，仍按已知故障停用。','triple/pairs.csv   /   triple/test.csv   /   triple/summary.csv   /   triple/equivalence.csv   /   tools/sim24/triplet.py')
 graph(46,170,540,302,[series('stable/T6_pair9S',1,'T6',red),series('triple/T7_match0S',1,'T7',teal)],9,18,'星点电压 / V','时间 / ms',ymin=12,ref=[14.8])
 tx(79,505,'A 路对地，C9、C10 短路。虚线为 14.8 V。',13,gray)
 pair=[a for a in rows('triple/pairs')if a[1]=='同串双短路']
 head(605,196,'同串双短路的最高电压')
 table(604,219,[92,109,105,119,110],['支路','T7 位号','T6 峰值 V','T7 峰值 V','下降 V'],[[a[0],a[3],*[rnum(a,i,3)for i in (4,5,6)]]for a in pair],34,13,(),(2,3,4))
 para(605,406,'两条支路各断开一只时，T6 有两组输入越过模型工作窗。T7 这四组仍保留第三条通路。三个同串元件同时短路的四个反例都超过 17 V。',532,14)
 head(49,549,'单处和两处开短路，共 2,592 个组合')
 kpi(49,571,253,'电气等效类','56','类',teal,'无中间耦合、同值才可合并')
 kpi(324,571,265,'T7 实际求解','380','次',teal,'包括漂移、极端工况和反例')
 kpi(601,571,262,'56 类叠加偏差峰值',rnum(lookup('triple/summary','叠加偏差故障'),3,3),'V',teal,'9.6 V、11 A、5 ms、附加 8 pF')
 kpi(890,571,248,'同串三处短路峰值',rnum(lookup('triple/summary','三级失效反例'),3,3),'V',red,'三颗故障可使整条通路失效')
 note(48,668,1093,'等效归类有适用条件','每只电容可开路或短路，单处 72 种，两处 2,520 种。只有同一滤波组内等值且中间节点无额外负载时，才按串内位置和整串顺序互换。未涵盖跨焊盘桥连、共同污染、批次不一致及全部不对称寄生。',96,True)

 page('03   供电与保护','停机指令不能证明主回路已经断电','预充在有残余负载或电池欠压时可能失败。K0、K1、Kp 的八种触点组合中，有三种组合会保留电池通路。','offboard.csv   /   terminals.csv   /   precharge.csv   /   power-faults.csv   /   weld.csv   /   bleed.csv')
 textboxes=[('受保护成品电池','3S / 57.72 Wh'),('总电切断 K0','硬线许可约束'),('K1 与预充 Kp','预充电阻 10 Ω'),('XP24 分配','主支路熔丝'),('驱动与 XR24','局部能量回路')]
 for i,(name,sub) in enumerate(textboxes):
  x=48+i*222;box(x,181,202,78,navy if i in (1,2)else mist)
  tx(x+101,211,name,14,white if i in(1,2)else navy,True,'c')
  tx(x+101,238,sub,12,'#b4dad1'if i in(1,2)else gray,False,'c')
  if i<4:tx(x+212,226,'→',15,teal,True,'c')
 head(48,315,'预充扫描  /  合计 2,160 组')
 r=rows('precharge');pc=[]
 for name in dict.fromkeys(v[0]for v in r):
  tr=[a for a in r if a[0]==name];cc=Counter(v[-1]for v in tr)
  pc.append([name,len(tr),cc['允许'],cc['预充超时'],cc['接管时欠压']])
 table(48,341,[118,87,84,112,133],['设计','扫描数','允许','超时','接管时欠压'],pc,37,13,(2,),(1,2,3,4))
 para(49,481,'模型给出 10 Ω 方案具备更宽的启动窗口。预充阶段必须隔离驱动与大负载，核对实际压差与触点回读。启动失败时锁停，不绕过预充。三路继电器与独立比较通道仍为接口方案。',529,14,ink,1.6)
 head(615,315,'触点粘连故障组合')
 table(615,341,[70,70,70,103,107,105],['K0','K1','Kp','电池路径','星点 V','硬线许可'],[[*r[:3],r[4],rnum(r,5), '撤销']for r in rows('weld')],28,12.5,num=(0,1,2,4))
 tx(616,619,'0 表示正常打开，1 表示触点粘连。母线衰减须另测。',12,gray)
 note(48,655,1093,'故障后的复位条件','任一保护触发，撤销动作许可并保持锁停。故障消除、能量隔离、残压实测及人工确认后才能进入下一次授权。两只 3.9 kΩ 泄放电阻在 2,200 µF 和 12.6 V 时降至 1 V 约需 11 秒，仅为理想估算，禁止据此判断无电。',98,True)
 page('03   供电与保护','控制板锁定到乐鑫 N16R8 的 v1.1 版','A1 两排各 22 针。已用中文原厂定义逐针核对 PCB、原理图网络和信号表。采购前仍须确认实发版本。','pins24.csv   /   native.csv   /   build24.csv   /   flash24.csv   /   board-review.csv   /   firmware/sim24')
 pic('XL22',48,174,263,404)
 pic('XP24',334,174,362,146)
 table(330,349,[90,65,68,65,93],['板卡','位号','针脚','网络','异网距 mm'],[[r[0],r[1],r[2],r[3],r[7]]for r in rows('board-review')],33,12,num=(1,2,3,4))
 para(332,506,'三板共 442 个电气脚位，另有 12 个机械安装孔。原生规则检查和网表已复核。实际载流、温升与板厂工艺尚待验证。',373,13.3,gray,1.5)
 head(742,193,'针位约束')
 pins=[('35 / 36 / 37','留给八线存储器'),('38','v1.1 板载 RGB，外部留空'),('48','SCL，不能混装旧板'),('19 / 20','保留给原生 USB'),('39 至 42','编码器输入，外部 JTAG 互斥'),('47 / 21','运行许可与停止反馈'),('0 / 3 / 45 / 46','不接负载，保留启动配置')]
 table(742,219,[131,268],['GPIO','分配或限制'],pins,32,12.8,(3,))
 link(743,516,'乐鑫 v1.1 用户指南   ↗','MCU11',185);link(941,516,'贸泽中国   N16R8   ↗','MCU',184)
 tx(745,557,'排针距 2.54 mm，双排中心距 22.86 mm。',12.5,gray)
 note(48,614,1093,'单片机自检和真机控制的边界','主机运行 64 项独立 C++ 自检，覆盖控制周期、传感器陈旧、触点冲突、失电、热保护和复位。ESP32-S3 版本已交叉编译，检查过镜像头与六个分区。程序没有电机、制动器或继电器输出。未烧录，未测试真实中断延时和故障响应。',128)


 page('03   供电与保护','三块板已用 KiCad 8.0.9 复核','启用完整严重度、全部走线错误与图板比对。供电标志只表明假定来源，另用断线反例验证检查能够识别缺失的供电路径。','kicad.csv   /   kicad-input.csv   /   kicad-faults.csv   /   kicad-netlist.csv   /   kicad-before.csv   /   kicad-before.zip')
 rowsk=rows('kicad')
 table(48,176,[97,113,114,131,127,133,120,128,130],['板卡','引脚','封装及孔','ERC 错误','ERC 警告','DRC 错误','DRC 警告','未接通','图板差异'],[[r[0],*r[2:10]]for r in rowsk],37,13,num=range(1,9))
 head(48,377,'修订前的记录')
 p=rows('kicad-before')
 hist=[('项目元件库',['lib_symbol_issues','lib_footprint_issues'],'随项目交付本地库和索引'),('网名差异',['net_conflict'],'补根页与空脚网名'),('引脚离格',['endpoint_off_grid'],'符号对齐到 1.27 mm 网格'),('额外封装',['extra_footprint'],'标明纯机械安装孔'),('走线悬空',['track_dangling'],'移除两段 4 mm 顶层支线')]
 table(48,403,[133,105,280],['类别','原始条数','修订内容'],[[key,sum(int(r[4])for r in p if r[2]in ids),explain]for key,ids,explain in hist],34,12.8,num=(1,))
 head(599,377,'16 个故障副本与路径对照')
 forced=rows('kicad-faults')
 table(599,403,[83,139,104,98,118],['板卡','DRC 断线','缺供电源','路径断开','检出 / 注入'],[[r[0],*[sum(1 for a in forced if a[0]==r[0]and a[1]==kind)for kind in('原生 DRC','原生 ERC','路径复核')],str(sum(a[0]==r[0]and a[-1]=='检出'for a in forced))+' / '+str(sum(a[0]==r[0]for a in forced))]for r in rowsk],34,13,num=(1,2,3,4))
 para(601,560,'六个故障副本用原生 CLI 检查。另在内存中逐一断开四个熔丝、四只隔离二极管与两个限流电阻的引脚，独立检查供电路径。',538,13,gray)
 note(48,644,1093,'本项不能替代实物电气验证','库中封装来自本次设计的尺寸和引脚假设。未用规则排除项消除告警。图板相符只表明两份逻辑定义一致，仍要核实订货后缀、封装引线、电子负载、熔丝分断、开关瞬态和端子温升。外部双路安全链尚未定型。',105,True)
 page('03   供电与保护','授权撤销后，有三种触点组合仍会带电','联动 1 ms 电源模型和 20 ms 动作模型。左肩以每秒 0.8° 转动，在 0.432° 位置注入故障，撤销动作许可并记录电池通路。','recovery.csv   /   recovery-trace.csv   /   power-faults.csv   /   web/recovery24.mjs   /   tools/sim24/restore.mjs')
 pic('docs/SIM24/recovery.png',48,171,570,392)
 rr=rows('recovery')
 table(644,182,[172,101,101,123],['故障输入','14 s 后 V','电池路径','故障中复位'],[[r[0],rnum(r,3,3),r[4],r[5]]for r in rr],33,12.4,num=(1,))
 head(49,606,'在验证台的“断电复位”页复现')
 para(49,622,'点击“授权转肩”，选择“K0 与 Kp 粘连”，注入故障。快进 14 秒，再请求复位。母线仍接近电池电压，程序拒绝复位。模拟隔离排故、放电后再复位，旧指令会清除，需要重新授权。',551,14,ink,1.65)
 note(644,585,497,'停止指令与机械下落要分开看','这里记录的是动作许可和指令位置。机构失电后的实际惯性与跌落上界见防坠章节。两路电压、接点和温控反馈均为仿真假设。计时不能证明无电，不能据此操作真实设备。',148,True)
 page('04   装配与寿命','散装最差组合仍有 36 条尺寸链超界','每条按散装与量测选配分别取边界，并各做 10 万次敏感性抽样。下表列选配后的计算范围。实际工艺能力尚未测定。','tolerance.csv   /   stacks.csv   /   ligament.csv   /   interference.csv   /   sweep.csv   /   rotors.csv')
 selected=[a for a in rows('tolerance')if a[3]=='选配'];assert len(selected)==38
 for j in [0,1]:
  vals=selected[19*j:19*(j+1)]
  def rng(a,b):return '%g – %g'%(float(a),float(b))
  table(48+553*j,175,[53,186,58,124,119],['编号','复核尺寸','单位','目标区间','选配最差范围'],[[a[0],a[1],a[2],rng(a[4],a[5]),rng(a[6],a[7])]for a in vals],25,11.5,[i+1 for i,a in enumerate(vals)if a[0]in('W1','C1','C2','C9','H2','H8','S3','T2')])
 tx(49,706,'装配检查',14,teal,True)
 para(147,690,'基础总成共 407 个实例。名义静态检查、437 个离散姿态、144 个转动位置未发现新增实体交叠。局部止跌器另做双侧替换与行程扫描。最薄平面余肉在 W39 隔套，约 0.50 mm，仍须核局部压溃、装配力和活动线束扫掠。',979,13.5,ink,1.55)
 page('04   装配与寿命','量具误差会改变 15 项选配判定','将原选配端点视为读数，预留一份假设总误差。收紧 15 项读数范围，另为 W1 留 0.015 mm 磨耗。保留原图纸的设计限值。','bands.csv   /   fit-plan.csv   /   fit-links.csv   /   XL650-24.xlsx   /   fitplan.py')
 fp=rows('fit-plan'); narrow=[r for r in fp if r[14]!='保留']
 head(48,191,'需要单独处理的 16 项    /    单位见表')
 table(48,212,[55,167,48,123,79,135],['代号','特性','单位','建议读数','误差 ±','计算范围'],[
  [r[0],r[1],r[2],rng(r[5],r[6]),r[7],rng(r[10],r[11])]for r in narrow],29,11.6,(1,5,6,15),(4,))
 head(682,191,'两种误差假设下的逐项复核')
 table(682,212,[159,98,96,104],['采用范围','基准覆盖','误差加倍','总项数'],[
 ['原选配端点','23','18','38'],['收紧并预留磨损','38','30','38']],33,12.3,(2,),(1,2,3))
 head(682,352,'七组关联关系    /    共 172 种端点组合')
 fl=rows('fit-links')
 table(682,375,[170,67,65,155],['核对量','单位','组合','最差范围'],[[r[0],r[1],r[2],rng(r[3],r[4])]for r in fl],29,11.9,(),(2,))
 note(682,629,457,'误差翻倍后的反例','仍需收紧的八项为 '+ '、'.join(r[0]for r in fp if r[13]=='拒绝')+'。实际量具、现场重复性及工艺稳定性均未证实。',108,True)
 tx(49,738,'工作簿的“量测选配”页可填入最小读数、最大读数和总误差。',13,gray)
 page('04   装配与寿命','六类易损件分别计数，先到限的先停用','取配送回放的行程、夹持和举升记录合成 20 万单载荷谱。本页为原限值对照。收紧配组后，W11、C02 应取下一页更早的节点。','maintenance.csv   /   wear.csv   /   service.csv   /   shims.csv   /   guide-care.csv   /   life.py')
 mr=[r for r in rows('maintenance')if r[2]=='1']
 table(48,179,[64,140,116,108,123,92,450],['位号','可换件','到限估算单数','首检单数','预约换件单数','10万单批次','提前停机及换件条件，单位 mm'],[[v[0],v[1],*[f'{int(v[i]):,}'for i in (3,4,5,6)],v[8]]for v in mr],41,12.4,(2,3),(2,3,4,5))
 head(48,516,'腕导带  /  载荷假设改变换件频率')
 case=[r for r in rows('guide-care')if r[0]=='分段仿真'and r[1]=='1' and r[3]=='100000']
 table(48,540,[114,108,88,75,137],['策略','换条批次','加垫次数','早停单','峰值间隙 mm'],[[r[2],r[6],r[7],r[10]or'—',rnum(r,8,4)]for r in case],33,12.4,(3,),(1,2,3,4))
 para(49,689,'上述分段模型按实际任务估算腕载。主表使用恒载保守法，不能把分段结果直接用作延长维护周期的依据。',519,13,gray,1.55)
 note(606,504,535,'导带与背衬必须同级配组','背衬每轮按 0.015 mm 级差补偿，累计不超过 0.10 mm。逐面复测自由侧隙与全程阻力，再决定补偿或成对更换。重配后要核对锁舌啮合、夹宽和限位。补偿不会恢复磨损材料。',135)
 para(609,655,'磨耗模型采用 Archard 关系，按磨耗系数 1、3、10 倍比较。实际粉尘、地毯、润滑和温度都可能提前触发检修。表内超出 20 万单的估值属于数学外推。',528,13.4,ink,1.55)
 page('04   装配与寿命','收紧装配后，首检时间也要提前','在 96 单回放基础上按同一随机种子重采样。以下两项先扣除磨损增量的测量误差，再按单次最大行程计算首检与预约时间。','fit-service.csv   /   fit-events.csv   /   C02-pack.csv   /   C02-exchange.csv   /   intervals.py   /   exchange.py')
 def ints(v):return f'{int(v):,}'
 fs=rows('fit-service')
 table(48,177,[128,89,118,117,123,118,121,124,154],['部位','磨耗倍率','预留 µm','误差 ± µm','可用 µm','首检 / 单','预约 / 单','20万单换件','峰值含误差 µm'],[
  [r[0]+'  '+('腕导带'if r[0]=='W11'else'铜导套'),r[2]+' ×',*[f'{float(r[i])*1000:g}'for i in(4,5,6)],*[ints(r[i])for i in (7,8,9)],f'{float(r[11])*1000:.4f}']for r in fs],33,12.4,(1,4),(1,2,3,4,5,6,7,8))
 para(48,423,'单次最大磨耗下，达到可用量的 30% 首检、70% 预约维护。表中预防换件批次采用逐单虚拟计数，下一单将达到 80% 时先更换。实际检查或故障触发可更早。',1091,13.4,gray,1.55)
 head(48,502,'C02 专业返修与整套更换    /    元')
 co=next(a for a in rows('C02-exchange')if a[:4]==['1','0.8','4','200000'])
 table(48,525,[136,93,99,83,129],['更换范围','低位','中位','高位','20万单中位'],[[r[0],*r[1:4],co[8+i]]for i,r in enumerate(rows('C02-pack'))],36,13,(2,),(1,2,3,4))
 para(49,649,'假设一侧承担所有任务，每单退爪 4 次、导套侧压力 0.8 N。按基准系数计算，20 万单预防更换 3 批。整套材料每批多 113 元。未计返修工时、运费、计量与其他耗材。',533,13.3,ink,1.55)
 note(618,489,523,'给普通玩家的更换边界','W35-C 预配总成是按图定制设想。专业返修需要重新配磨铜套与锁舌。整组更换仍需厂商留下配组和检验记录，恢复后核偏置、入槽和净回位力。单靠次数无法证明止跌有效。',129)
 note(618,633,523,'0.25 µm 的磨损误差假设仍待验证','首检试算要求证明这种测量能力或等效的独立检验。若无法完成，应保持停用。弹簧、卡滞和热退磁有独立的失效条件。',105,True)
 page('04   装配与寿命','弯折、疲劳和弹簧寿命分别看最差条件','疲劳采用线性损伤累积，弯折采用丝径与回环曲率估算。载荷倍率和参考强度是假设，不能推导真实保修期。','fatigue.csv   /   W35-spring.csv   /   flex.csv   /   harness.csv   /   aged-fall.csv')
 head(48,194,'20 万单  /  梁系疲劳筛查')
 fr=[a for a in rows('fatigue')if a[1]=='200000']
 fil=[a for a in fr if a[2]=='1']
 table(48,219,[103,121,109,104,98],['位置','名义峰幅 MPa','名义损伤','1.5 倍','2 倍'],[[r[0],rnum(r,4,2),rnum(r,6,5),*[rnum(next(a for a in fr if a[0]==r[0]and a[2]==q),6,4) for q in ('1.5','2')]]for r in fil],30,12,num=(1,2,3,4))
 head(610,194,'20 万单  /  线束动态回环')
 rr=[a for a in rows('flex')if a[1]=='200000'and a[4]in('10','18')]
 table(610,219,[116,111,104,91,109],['位置','弯曲半径 mm','循环数','损伤比','自由段 mm'],[[r[0],r[5],f'{int(r[7]):,}',rnum(r,9,4),r[10]]for r in rr],32,12,num=(1,2,3,4))
 para(49,548,'损伤比 0.5 是内部预警线。数值较小只代表该等效载荷谱下的结果。齿根、焊点、压接端、胶层和塑料蠕变需独立试验。',531,13.4,gray)
 para(612,548,'头部 2 mm 线束的 10 倍径对照超界。18 倍径时半径为 36 mm，预留自由段 190 mm。13 路固定线段的最小净距约 1.0 mm，活动段需另核动态摆动。',528,13.4,ink)
 note(48,657,1093,'W35-C 压簧还需疲劳选材','每单按四次升降，20 万单约 80 万次动作。线径 0.40 mm、中径 2.4 mm、17 有效圈，名义剪应力约 333 至 502 MPa。Goodman 模型在部分材料假设下达不到 1.2 倍余量。需核批次强度、压并、松弛和行程内回位力。',97,True)
 page('05   整机任务','越障能力受限于履带扭矩与接地条件','测试覆盖 0.15、0.20、0.24 m/s 三个速度及空载和 150 g 两种负载。每个高度共六种工况，是条件覆盖数。','track.csv   /   drive-margin.csv   /   n20.csv   /   T01-FE.csv   /   drives.py')
 box(48,179,514,297,mist);pic('rollers',63,186,481,277)
 tx(48,502,'轮芯、轮轴与隔套   /   移除带芯及覆层后观察',13,teal,True)
 ta=rows('track')
 head(601,195,'门槛高度与通过组数')
 scores=[]
 for design,motor in sorted(set((r[0],r[3])for r in ta)):
  ns=[]
  for step in (15,20,25,30,35,40):
   test=[r for r in ta if r[0]==design and r[3]==motor and int(r[4])==step]
   ns.append(str(sum(r[5]=='通过'for r in test))+' / '+str(len(test)))
  scores.append([design+'   '+motor,*ns])
 y=table(601,220,[103,72,72,72,72,72,78],['版次 / N·m','15 mm','20 mm','25 mm','30 mm','35 mm','40 mm'],scores,35,12,[i for i,r in enumerate(scores,1)if r[0]=='D24   0.88'],(1,2,3,4,5,6))
 para(603,y+22,'D24 采用斜切侧板。以 0.88 N·m 的短时上限，25 和 30 mm 均覆盖六种工况。35 mm 有失败，40 mm 不通过。降低到 0.60 N·m 会失去目标能力。模型尚未包含真实橡胶滞后、跑偏或脱带。',537,14,ink,1.56)
 note(49,556,522,'FIT0403 主驱动','12 V、90 比 1、空载 122 rpm。厂家给出的堵转转矩不能当连续工作转矩。需要在低电压、热机和反复跨障时记录电流、速度与打滑，核对轴长、键接和紧固。',145,True)
 note(599,556,542,'升降和夹持电机','新永泰 JGA12-N20-12300 暂按 210 比 1、12 V 编码版评估。298 比 1 在低电压时可能达不到卷扬速度。厂商转矩单位、带载速度与间歇温升有待确认。',145)
 link(50,740,'DFRobot 中国   FIT0403   ↗','FIT',250);link(328,740,'履带节线候选   ↗','BELT');link(601,740,'深圳新永泰    /    N20   ↗','N20',244)
 page('05   整机任务','堵风和持续制动会提前触发保护','8 小时为热模型的时间跨度。越界后继续积分只为观察危险趋势，正常控制在第一次超限时撤销许可。','thermal-trace.csv   /   thermal24.csv   /   energy.csv   /   range.csv   /   airflow.csv   /   energy.py')
 tr=rows('thermal-trace')
 def temp(k,col):
  seq=[a for a in tr if a[0]==k]
  return k,[float(r[1])/3600 for r in seq],[r[2]for r in seq],col
 graph(48,177,536,305,[temp('室内',blue),temp('导风优化',teal),temp('堵风',red)],8,85,'机内温度 / ℃','小时',ymin=20,ref=[55])
 tx(55,513,'机内空气上限 55 ℃，执行器绕组与板座上限 70 ℃。',13,gray)
 selected=[lookup('thermal24',v) for v in ('室内','夏季','配组保持','高阻','堵风','导风优化','导风优化加制动','连续制动','无节能退爪')]
 table(603,185,[137,66,76,77,78,104],['8 小时情景','环境','机内','板座','绕组','首次越界 s'],[[r[0],r[1],rnum(r,8,1),rnum(r,9,1),rnum(r,10,1),rnum(r,11,1)]for r in selected],31,12,(3,6),(1,2,3,4,5))
 head(48,567,'电池情景  /  标称容量与 0.11 Ω 回路')
 b=[a for a in rows('range')if a[1]=='1'and a[2]=='0.11']
 table(48,591,[120,84,94,90,97,88],['阻力场景','估算单数','时间 min','路程 m','输出 Wh','峰值 A'],[[r[0],r[4],rnum(r,6,1),rnum(r,7,1),rnum(r,8,1),rnum(r,11,2)]for r in b],34,12,(2,),(1,2,3,4,5))
 note(644,558,497,'续航不等于热模型时长','按成品 3S 电池 11.1 V、5.2 Ah 建模，留 20% 余量。负载电压低于 10.2 V 时停止，未计回充收益。内阻、容量衰减、风量和末端执行器功耗均待实测。',155,True)

 page('05   整机任务','连续配送要同时检查落点、接触与拒抓','虚拟房间内逐单授权。识别、规划、动态礼让、夹持、搬运与释放均参与回放。单独的拒抓试验不计入成功订单。','missions.csv   /   runbeam*.csv   /   history.csv   /   camera.csv   /   grasp.csv   /   runyaw*.csv')
 pic('docs/SIM24/dispatch.png',48,172,540,366)
 head(611,192,'D24.10   /   四组配送')
 kpi(611,219,173,'完成 / 计划',f'{len(orders)} / 96')
 kpi(788,219,162,'环境接触',str(nc),'次')
 kpi(951,219,190,'最差落点误差',f'{max(err):.2f}','mm')
 mr=rows('missions')
 table(611,300,[101,62,62,62,65,85,93],['场景','完成','杯子','盒子','礼让','最大 mm','P95 mm'],[[a[1],a[3],a[4],a[5],a[9],rnum(a,12),rnum(a,13)]for a in mr],34,12,(2,),(1,2,3,4,5,6))
 tx(611,495,f'总路程 {sum(float(a[4])for a in orders):.1f} m    /    最近间隙 {min(float(a[9])for a in orders):.2f} mm    /    全组 P95 {np.percentile(err,95):.2f} mm',13,gray,maxw=530)
 head(48,564,'斜放盒子的独立试验')
 yaw=[rows('runyaw'+k+'1_2')[0]for k in ('p8','m12','p21')]
 table(48,585,[91,117,112,105,112],['初始姿态','双帧观测','底盘修正','落点 mm','结论'],[[label,rnum(a,15,3),rnum(a,16,3),rnum(a,8,3),'完成'if a[8]else'停止抓取'] for a,label in zip(yaw,['+8°','−12°','+21°'])],33,12,(),(1,2,3))
 note(611,537,531,'算法恢复范围','早期长序列出现斜放盒子复抓失败。现用两帧顶面拟合，偏角超过 15° 就停止。120 组画面中 88 组允许、32 组拒绝。另做 108 组指尖接触仿真。',103)
 note(611,654,531,'硬件仍有差距','回放使用合成彩色和深度帧，DFR0975 为单目方案。真实深度来源、镜头标定、遮挡与接触反馈待验证。语音指令由文本注入。',103,True)
 link(49,750,'DFRobot 中国   DFR0975   ↗','CAM',248);link(332,750,'奥比中光深度方案   ↗','DEPTH',241)
 page('06   供应与预算','先核性能和境内供货，再比较整机成本','国产优先，进口件可通过中国境内渠道询价。制造商资料可用于复核参数，不能据此确认现货、价格或发货版次。','qualification.csv   /   domestic.csv   /   stage.csv   /   quote-split.csv   /   cash.csv   /   alternates.csv   /   XL650-24.xlsx')
 kpi(48,183,271,'可拆分公开标价',money(fsum),'元',teal,'含组合行里的已标价子件')
 kpi(335,183,271,'估算或待询部分',money(float(s[2])-fsum),'元',red,'需补齐加工、装配及配组报价')
 kpi(616,183,257,'单台耗用中位',money(s[2]),'元',red,'不含人工、设备、认证与额外开模')
 kpi(899,183,242,'单独下单情景',money(rows('cash')[0][7]),'元',red,'按一台覆盖最低订购金额估算')
 head(48,318,'分阶段预算    /    人民币元')
 table(48,341,[151,98,102,105,110],['用途','低位','中位','高位','累计中位'],[[r[0],*[money(r[i])for i in (1,2,3,7)]]for r in rows('stage')],34,12,(6,),(1,2,3,4))
 head(648,318,'50 项用料、服务与加工核对')
 states=Counter(a[4]for a in rows('qualification'))
 table(648,341,[211,60,222],['核对进度','项数','仍需取得'],[[k,v,'实发版本及含税到手价'if '标价'in k else '图纸评估、工装与最小批量'if '定制'in k else '补齐渠道证据和费用明细']for k,v in states.items()],32,12,(),(1,))
 tx(648,565,'108 条境内渠道和支持资料，全部保持未下单。',13,teal,True)
 note(48,607,566,'成本压力集中在双臂与失电保护','主方案低位仍需 5,376.40 元。两项传感器替换同时成功，低位估算为 5,167.72 元，需要重新标定。维持制动器、独立止跌与双通道保护。',111,True)
 note(648,607,493,'最低订购额单独计算','得捷三项单台耗用 55.08 元。按 300 元门槛估算，差额 244.92 元。另询境内相同料号，差额不算材料消耗。',111)
 link(49,754,'得捷中国订购规则   ↗','DGM',218);link(335,754,'立创   LM393P   ↗','CTL',202);link(648,754,'立创   TC4420CPA   ↗','DRV',213);link(906,754,'桑德斯南京   ↗','SMCN',211)
 page('06   供应与预算','进口品牌按国内渠道和料号复核','每种产品只列一次，厂家文档不计作货源。点击下面的型号可查看对应国内入口。品牌、产地、库存所在地和最终供货区域需要分别核实。','imports.csv   /   vendor-orders.csv   /   domestic.csv   /   XL650-24.xlsx   /   tools/sim24/onshore.py')
 scoped=rows('imports')
 for i in (0,1):
  group=scoped[10*i:10*i+10];left=48+554*i
  table(left,180,[55,176,139,170],['项号','国内候选型号  ↗','商品编号','供货依据'],[[r[0],'',r[4],(r[3] if r[2]=='境内型号页'else r[2])]for r in group],30,12.2,())
  for j,r in enumerate(group):
   link(left+64,229+30*j,r[1]+'   ↗',r[6],157)
 head(49,551,'两个页面都写 300 元，计算方式不同')
 table(48,575,[104,97,107,117,109],['渠道','用料额','规则','差额','额外占用'],[[r[0],money(r[2]),r[4],money(r[5]),money(r[6])]for r in rows('vendor-orders')],34,12.6,(2,),(1,3,4))
 note(610,530,531,'16 个型号页、2 个待询系列、2 个备选','优先考虑国内可供货的国产件。进口件按同型号合并境内入口。贸泽方案包括主控 109.52 元和两片退爪控制器 47.80 元。低于免运费条件只另核运费。得捷按独立人民币订单测算，不能跨商家凑单。',143)
 tx(48,702,'单价取计价索引。LM393P、TC4420CPA 以得捷中国报价为预算，表中另列立创入口。库存、发货地、版本和运费须重新确认。',13,gray,maxw=1093)
 link(49,750,'得捷   人民币订单规则  ↗','DGM',225);link(332,750,'贸泽   运费说明  ↗','MSHIP',198);link(610,750,'TI 中国   DRV110PWR  ↗','DRV110',243);link(891,750,'贸泽   DRV110PWR  ↗','DRV110Q',225)
 page('06   供应与预算','T6 试验件逐项核对，不重复计入主表','12 种、26 个位置均有中国境内查询入口。点型号可查看对应商品页。库存、交期、实物版本与价格均未确认。主表仍采用原板。','stable/parts.csv   /   stable/references.csv   /   stable/T6/XR24.kicad_pro   /   XL650-24.xlsx')
 boardlist=rows('stable/parts')
 table(48,173,[154,120,237,107,56,67,350],['位号','厂商','境内型号入口   ↗','立创编号','数量','项号','功能与规格'],[[r[1],r[3],'',r[5],r[2],r[7],r[6]]for r in boardlist],29,12.4,(),(4,))
 for j,r in enumerate(boardlist):
  direct(331,221+29*j,r[4]+'   ↗',r[9],217)
 note(48,569,532,'美佳音 MGP060N06L 需先核对极性','商品描述与数据表存在极性冲突。模型按 N 沟道 G-D-S 处理。4.5 V 条件的导阻上限为 11.5 mΩ，敏感性试验取 23 mΩ。实际引脚、批次、动态损耗和脉冲能力待核。',123,True)
 note(607,569,532,'松下 EEUFR1V102 保留频率条件','原厂 18 mΩ 是 100 kHz 下的阻抗上限。模型用 82 mΩ 做不利对照，未推导老化寿命。若改用其他国产或进口件，须重新核对纹波电流、脚距、寿命与散热。',123)
 direct(50,727,'立创收录   MGP060N06L 数据表  ↗',lookup('stable/references','MGP060N06L')[3],325)
 direct(608,727,'松下   EEUFR1V102 规格  ↗',lookup('stable/references','EEUFR1V102')[3],273)
 tx(49,758,'6 只电阻、2 只功率管和 2 只电解电容替换旧件，新增 16 只贴片电容。试验差额需先拆出原件金额，防止重复。',12.7,gray)

 page('06   供应与预算','T7 选用境内可查的风华 0603 电容','A 路与 B 路各有一组对地、一组反馈。每组九颗，标称等效电容量不变。试配位置共 46 个，前十个沿用 T6，背面器件单独选型。','triple/parts.csv   /   triple/references.csv   /   triple/placement.csv   /   triple/back.svg   /   triple/T7/XR24.kicad_pro')
 pic('back7',48,174,555,318)
 head(629,193,'位号已调整，按 T7 的底视图核对')
 arr=rows('triple/parts')[-4:]
 table(625,214,[116,185,107,109],['位号','风华型号   ↗','立创编号','容量与偏差'],[[r[1].split()[0]+'–'+r[1].split()[-1],'',r[5],r[6].split(' · ')[0]+' '+r[6].split(' · ')[-1]]for r in arr],35,12.5)
 for i,r in enumerate(arr):direct(750,271+i*35,r[4]+'   ↗',r[9],163)
 para(628,404,'四种均按 50 V、C0G，封装为 0603（公制 1608）。每种在立创有境内型号入口。单台价格和库存仍待核。T7 比 T6 多 20 个元件和 40 个焊点。',512,13)
 head(49,527,'间距和放置误差按两类尺寸核对')
 table(48,551,[179,107,118,141],['焊盘与装配外框','间距 mm','位置一','位置二'],[[r[0],rnum(r,1,3),r[2],r[3]]for r in rows('triple/nominal')],32,13,(),(1,))
 note(623,519,517,'焊点可布置，手工返修仍有难度','按本体最大 1.70 × 0.90 mm、每轴贴偏 0.10 mm、转角 3° 试算，本体净空下界约 0.352 mm。0.04 mm 是外框间距。其余料号沿用同一尺寸假设，未核锡尖、绝缘和散热。',149,True)
 for j,(label,q)in enumerate(zip(('KiCad   参考焊盘   ↗','风华   元件尺寸   ↗'),rows('triple/references'))):
  direct(49+287*j,715,label,q[2],238)
 tx(623,713,'232 脚一致，断线和错值各一例均检出。',13,teal,True)
 tx(49,758,'在工作簿副本“T7用料”和“板卡比较”中分别填含税单价和换板前后称重。按原方案含 150 g 载荷仅余 23.029 g，不能假定换板后仍达标。',12.8,gray)

 page('06   供应与预算','雷达换型要先核实探测能力和接口','原方案按 549 元雷达套件测算，保留双路保护和双侧止跌。下表对比早期传感器组合的单台费用，P3 按最新 64 项单独核算。','alternates.csv   /   targets.csv   /   target-sources.csv   /   vendor-orders.csv   /   XL650-24.xlsx')
 rr=rows('targets');base_cases=[r for r in rr if r[1:3]==['549','0']]
 table(48,179,[255,153,160,174,173,174],['传感器方案','原低位用料','原中位用料','起订占用','低位含起订','中位含起订'],[[r[0],money(r[3]),money(r[4]),money(float(r[5])-float(r[3])),money(r[5]),money(r[6])]for r in base_cases],37,14,(3,),(1,2,3,4,5))
 tx(49,355,'金额单位为元。含起订的金额用于比较资金需求。起订仅指得捷原料单单独成单时额外占用的 244.92 元。',13,gray)
 head(48,402,'联合试配情景    /    假定全套雷达 299 元，另增 80 元')
 sample=next(r for r in rr if r[0]==base_cases[-1][0] and r[1:3]==['299','80'])
 for j,(label,i,sub)in enumerate([('低位用料',3,'比原组合少 170 元'),('低位资金',5,'含起订差额 244.92 元'),('中位用料',4,'含额外净增 80 元'),('中位资金',6,'不含额外工时与认证')]):
  kpi(48+276*j,433,256,label,money(sample[i]),'元',teal,sub)
 note(48,542,531,'型号与价格均待确认','促销标题中的 LD19、LD19P、STL-19P 与 D500 需要分开核实。只要转接板、线束、协议适配或固定支架未计入，就不能直接用单件价格替代整套。',129,True)
 note(604,542,536,'近障与夹持必须同时试配成功','双孔蓝板要验证盲区和覆盖角，裸膜要核对载荷标定及调理电路。工作簿“雷达换型试算”可改全套价格和净增额，未自动混入试验板的费用。',129)
 for x,r,label in zip((49,306,585,867),[rows('target-sources')[i]for i in (0,1,3,4)],('DFRobot   原套件','塔克电子   型号线索','优惠页   价格线索','得捷   订单条件')):
  direct(x,720,label+'   ↗',r[4],230)
 tx(49,757,'三个基础方案 × 三档雷达金额 × 四档净增，共 36 种情景。功能与性能相当时，优先选择采购、适配和维护总成本较低的方案。',13,gray)

 page('07   评审处置','软件评审保留 24 项风险，整机尚未放行制造','失效试验保留在数据包中。逐项取得测量记录与独立复核后再更新状态。任何一个软件通过项都不能单独授权上电。','risks.csv   /   revisions.csv   /   manifest.csv   /   SIM24耐久性定型.md   /   lab24.html')
 risk=rows('risks')
 for x,group in [(48,risk[:12]),(606,risk[12:])]:
  table(x,181,[61,202,143,130],['编号','对象','软件结论','采购或制造'],[a[:4]for a in group],32,13)
 note(48,626,536,'先复核防坠和残余电源','优先评审 R01 至 R05、R12、R13、R18 和 R19。若无法排除断电后漏锁、两路同时失效或触点粘连后的带电路径，继续禁止执行器接入。',119,True)
 note(606,626,536,'再完成实物偏差与供应核验','保留散装超差、超温、过载和拒抓记录。逐项核对版次、交期与到手价。压缩包内运行 StartDesk.py 可打开本地实验室，复查图纸、风险与回放。',119)

 pass # NEXT
if __name__=='__main__':
 body()
 c.save()
 print('Rendered',pno,'pages')
