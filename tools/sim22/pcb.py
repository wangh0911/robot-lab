"""D22 two-layer low-voltage carrier. All dimensions in mm. PCB viewed from component side."""
from pathlib import Path
from collections import defaultdict,Counter
import json,csv,math,sys,random,subprocess,os
root=Path(__file__).resolve().parents[2]
out=root/'docs/SIM22/pcb'
out.mkdir(parents=True,exist_ok=True)
pads=[];parts={};ends=defaultdict(list)
def add(ref,val,xy,nets,bbox,pad=1.65,hole=1):
 assert len(nets)==len(xy)
 parts[ref]=dict(val=val,box=bbox)
 for i,(net,(x,y)) in enumerate(zip(nets,xy),1):
  n=net or 'NC_'+ref+'_'+str(i)
  p=dict(ref=ref,pin=i,x=round(x,4),y=round(y,4),dia=pad,hole=hole,net=n)
  ends[n].append(p);pads.append(p)
def line(ref,val,x,y,nets,pitch=2.54,vertical=False):
 a=(len(nets)-1)*pitch
 size=1.5 if not ref.startswith('J') else 3.6
 add(ref,val,[(x+(0 if vertical else i*pitch),y+(i*pitch if vertical else 0)) for i in range(len(nets))],nets,
 [x-size,y-size,x+size+(0 if vertical else a),y+size+(a if vertical else 0)],1.65 if ref.startswith('J') else 1.52,1 if ref.startswith('J') else .8)
def conn(n,x,y,nets,vertical=False):
 line('J'+str(n),'B'+str(len(nets))+'B-XH-A',x,y,nets,2.5,vertical)
G='GND';V='3V3';P='5V';sda='SDA';scl='SCL'
for k,(x,y)in enumerate([(5,5),(89,5),(5,147),(89,147)]):
 add('H'+str(k+1),'M3 NPTH',[(x,y)],[None],[x-3,y-3,x+3,y+3],3.4,3.4)
x=35.57;y=3.8
left=[V,V,'EN_CPU','PWM0','PWM1','PWM2','PWM3','PWM4','PWM5','PWM6','PWM7',sda,None,None,'LOAD','CLK_IN','DATA','CLK','LATCH','SENSE',P,G]
right=[G,'TX','RX','LTX','LRX','RB','RA','LB','LA',None,None,None,None,None,None,scl,'RUN','STOP',None,None,G,G]
left[2]=None
add('A1','S3-DevKitC-1-v1.1',[(x+side*22.86,y+2.54*i)for side in range(2)for i in range(22)],left+right,[33,0,61,64])
def dip(n,x,y,val,pins):
 add('U'+str(n),val,[(x,y+i*2.54)for i in range(8)]+[(x+7.62,y+i*2.54)for i in reversed(range(8))],pins,[x-1.6,y-1.8,x+9.22,y+19.58],1.54,.85)
 line('C'+str(n),'100nF',x+5.08,y-4,[G,V])
for i in range(2):
 q=['DIR'+str(i*8+k)for k in range(8)]
 dip(i+1,16,72+i*27,'74HC595',q[1:]+[G,'CHAIN' if not i else None,V,'CLK','LATCH',G,'CHAIN' if i else 'DATA',q[0],V])
for i in range(3):
 q=['LIM'+str(k) if k<12 else 'TRIP'+str(k-12)if k<20 else G for k in range(i*8,i*8+8)]
 dip(i+3,64,72+i*27,'74HC165',['LOAD','CLK_IN',*q[4:],None,G,['RET1','RET2','SENSE'][i],[G,'RET1','RET2'][i],*q[:4],G,V])
 line('RN'+str(i+1),'10k common pin1',77,70+i*27,[V]+q[:4 if i==2 else 8],vertical=True)
for i in range(4):
 conn(i+1,6,19+i*28,[G,'PWM'+str(2*i),'DIR'+str(4*i),'DIR'+str(4*i+1),'PWM'+str(2*i+1),'DIR'+str(4*i+2),'DIR'+str(4*i+3),G],True)
conn(5,87,67,[G]+['LIM'+str(i)for i in range(8)]+[G],True)
conn(6,87,97,[G]+['LIM'+str(i)for i in range(8,12)]+[G],True)
conn(7,87,117,[G]+['TRIP'+str(i)for i in range(8)]+[G],True)
conn(8,68,7,[G,'TX','RX'])
conn(9,68,18,[G,'LTX','LRX'])
conn(10,68,29,[G,'LA','LB','RA','RB',G])
conn(11,68,41,[G,sda,scl,V])
conn(12,68,54,[G,'RUN','STOP','LATCH',G])
conn(13,20,6,[P,G])
line('R1','2k2',65,47,[V,sda])
line('R2','2k2',72,47,[V,scl])
line('R3','10k',66,61,[G,'RUN'])
line('R4','10k',74,61,[V,'STOP'])
line('C6','10uF 10V',22,14,[P,G])
line('C7','100nF',22,19,[G,V])
for i in range(2):line('RN'+str(4+i),'10k common pin1',16,25+i*22,[G]+['PWM'+str(i*4+k) for k in range(4)],vertical=True)
def save(name,data):
 with (out/(name+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(data)
def route(seed):
 rng=random.Random(seed);nets={n:i+1 for i,n in enumerate(ends)}
 grid=lambda p:round(p['x']*4)+377*round(p['y']*4)
 work=[]
 for name,group in ends.items():
  if len(group)<2:continue
  rest=list(group);tree=[rest.pop(0)]
  while rest:
   d,_,i,j=min((math.hypot(p['x']-q['x'],p['y']-q['y']),rng.random(),i,j) for i,p in enumerate(tree) for j,q in enumerate(rest))
   a,b=tree[i],rest.pop(j);tree.append(b)
   wide=name in (G,P,V)
   work.append(((d+rng.uniform(-4,4))*(.18 if wide else 1),name,int(wide),grid(a),grid(b)))
 work.sort()
 source=[str(len(pads))]+[f"{nets[p['net']]} {p['x']} {p['y']} {3.3 if p['ref'].startswith('H') else p['dia']/2}"for p in pads]+[f"{nets[n]} {w} {s} {t}"for _,n,w,s,t in work]
 exe=Path(sys.argv[1])if len(sys.argv)>1 else root/'tmp/r22.exe'
 res=subprocess.run([str(exe)],input='\n'.join(source)+'\n',text=True,capture_output=True,check=True)
 lines=res.stdout.splitlines()
 assert len(lines)==len(work)
 tracks=[];vias=[];missing=[]
 for l,(_,n,w,s,t)in zip(lines,work):
  if l=='FAIL':missing.append(n);continue
  ids=list(map(int,l.split()))
  assert ids[0]%(377*609)==t and ids[-1]%(377*609)==s
  pts=[v for i,v in enumerate(ids) if not i or i==len(ids)-1 or ids[i+1]+ids[i-1]!=2*v]
  def pos(v):return [(v%377)*.25,((v//377)%609)*.25,v//(377*609)]
  for a,b in zip(pts,pts[1:]):
   x,y,k=pos(a);u,v,h=pos(b)
   if k!=h:vias.append([n,x,y])
   else:tracks.append([n,k,x,y,u,v,.44 if w else .20])
 return tracks,vias,missing
if __name__=='__main__':
 for seed in range(30):
  tracks,vias,missing=route(seed)
  print(seed,len(tracks),len(vias),missing,flush=True)
  if not missing:break
 assert not missing
 data=dict(pads=pads,parts=parts,tracks=tracks,vias=vias,seed=seed)
 (out/'board.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
 save('pins',[list(pads[0])]+[list(p.values())for p in pads])
 save('components',[['Ref','Value','x1','y1','x2','y2']]+[[k,d['val'],*d['box']]for k,d in parts.items()])
