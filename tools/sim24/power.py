"""XR24 regenerative chopper. All dimensions in mm. PCB viewed from component side."""
from pathlib import Path
from collections import defaultdict,Counter
import json,csv,math,sys,random,subprocess,os
root=Path(__file__).resolve().parents[2]
out=root/'docs/SIM24/power'
out.mkdir(parents=True,exist_ok=True)
pads=[];parts={};ends=defaultdict(list)
def add(ref,val,xy,nets,bbox,pad=1.65,hole=1):
 assert len(nets)==len(xy)
 parts[ref]=dict(val=val,box=bbox)
 for i,(net,(x,y)) in enumerate(zip(nets,xy),1):
  n=net or 'NC_'+ref+'_'+str(i)
  p=dict(ref=ref,pin=i,x=round(x,4),y=round(y,4),dia=pad,hole=hole,net=n)
  ends[n].append(p);pads.append(p)
def save(name,data):
 with (out/(name+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(data)
for i,(x,y) in enumerate([(5,5),(115,5),(5,71),(115,71)],1):
 add('H'+str(i),'M3 NPTH',[(x,y)],[None],[x-3,y-3,x+3,y+3],3.4,3.4)
heavy=[]
for i,c in enumerate('AB'):
 dx=i*60
 off=dx+(2 if not i else -5.5)
 V,G,F,D,M,SG,R,T,S,REF,COMP,O,GA,UV,SIG,AUX,MON=[n+'_'+c for n in ('K1','G','FUSED','DRAIN','OR','VDD','GOUT','SENSE','PG_RAW','REF','TRIP','FEED','GATE','UV','PG_OK','AUX','ACT')]
 def put(ref,val,x,y,dots,nets,box,pad=1.65,hole=.85,power=False):
  x+=off if power else dx
  add(ref,val,[(x+u,y+v)for u,v in dots],nets,[round(a+b,3)for a,b in zip(box,[x,y,x,y])],pad,hole)
 def run(net,side,w,*pts):
  for (x,y),(u,v) in zip(pts,pts[1:]):
   heavy.append([net,side,round(x+off,3),y,round(u+off,3),v,w])
 def diode(j,name,x,y,nets,pitch=10.16,power=False):
  W=3 if power else 1.65
  put('D'+str(i*5+j),name,x,y,[(0,0),(0,pitch)] if power else [(0,0),(pitch,0)],nets,[-W,-1.5,W,pitch+1.5]if power else [-1.1,-1.55,pitch+1.1,1.55],2.8 if power else 1.9,1.5 if power else 1.0,power)
 put('J'+str(3*i+1),'BUS P5.08',12,6.25,[(5.08,0),(0,0)],[V,G],[-2.55,-4.1,7.63,4.1],3.6,1.6,True)
 put('J'+str(3*i+2),'RX24 P5.08',53,6.25,[(0,0),(0,5.08)],[F,D],[-4.1,-2.55,4.1,7.63],3.6,1.6,True)
 put('F'+str(i+1),'0251010.NRT1JL 10A P25.4',22,6.25,[(0,0),(25.4,0)],[V,F],[-1.4,-3,26.8,3],3.35,1.4,True)
 put('C'+str(i*4+1),'1000u 35V P5',12,18.5,[(5,0),(0,0)],[V,G],[-3.95,-6.45,8.95,6.45],2.5,1,True)
 diode(1,'SMC SB10100 DO-201AD',36,12,[F,D],15,True)
 diode(2,'1.5KE16A',25,13,[V,G],15,True)
 put('Q'+str(i+1),'IRF3205PBF',47,23,[(-2.54,0),(0,0),(2.54,0)],[GA,D,G],[-5.5,-3.7,5.5,2.2],2.00,1.25,True)
 for k in (0,1):
  run(V,k,3.5,(17.08,6.25),(22,6.25))
  run(F,k,3.5,(47.4,6.25),(53,6.25))
  run(D,k,3.2,(53,11.33),(47,17.33),(47,20))
  run(D,k,2.2,(47,20),(47,23))
  # The drain return continues only on B.Cu. Do not leave dead-end top stubs.
  if k==1:run(G,k,2.2,(49.54,23),(49.54,27))
 run(V,0,3.2,(17.08,6.25),(17,18.5))
 run(V,0,2.6,(17,18.5),(19.5,18.5),(25,13))
 run(F,0,2.6,(47.4,6.25),(40.65,13),(36,12))
 run(D,0,2.2,(36,27),(43,27),(47,24),(47,23))
 run(G,1,4.8,(49.54,27),(49.54,31.53),(12,31.53),(12,6.25))
 run(G,1,3,(25,28),(25,31.53))
 # independent comparators and drivers. Pin map follows package top view
 def dip(j,v,x,y,nets):
  put('U'+str(i*2+j),v,x,y,[(0,k*2.54)for k in range(4)]+[(7.62,k*2.54) for k in reversed(range(4))],nets,[-1.3,-1.7,8.92,9.32])
 dip(1,'LM393P',18,39,[COMP,REF,T,G,UV,REF,S,SG])
 dip(2,'TC4420CPA',37,39,[SG,COMP,None,G,G,R,R,SG])
 put('Z'+str(i+1),'TL431BCLP formed',16,54,[(0,0),(2.54,0),(5.08,0)],[REF,G,REF],[-1.2,-2.5,6.28,2.5],1.65,.85)
 put('J'+str(i*3+3),'DIAG XH4 P2.50',13,70,[(k*2.5,0)for k in range(4)],[AUX,G,S,MON],[-2.5,-3.1,10,3.1],1.85,1.05)
 put('C'+str(i*4+2),'47u 25V',40,55,[(0,0),(2.5,0)],[SG,G],[-2.25,-3.5,4.75,3.5],1.75,.85)
 for j,x,y in [(3,25,35),(4,43,35)]:
  put('C'+str(i*4+j),'100n X7R',x,y,[(0,0),(2.54,0)],[SG,G],[-1.5,-1.4,4.04,1.4],1.65,.8)
 diode(3,'1N5819',16,61,[M,AUX])
 diode(4,'1N5819',2.75,49.75,[M,V])
 diode(5,'1N4742A 12V',29,61,[SG,G])
 # upper feedback sense resistor fitted per channel
 def res(j,val,x,y,nets,big=False,vert=False):
  p=15.24 if big else 10.16
  box=[-1.1,-(2.55 if big else 1.3),p+1.1,(2.55 if big else 1.3)]
  if vert:box=[box[k]for k in (1,0,3,2)]
  put('R'+str(15*i+j),val,x,y,[(0,0),(0,p)if vert else(p,0)],nets,box,1.95 if big else 1.7,.95 if big else .8)
 res(1,('45k3' if i==0 else '48k7')+' 0.1%',3.5,36,[V,T],vert=True)
 res(2,'10k 0.1%',7.5,36,[G,T],vert=True)
 res(3,'680k 1%',11.5,36,[COMP,T],vert=True)
 res(4,'3k3 1%',2.75,54,[SG,REF])
 res(5,'4k7',31,36,[COMP,SG],vert=True)
 res(6,'21k 1%',24,51,[UV,SG])
 res(7,'10k 1%',24,55,[UV,G])
 res(8,'33k 1%',2.75,58,[SG,S])
 res(9,'10k 1%',2.75,62,[S,G])
 res(10,'68R 2W',29,67,[M,SG],True)
 res(11,'15R',49,35.5,[GA,R],vert=True)
 res(12,'10k',53,35.5,[GA,G],vert=True)
 res(13,'33k 1%',46.5,50,[MON,COMP])
 res(14,'10k 1%',46.5,53,[MON,G])
 res(15,'100k',46.5,57,[COMP,G])

def route(seed):
 rng=random.Random(seed);nets={n:i+1 for i,n in enumerate(ends)}
 grid=lambda p:round(p['x']*4)+481*round(p['y']*4)
 work=[]
 for name,group in ends.items():
  if len(group)<2:continue
  tree=[p for p in group if p['ref'][0] in 'FQ' and p['net'].split('_')[0] in ('K1','G','FUSED','DRAIN') or p['ref'][0] in 'JDC' and p['net'].split('_')[0] in ('K1','G','FUSED','DRAIN') and p['y'] < 30]
  rest=[p for p in group if p not in tree]
  if not tree:tree.append(rest.pop(0))
  while rest:
   d,_,i,j=min((math.hypot(p['x']-q['x'],p['y']-q['y']),rng.random(),i,j) for i,p in enumerate(tree) for j,q in enumerate(rest))
   a,b=tree[i],rest.pop(j);tree.append(b)
   wide=name.split('_')[0] in ('G','K1','GOUT','GATE','VDD','OR','AUX')
   work.append(((d+rng.uniform(-4,4))*(.18 if wide else 1),name,int(wide),grid(a),grid(b)))
 work.sort()
 obstacles=[f"{nets[p['net']]} {p['x']} {p['y']} {3.3 if p['ref'].startswith('H') else p['dia']/2} -1 1"for p in pads]
 for net,k,x,y,u,v,w in heavy:
  steps=1+int(math.hypot(x-u,y-v)/.12)
  for i in range(steps+1):obstacles.append(f"{nets[net]} {x+(u-x)*i/steps} {y+(v-y)*i/steps} {w/2+.02} {k} 0")
 source=[str(len(obstacles))]+obstacles+[f"{nets[n]} {w} {s} {t}"for _,n,w,s,t in work]
 exe=Path(sys.argv[1])if len(sys.argv)>1 else root/'tmp/sim24/router.exe'
 res=subprocess.run([str(exe)],input='\n'.join(source)+'\n',text=True,capture_output=True,check=True)
 lines=res.stdout.splitlines()
 assert len(lines)==len(work)
 tracks=list(heavy);vias=[];missing=[]
 for l,(_,n,w,s,t)in zip(lines,work):
  if l=='FAIL':missing.append(n);continue
  ids=list(map(int,l.split()))
  assert ids[0]%(481*305)==t and ids[-1]%(481*305)==s
  pts=[v for i,v in enumerate(ids) if not i or i==len(ids)-1 or ids[i+1]+ids[i-1]!=2*v]
  def pos(v):return [(v%481)*.25,((v//481)%305)*.25,v//(481*305)]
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
