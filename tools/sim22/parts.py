from balance import *
import ezdxf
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
 if 'pocket'in d:
  doc.layers.add('TURN_BOTH',color=3)
  for dia in (d['pocket'][0],w-2*d['pocket'][1]):m.add_circle((0,0),dia/2,dxfattribs={'layer':'TURN_BOTH'})
 doc.saveas(f)
 chk=ezdxf.readfile(f)
 assert not chk.audit().has_errors and chk.units==4

for k,d in read("spec.json")["parts"].items():
 if not d["make"]:continue
 w,h,t=d["size"]
 dxf(k,d,w,h,t)
print("DXF OK")
