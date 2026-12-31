"""Independent analytic segment, drill, placement and graph checks for board.json."""
import math,json,itertools
from collections import defaultdict
from power import out,save
b=json.loads((out/'board.json').read_text(encoding='utf8'))
parts=b['parts'];pads=b['pads'];tracks=b['tracks'];vias=b['vias']
def pt(a,b,c):
 x,y=b[0]-a[0],b[1]-a[1]
 u,v=c[0]-a[0],c[1]-a[1]
 t=max(0,min(1,(x*u+y*v)/(x*x+y*y or 1)))
 return math.hypot(u-t*x,v-t*y)
def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
def gap(a,b,c,d):
 if cross(a,b,c)*cross(a,b,d)<0 and cross(c,d,a)*cross(c,d,b)<0:return 0
 return min(pt(a,b,c),pt(a,b,d),pt(c,d,a),pt(c,d,b))
obj=[];holes=[]
for p in pads:
 a=(p['x'],p['y'])
 obj.append((p['net'],2,a,a,p['dia']/2))
 holes.append((a,p['hole']/2))
for n,x,y in vias:obj.append((n,2,(x,y),(x,y),.35));holes.append(((x,y),.15))
for n,k,x,y,u,v,w in tracks:obj.append((n,k,(x,y),(u,v),w/2))
parent=list(range(len(obj)))
def find(i):
 while parent[i]!=i:
  parent[i]=parent[parent[i]];i=parent[i]
 return i
cl=100;edge=100;bad=[];buckets=defaultdict(list)
for i,(n,k,a,b,r)in enumerate(obj):
 edge=min(edge,min(a[0],b[0],a[1],b[1],120-max(a[0],b[0]),76-max(a[1],b[1]))-r)
 cells=[(x,y)for x in range(int((min(a[0],b[0])-r-1)//4),int((max(a[0],b[0])+r+1)//4)+1)for y in range(int((min(a[1],b[1])-r-1)//4),int((max(a[1],b[1])+r+1)//4)+1)]
 for j in {j for z in cells for j in buckets[z]}:
  m,l,c,d,s=obj[j]
  if k+l==1:continue
  g=gap(a,b,c,d)-r-s
  if m!=n:
   cl=min(cl,g)
   if g<.18-1e-6:bad.append([n,m,a,c,round(g,4)])
  elif g<=1e-6:parent[find(i)]=find(j)
 for z in cells:buckets[z].append(i)
nets=defaultdict(set)
for i,(n,*_)in enumerate(obj):nets[n].add(find(i))
opens=[n for n,v in nets.items()if len(v)>1]
drill=min(math.dist(a,b)-r-s for (a,r),(b,s) in itertools.combinations(holes,2))
overlap=[]
for (a,x),(b,y) in itertools.combinations(parts.items(),2):
 p=x['box'];q=y['box']
 if min(min(p[k+2],q[k+2])-max(p[k],q[k])for k in (0,1))>0:overlap.append([a,b])
ring=min([.2]+[(p['dia']-p['hole'])/2 for p in pads if not p['ref'].startswith('H')])
print('short/clearance',bad[:5],'opens',opens,'overlap',overlap,'min',cl,edge,drill,ring)
assert not (bad or opens or overlap) and edge>=.5 and drill>=.25 and ring>=.18
summary=dict(pads=len(pads)-4,nets=sum(1 for k in nets if not k.startswith('NC_')),parts=len(parts)-4,tracks=len(tracks),vias=len(vias),clearance=round(cl,4),edge=round(edge,4),drill=round(drill,4),ring=round(ring,4),opens=0,shorts=0,overlap=0)
(out/'check.json').write_text(json.dumps(summary),encoding='utf8')
save('check',[list(summary),list(summary.values())])
print(summary)
