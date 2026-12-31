"""Read back emitted CAM primitives and compare to board primitives in component view."""
from power import out,save
import json,re,math,collections
d=json.loads((out/'board.json').read_text())
def point(x,y):return round(int(x)/1e6,4),round(76-int(y)/1e6,4)
def gerber(name):
 codes={};dots=[];traces=[];prev=None
 for line in (out/('XR24.'+name)).read_text().splitlines():
  if m:=re.fullmatch(r'%ADD(\d+)C,([\d.]+)\*%',line):codes[int(m[1])]=float(m[2])
  elif m:=re.fullmatch(r'D(\d+)\*',line):w=codes[int(m[1])]
  elif m:=re.fullmatch(r'X(\d+)Y(\d+)D0([123])\*',line):
   xy=point(*m.groups()[:2])
   if m[3]=='3':dots.append((*xy,w))
   if m[3]=='1':traces.append((*prev,*xy,w))
   prev=xy
 assert line=='M02*'
 return dots,traces
p=[(a['x'],a['y'],a['dia'])for a in d['pads']if a['ref'][0]!='H']
log=[['输出','圆形图元','线段','结果']]
for k,n in enumerate(['GTL','GBL','GTS','GBS','GKO','GTO']):
 dots,lines=gerber(n)
 if k<2:
  assert sorted(dots)==sorted(p+[(x,y,.7)for _,x,y in d['vias']])
  assert sorted(lines)==sorted(tuple(r[2:])for r in d['tracks']if r[1]==k)
 elif k<4:
  assert sorted(dots)==sorted((x,y,round(w+.1,4))for x,y,w in p)
 elif k==4:assert len(lines)==4 and {l[:2]for l in lines}=={(0,0),(120,0),(120,76),(0,76)}
 else:assert len(lines)>40
 log.append([n,len(dots),len(lines),'一致'if k<5 else '有图元'])
for npth in [False,True]:
 name='NPTH'if npth else 'PTH'
 drills=[];codes={}
 for line in (out/('XR24-'+name+'.drl')).read_text().splitlines():
  if m:=re.fullmatch(r'(T\d+)C([\d.]+)',line):codes[m[1]]=float(m[2])
  elif line in codes:w=codes[line]
  elif m:=re.fullmatch(r'X([\d.]+)Y([\d.]+)',line):drills.append((float(m[1]),round(76-float(m[2]),4),w))
 expected=[(a['x'],a['y'],a['hole'])for a in d['pads']if (a['ref'][0]=='H')==npth]
 if not npth:expected+=[(x,y,.3)for _,x,y in d['vias']]
 assert sorted(drills)==sorted(expected)
 log.append([name,len(drills),0,'一致'])
save('cam',log)
print(log)
