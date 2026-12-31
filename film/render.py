"""Portrait cut. Run from robot-lab. Filmed sources stay local."""
from pathlib import Path
import subprocess as sp, functools, math, sys, bisect, wave, csv, json, time
import cv2 as cv,numpy as np,imageio_ffmpeg
from PIL import Image,ImageFont,ImageDraw
cv.setNumThreads(1)
D=Path('tmp/film');O=Path('output/XiaoliFilm')
FF=imageio_ffmpeg.get_ffmpeg_exe()
def read(k):return json.loads((D/(k+'.json')).read_text('utf8'))
rows=read('timeline')
tot=sum(r['frames'] for r in rows)
chapters=list(dict.fromkeys(r['chapter'] for r in rows))
groups=['全屋取件','机械结构','机器视觉','全屋建图','融合定位','动态避障','语音授权','场景实验','底盘控制','电控台架','仿真验收']
starts=[r['start'] for i,r in enumerate(rows) if i==0 or r['chapter']!=rows[i-1]['chapter']]+[tot]
for s,r in zip(Path('film/cuts.txt').read_text('utf8').splitlines(),rows,strict=True):
 part,m,l,x,y=s.split('|');k,a,b=part.split()
 r.update(k=k,a=float(a),b=float(b),mode=m,label=l,x=x,y=y)
cache=functools.lru_cache
@cache(100)
def ft(s,kind=1):return ImageFont.truetype('C:/Windows/Fonts/'+['msyh.ttc','msyhbd.ttc','consolab.ttf'][kind],s)
BG='#0B1924';DARK='#102433';CARD='#152E3D';INK='#F3F5EF';MUT='#9BB3C2';MINT='#6CE8CB';AMB='#FFB35C';RED='#FF8170';BLUE='#87B5FF'
def col(c):return tuple(bytes.fromhex(c[1:])[::-1])
def bgr(p):return cv.cvtColor(np.asarray(p),cv.COLOR_RGB2BGR)
def text(d,pos,label,s,c=INK,kind=1,anchor='lm',limit=0):
 f=ft(s,kind)
 if limit and (w:=f.getlength(label))>limit:f=ft(int(s*limit/w),kind)
 d.text(pos,label,font=f,fill=c,anchor=anchor)
def logo(d,x,y,s=1):
 def box(x0,y0,x1,y1,r,c):d.rounded_rectangle((x+x0*s,y+y0*s,x+x1*s,y+y1*s),r*s,c)
 box(0,10,77,36,9,AMB);box(6,0,71,47,14,INK);box(12,6,65,38,11,BG)
 for a in [23,46]:box(a,14,a+7,29,3,MINT)
def clock(sec):return f'{int(sec)//60:02d}:{int(sec)%60:02d}'
@cache(6)
def backdrop(n):
 r=rows[n-1];j=chapters.index(r['chapter'])
 p=Image.new('RGB',(1080,1920),BG);d=ImageDraw.Draw(p)
 for i in range(760):d.line((0,i,1080,i),fill=tuple(int(v+(760-i)*g/760) for v,g in [(11,5),(25,16),(36,17)]))
 logo(d,52,64);text(d,(150,87),'小砾实验室',38)
 text(d,(1026,88),f'{j+1:02d}   /   '+groups[j],36,MINT,anchor='rm')
 text(d,(47,201),r['title'],85,limit=977)
 text(d,(53,1060),r['label'],36,MINT,limit=660)
 text(d,(1024,1060),'软件仿真  ·  变速演示',29,MUT,0,'rm')
 d.rectangle((48,1108,1031,1487),fill=CARD)
 d.line((48,1744,1032,1744),fill='#294151',width=2)
 text(d,(50,1847),'小砾   /   机器人实验室',30,MUT)
 text(d,(1031,1848),f'{n:02d}  /  49',33,MUT,2,'rm')
 return bgr(p)
@cache(12)
def caption(g):
 p=Image.new('RGB',(1080,234),BG);d=ImageDraw.Draw(p)
 lines=[g]
 if len(g)>14:
  options=[i for i in range(4,len(g)-3) if g[i-1] in '，。？！、']
  for phrase in ['一台会在虚拟房间里找东西的','小砾把轮廓、高度和明暗','程序要检查双指接触、','原车间还预留了云端问答、','或者把某个房间的收货点','精准运动台能指定','供电分路、传感器接口','软件里可以做电流校零、','闭环会根据实际转速']:
   if g.startswith(phrase):options=[len(phrase)]

  if options:
   j=min(options,key=lambda i:abs(i-len(g)/2));lines=[g[:j].rstrip('，。'),g[j:]]
  elif len(g)>17:
   j=len(g)//2;lines=[g[:j],g[j:]]
 for i,v in enumerate(lines):text(d,(540,112+(2*i+1-len(lines))*43),v,60,anchor='mm',limit=952)
 return bgr(p)
@cache(10)
def frame(k):
 data=cv.imread(str(k))
 if data is None:raise ValueError(str(k))
 return data
def fit(im,w,h,inside=False,z=1,cx=.5,cy=.5):
 a,b=im.shape[:2]
 if inside:
  r=min(w/b,h/a);ww=min(w,round(b*r));hh=min(h,round(a*r))
  out=np.full((h,w,3),255,np.uint8);x=(w-ww)//2;y=(h-hh)//2
  out[y:y+hh,x:x+ww]=cv.resize(im,(ww,hh),interpolation=cv.INTER_AREA if r<1 else cv.INTER_LINEAR);return out
 r=z*max(w/b,h/a);ww=round(w/r);hh=round(h/r)
 x=int(max(0,min(b-ww,b*cx-ww/2)));y=int(max(0,min(a-hh,a*cy-hh/2)))
 return cv.resize(im[y:y+hh,x:x+ww],(w,h),interpolation=cv.INTER_LINEAR)
@cache(40)
def still(k,w=984,h=380):
 a=frame(D/(k+'.png'))
 if k=='manual':a=a[159:432]
 if k=='arms':a=a[178:428]
 if k=='tools':a=a[:370]
 if k=='head':a=a[945:1320,1100:1710]
 if k=='cloud':a=a[195:450]
 return fit(a,w,h,True)
@cache(8)
def records(k):
 data=read(k)
 return [r['t'] for r in data],data
def get(k,t):
 times,data=records(k)
 return data[min(len(data)-1,bisect.bisect_left(times,t-1e-5))]
@cache(16)
def take(k,i,m='',w=984,h=744):
 file=k+('eye' if m=='eye' else '')+str(i)+('m' if m=='map' else '')
 a=frame(D/(file+'.jpg'))
 return fit(a,w,h,False) if m!='map' else cv.resize(a,(w,h))
@cache(12)
def legacy(k,i,lower=False):
 a=frame(D/f'{k}_{i}.jpg')
 if k=='w':return cv.resize(a[:637],(984,744))
 if lower:
  if k=='s5':return cv.resize(a[671:1025,60:660],(600,380))
  return cv.resize(a[657:974,24:696],(984,380))
 return cv.resize(a[141:595,26:694],(984,744))
@cache(96)
def info(title,value,sub,hl=MINT,width=384):
 p=Image.new('RGB',(width,380),CARD);d=ImageDraw.Draw(p)
 text(d,(36,74),title,31,MUT,limit=width-60)
 text(d,(31,172),value,62,hl,limit=width-51)
 d.rectangle((36,232,width-40,235),'#34505F')
 text(d,(34,301),sub,34,limit=width-56)
 return bgr(p)
@cache(40)
def tiles(items,active=-1):
 p=Image.new('RGB',(984,380),CARD);d=ImageDraw.Draw(p)
 w=984/len(items)
 for i,(a,b,c) in enumerate(items):
  x=round(i*w)
  if i:d.line((x,55,x,324),fill='#345363',width=2)
  color=(AMB if i==active else MINT) if active in [-1,i] else MUT
  if i==active:d.rectangle((x+18,0,x+w-18,6),AMB)
  for y,v,size,cc in [(72,a,33,MUT),(182,b,62,color),(295,c,33,INK)]:
   text(d,(int(x+w/2),y),v,size,cc,anchor='mm',limit=w-26)
 return bgr(p)
def table(k):
 with next(Path('docs').glob('SIM'+k+'*.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
def series():
 a=table('11默认')
 lines=[np.array([[float(x[10]),float(x[11])/1000]for x in a if x[1]==name]) for name in dict.fromkeys(x[1] for x in a)]
 a=table('12八字')
 traj=[np.array([[float(x[i]),float(x[i+1])]for x in a])for i in (10,15,18)]
 a=table('10软件')
 motor=[np.array([[float(x[11]),float(x[12])]for x in a if x[1]==i])for i in ('4','5')]
 return dict(straight=lines,track=traj,motor=motor)
data=series()


@cache(4)
def chartbase(k):
 p=Image.new('RGB',(984,744),DARK);d=ImageDraw.Draw(p)
 title,labels,unit={
 'straight':('双履带  /  俯视轨迹',['同 PWM','双路 PI','PI + 航向纠偏'],'横向偏移与前进距离  /  米'),
 'track':('八字路线  /  俯视轨迹',['参考路线','纯编码器','融合估计'],'平面坐标  /  米'),
 'motor':('模拟转速  /  目标 12 rpm',['开环','闭环'],'转速  /  rpm       时间  /  ms')}[k]
 colors=[AMB,BLUE,MINT] if k=='straight' else [INK,AMB,MINT] if k=='track' else [AMB,MINT]
 text(d,(40,60),title,42)
 for i,l in enumerate(labels):
  x=46+280*i;d.ellipse((x,119,x+19,138),fill=colors[i]);text(d,(x+34,127),l,33,colors[i])
 ar=data[k];s=np.vstack(ar);a=s.min(axis=0);b=s.max(axis=0)
 if k=='motor':a[:]=0;b[1]=max(b[1],13)
 else:a=np.floor(a*2)/2;b=np.ceil(b*2)/2
 scale=np.array([795,401])/(b-a)
 if k!='motor':scale[:]=min(scale)
 def coord(x):return np.array((532,405))+(x-(a+b)/2)*scale*np.array([1,-1])
 for i in range(2):
  for v in np.arange(a[i],b[i]+.001,([50,3][i] if k=='motor' else .5)):
   x,y=coord(np.array([v,v])).astype(int)
   if i:
    d.line((108,y,948,y),'#385463',2);text(d,(96,y),f'{v:g}',27,MUT,2,'rm')
   else:
    d.line((x,189,x,615),'#385463',2);text(d,(x,646),f'{v:g}',27,MUT,2,'mm')
 text(d,(500,704),unit,27,MUT,0,'mm')
 if k=='motor':
  y=int(coord(np.array([0,12]))[1])
  for x in range(110,930,30):d.line((x,y,x+14,y),INK,2)
 return bgr(p),[coord(q).round().astype(np.int32)for q in ar],colors
def chart(k,u,n):
 bg,series,cs=chartbase(k);dest=bg.copy()
 for i,line in enumerate(series):
  amount=min(1,.02+u*1.15)
  if n==39 and i==2:continue
  if n==24 and i==2:continue
  if n==40 and i==0:continue
  if n==40 and i==2:amount=min(1,max(0,(u-.41)*2.1))
  if n==40 and i==1:amount=min(1,.12+u*2.25)
  if n==46:amount=min(1,(u-.26*i)*2.1)
  if amount<=0:continue
  seg=line[:int(1+(len(line)-1)*amount)]
  cv.polylines(dest,[seg],False,col(cs[i]),10 if k=='track' and i==0 else 5,cv.LINE_AA)
  cv.circle(dest,tuple(seg[-1]),11,col(cs[i]),-1,cv.LINE_AA)
 return dest
@cache(1)
def depth():
 d=read('depth')
 a=np.array(d['data'],np.float32).reshape(d['h'],d['w'])
 a=np.uint8(255*np.clip(1-(a-.60)/.70,0,1))
 return cv.applyColorMap(a,cv.COLORMAP_VIRIDIS)
def docs(name):return frame(Path('docs')/(name+'.png'))
def page(k,u):
 if k=='reloc':
  return fit(frame(D/'move.png')[55:530,979:1632],984,744,z=1.0+.035*u,cx=.49,cy=.37)
 if k=='cam':
  return fit(docs('camera')[8:500,40:850],984,744,z=1+.50*(.5-.5*math.cos(u*math.pi)),cx=.585,cy=.5)
 if k=='wire':
  if u<.42:return fit(docs('sim08-diagram'),984,744,True)
  return fit(docs('sim08-wiring')[405:1000,44:1320],984,744,z=1.06,cx=.29+.76*(u-.42),cy=.5)
 if k=='bench':
  return fit(docs('sim09-desk')[229:999,73:1312],984,744,z=1+.11*math.sin(math.pi*u),cx=.32+.36*u,cy=.53)
 raise KeyError(k)
sets={
'drive':[('直行','同向','两侧等速'),('转弯','差速','一侧减速'),('掉头','反向','原地转动')],
'work':[('车间','夹起','台面方块'),('物品','辨色','红 · 蓝 · 绿 · 黄'),('送达','放下','指定编号点')],
'model':[('输入','轮廓','高度与明暗'),('本地推理','CNN','卷积神经网络'),('输出','4 类','方块 / 杯 / 盒 / 其他')],
'slip':[('纯编码器','953.2 mm','定位均方根误差'),('融合估计','4.9 mm','同一条八字路线')],
'fuse':[('编码器','距离','左右履带'),('陀螺仪','角度','车身转向'),('激光雷达','匹配','校准位置')],
'position':[('客厅 / 厨房','0.20 / 0.28','位置误差  mm'),('卧室 / 书房','0.37 / 0.48','位置误差  mm')],
'chain':[('第一趟','杯子','送到书房'),('第二趟','盒子','送到客厅'),('第三趟','杯子','送到厨房')],
'disturb':[('右侧动力','−12%','驱动衰减'),('右侧滑移','18%','默认扰动参数')],
'correct':[('双路 PI','506.9 mm','只控制转速'),('PI + 航向纠偏','2.2 mm','同步修正方向')],
'path':[('轨迹半径','0.55 m','八字形'),('设定速度','0.20 m/s','上限'),('终点偏差','2.52 mm','仿真真值')],
'wire':[('主控','ESP32-S3','N8R8'),('双路驱动','MDD10A','Rev 2.0'),('样件电机','37D','12 V  /  编码器')],
'bench':[('初始检查','校零','电流采样'),('单次授权','点动','虚拟电机'),('故障注入','锁止','检查停机记录')],
'motor':[('共同工况','−25%','模拟动力衰减'),('试次 04','开环','固定输出'),('试次 05','闭环','按转速调节')],
'score':[('完成配送','10 / 10','仅统计有目标场景'),('碰撞记录','0 次','软件试验'),('最大落点偏差','3.93 mm','物品中心到目标')],
'future':[('电机','扭矩','待实测'),('夹爪','防滑','待实测'),('电池','续航','待实测')],
'out':[('01','视觉配送','选择场景'),('02','移动杯子','调整收货点'),('03','授权配送','观察抓取路径')]
}
def mapinfo(n,s,r,t):
 if n in (20,21,22):return '已观测栅格',f"{s['coverage']:.1f}%",'360° 激光雷达' if n!=22 else '5 厘米 / 格'
 if n in (6,30,31):
  return ('行人跟踪','停车礼让' if s['hold'] else '绕行' if s['detours'] else '沿路线行驶','预测窗口 3 秒')
 if n==3:return '当前任务',('转动搜索' if t<5.3 else '前往厨房' if t<27.6 else '发现杯子'),'客厅 → 厨房'
 return '地图与路径',r['x'],r['y']
@cache(1)
def chains():return read('chain')
def visual(dest,r,u):
 k=r['k'];n=r['n'];m=r['mode'];t=r['a']+u*(r['b']-r['a'])
 if n==3:t=np.interp(u,[0,.25,1],[2.5,5.5,27.7])
 if n==5:t=np.interp(u,[0,.41,.54,.77,1],[37.55,40.1,40.62,40.66,41.55])
 if n==16:t=np.interp(u,[0,.29,1],[31.5,35.55,37.45])
 if n==6:t=np.interp(u,[0,.14,.46,1],[41.82,42.15,45.85,68.91])
 if n==7:t=np.interp(u,[0,.22,.41,.53,.78,1],[68.96,72.02,72.94,73.46,75.2,76.42])
 if n==31:t=np.interp(u,[0,.42,.6,1],[0,7.9,9,19])
 if n==32:t=0 if u<.73 else 13*(u-.73)/.27
 if n==35:t=np.interp(u,[0,.19,.30,.68,1],[39.6,41.61,43.62,47.61,49.28])
 if n==38:t=max(.56,min(207.34,t*1.11))
 if n==49:t=np.interp(u,[0,.75,1],[0,1.8,1.8])
 top=dest[272:1016,48:1032];lower=dest[1108:1488,48:1032]
 s=None
 if k in data:top[:]=chart(k,u,n)
 elif k in ['s5','s6','s7','w']:
  i=round(t*25);top[:]=legacy(k,i)
 elif k in ['reloc','wire','bench','cam']:top[:]=page(k,u)
 else:
  s=get(k,t)
  if m=='reverse':top[:]=take(k,s['i'],'map')
  else:top[:]=take(k,s['i'])
 if n==9:
  from motion import drawdrive
  drawdrive(top,u)
 if n in [26,27]:
  idx=(3 if u<.24 else 4 if u<.58 else 5) if n==26 else min(7,int(u*4)*2+1)
  top[:]=cv.resize(frame(D/f'loc{idx}.jpg'),(984,744))
 if n==37:
  order=min(2,int(u*3));portion=min(1,u*3-order)
  if order==0:top[:]=take('drop',get('drop',71.5+portion*4.85)['i'])
  else:
   cnt,ok,_=chains()[order];assert ok
   top[:]=fit(frame(D/f'chain{order}_{round((cnt-1)*(.22+.78*portion))}.jpg'),984,744)
 if n in (7,47):top[:]=take('drop',get('drop',t)['i'])
 if n==1:
  lower[:]=tiles((('语音授权','取杯子','位置未知'),('目标地点','书房','全屋搜索')),int(u>.49))
 elif m in sets:
  items=sets[m]
  active=min(len(items)-1,int(u*len(items))) if m in ['chain','drive','work','model','fuse','bench','out','future','score','motor'] else -1
  lower[:]=tiles(tuple(items),active)
 elif m=='legacy':
  if k=='s5':
   lower[:,:600]=legacy(k,i,True);lower[:,600:]=info('激光地图','重新规划' if t>=30 else '向目标行驶','终点坐标不变')
  else:lower[:]=legacy(k,i,True)
 elif m in ('map','reverse'):
  lower[:,:600]=take(k,s['i'],'map' if m=='map' else '',600,380)
  lower[:,600:]=info(*mapinfo(n,s,r,t),AMB if s['hold'] else MINT)
 elif m in ('eye','depth','missing'):
  eye=max(2 if n==38 else 1,s['eye'])
  if m=='depth':
   top[:]=take('cup',18,'eye') if u<.39 else fit(depth(),984,744)
   lower[:,:600]=fit(depth(),600,380) if u<.39 else take('cup',18,'eye',600,380)
   lower[:,600:]=info('同一帧对照','深度图' if u<.39 else '彩色图','亮近 · 暗远' if u<.39 else '杯子检测框')
  else:
   lower[:,:600]=take(k,eye,'eye',600,380)
   if n==38:bits=('累计检查',f'{eye} 帧','搜索中' if s['step'] else '未找到 · 停车')
   elif n==13:bits=('头部相机',f'第 {eye} 帧','彩色 + 深度')
   elif n==17:bits=('右手夹取','盒子','按短边调开度')
   elif n==16:bits=('模型分数',f"{s['score']*100:.1f}%",'近距复核' if eye>=18 else '初次识别')
   else:bits=('相机识别','杯子','近距复核' if eye>=18 else '初次识别')
   lower[:,600:]=info(*bits)
 elif m=='grip':
  action=dict(aim='对准',lower='下探',close='闭合',lift='提起',carry='持物',park='对准',down='放低',open='松开',lifting='抬臂',back='退车').get('lifting' if s['step']=='raise' else s['step'],'完成')
  lower[:]=tiles((('夹爪动作',action,'左侧机械手'),('手指接触',f"{s['contacts']} / 2",'指尖与杯壁'),('杯心高度',f"{s['height']*100:.1f} cm",'相对地面')))
 elif m=='stop':
  state='急停锁定' if 41.6<=s['t']<43.6 else '等待授权' if s['paused'] else '持物恢复' if t>=47.5 else '正在抓取'
  lower[:]=tiles((('控制状态',state,'单次任务'),('双指接触',f"{s['contacts']} / 2",'持物检测'),('杯心高度',f"{s['height']*100:.1f} cm",'相对地面')),0 if s['paused'] else -1)
 elif m=='head':
  lower[:]=fit(frame(D/'head.png')[1876:2070,39:1061],984,380,True)
 elif n==32 and u>.52:lower[:]=tiles((('只规划','去厨房','等待授权'),('允许行驶','授权去厨房','单次有效')),1)
 elif n==33:lower[:]=still('order')
 else:lower[:]=still(m)



def scene(r,f):
 n=r['n'];u=f/(r['frames']-1);pos=r['start']+f
 dest=backdrop(n).copy()
 visual(dest,r,u)
 g=next(v for i,v in reversed(r['cues']) if f>=i)
 dest[1499:1733]=caption(g)
 for a,b in zip(starts,starts[1:]):
  x=48+int(990*a/tot);y=48+int(990*b/tot)-6
  dest[1786:1794,x:y]=col('#385160')
  if a<=pos:dest[1786:1794,x:min(y,48+int(990*(pos+1)/tot))]=col(MINT)
 cv.putText(dest,clock(pos/25)+'  /  09:07',(463,1857),cv.FONT_HERSHEY_DUPLEX,.89,col(MUT),2,cv.LINE_AA)
 return dest
def preview(ids,name):
 shots=[]
 for n in ids:
  r=rows[n-1]
  try: pic=scene(r,round(.61*r['frames']))
  except Exception as e:
   import traceback
   traceback.print_exc(limit=2)
   print(n,e);pic=backdrop(n)
  shots.append(cv.resize(pic,(216,384),interpolation=cv.INTER_AREA))
 while len(shots)%5:shots.append(shots[-1])
 cv.imwrite(str(D/(name+'.jpg')),np.vstack([np.hstack(shots[i:i+5])for i in range(0,len(shots),5)]))
def encode(n1,n2,preset='veryfast',force=False):
 start=time.time();num=0
 for r in rows[n1-1:n2]:
  n=r['n'];final=D/f'part{n:02d}.mp4'
  if not force and final.exists():continue
  if r['k'] in ('box','cup') and not (D/(r['k']+'.json')).exists():
   print('pending',n,flush=True);continue
  tmp=final.with_suffix('.partial.mp4')
  args=[FF,'-loglevel','error','-y','-f','rawvideo','-pixel_format','yuv420p','-video_size','1080x1920','-framerate','25','-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-threads','6','-g','50','-preset',preset,'-crf','18',str(tmp)]
  with sp.Popen(args,stdin=sp.PIPE,creationflags=sp.CREATE_NO_WINDOW) as enc:
   for f in range(r['frames']):
    pic=scene(r,f)
    enc.stdin.write(cv.cvtColor(pic,cv.COLOR_BGR2YUV_I420).data)
   enc.stdin.close()
   if enc.wait():raise RuntimeError(n)
  tmp.replace(final);num+=r['frames']
  print(n,r['title'],round(time.time()-start,1),round(num/(time.time()-start),1),'fps',flush=True)
def finish():
 assert all((D/f'part{n:02d}.mp4').exists() for n in range(1,50))
 (D/'join.txt').write_text(''.join(f"file 'part{n:02d}.mp4'\n" for n in range(1,50)))
 (D/'chapters.ffmeta').write_text(';FFMETADATA1\ntitle=小砾机器人全功能介绍\nartist=小砾实验室\n'+''.join(f'[CHAPTER]\nTIMEBASE=1/25\nSTART={a}\nEND={b}\ntitle={g}\n' for a,b,g in zip(starts,starts[1:],groups)),'utf8')
 sp.run([FF,'-hide_banner','-nostats','-y','-f','concat','-safe','0','-i',str(D/'join.txt'),'-i',str(O/'小砾_完整解说.wav'),'-i',str(D/'chapters.ffmeta'),'-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-c:v','copy','-af','loudnorm=I=-16:TP=-1.5:LRA=9','-ar','48000','-c:a','aac','-b:a','192k','-movflags','+faststart',str(O/'小砾_全功能介绍.mp4')],check=True)
if __name__=='__main__':
 sys.modules['render']=sys.modules[__name__]
 args=sys.argv[1:]
 if args[0]=='preview':
  for i in [1,16,31,46]:preview(range(i,min(i+15,50)),'sheet'+str(i))
 elif args[0]=='encode':encode(int(args[1]),int(args[2]),'veryfast','force' in args)
 elif args[0]=='finish':finish()

