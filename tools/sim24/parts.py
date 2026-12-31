from balance import *
import ezdxf
def dxf(k,d,w,h,t,directory=None,review=""):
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
  if 'edge'in d:m.add_lwpolyline(d['edge'],close=True)
  else:slot(0,0,w,0)
  if d['size'][1]:slot(0,0,d['size'][1],0)
 else:
  if 'edge'in d:m.add_lwpolyline(d['edge'],close=True)
  else:path(w,h)
  if d['kind']=='tube':path(w-2*d['wall'],h-2*d['wall'])
 for x,y,b,*s in d['holes']:slot(x,y,b,s[0]if s else 0)
 if k=='H09':
  m.add_line((-9,-70),(-9,70));m.add_line((9,-70),(9,70))
  m.add_arc((0,70),9,0,180);m.add_arc((0,-70),9,180,360)
  doc.layers.add('M3_INSERT_D4_2_DEEP_7_5',color=2)
  for sgn in (-1,1):
   for x in [-11,11]:m.add_lwpolyline([(x+u,sgn*(91.85-v))for u,v in [(-2.1,0),(-2.1,7.5),(2.1,7.5),(2.1,0)]],dxfattribs={'layer':'M3_INSERT_D4_2_DEEP_7_5'})
 if 'boltCross'in d:
  x,y,z,dia=d['boltCross']
  doc.layers.add('SIDE_VIEW_X_CROSS_3_4',color=3)
  layer={'layer':'SIDE_VIEW_X_CROSS_3_4'}
  m.add_lwpolyline([(w+12+u,v)for u,v in [(0,-h/2),(t,-h/2),(t,h/2),(0,h/2)]],close=True,dxfattribs=layer)
  m.add_circle((w+12+t/2+z,y),dia/2,dxfattribs=layer)
  if k=='H14':
   doc.layers.add('M4_D3_3_DEPTH11_CHAMFER_1_25',color=4)
   m.add_circle((0,0),1.65,dxfattribs={'layer':'M4_D3_3_DEPTH11_CHAMFER_1_25'})
   for u in (-1,1):
    for v in (-1,1):m.add_line((u*6.4,v*7.65),(u*7.65,v*6.4),dxfattribs={'layer':'M4_D3_3_DEPTH11_CHAMFER_1_25'})
 if k in ['C04','H01']:
  doc.layers.add('KEEP_LAND_UNDERSIDE',color=2)
  for x in (-33,33):
   for z in (-33,33):m.add_circle((x,z),5.5,dxfattribs={'layer':'KEEP_LAND_UNDERSIDE'})
  if k=='C04':
   for g in [36,115,124]:m.add_circle((0,0),g/2,dxfattribs={'layer':'KEEP_LAND_UNDERSIDE'})
   m.add_lwpolyline([(-152,-149),(152,-149),(152,149),(-152,149)],close=True,dxfattribs={'layer':'KEEP_LAND_UNDERSIDE'})
 if 'keyseat'in d:
  _,a,b,top=d['keyseat']
  alpha=math.atan2(84,math.sqrt(288**2-84**2)) if k=='A02' else 0
  doc.layers.add('BROACH_ALLOWANCE',color=2)
  def turn(x,y):return (math.cos(alpha)*x-math.sin(alpha)*y,math.sin(alpha)*x+math.cos(alpha)*y)
  m.add_lwpolyline([turn(x,y) for x,y in [(-a/2-.006,0),(-a/2-.006,top),(a/2+.006,top),(a/2+.006,0)]],dxfattribs={'layer':'BROACH_ALLOWANCE'})
 if d.get('keyways'):
  doc.layers.add('SHAFT_SIDE_VIEW',color=5)
  layer={'layer':'SHAFT_SIDE_VIEW'}
  # Local radial plane/end view and distinct axial projection are inspection references.
  m.add_lwpolyline([(w+10+u,v)for u,v in [(0,-w/2),(t,-w/2),(t,w/2),(0,w/2)]],close=True,dxfattribs=layer)
  for key,width,b,z,length in d['keyways']:
   m.add_lwpolyline([(w+10+t/2+z+u,v)for u,v in [(-length/2,b),(length/2,b),(length/2,w/2),(-length/2,w/2)]],close=True,dxfattribs=layer)
   m.add_lwpolyline([(-width/2,w/2),(-width/2,b),(width/2,b),(width/2,w/2)],dxfattribs=layer)
 if 'splitPins'in d:
  doc.layers.add('MATCH_DRILL',color=3)
  for x,y,b in d['splitPins']:m.add_circle((x,y),b/2,dxfattribs={'layer':'MATCH_DRILL'})
 if k=='H09':
  doc.layers.add('END_INSERT_VIEW',color=5)
  layer={'layer':'END_INSERT_VIEW'}
  for sign in (-1,1):
   base=sign*(h/2+16)
   m.add_lwpolyline([(-w/2,base-5),(w/2,base-5),(w/2,base+5),(-w/2,base+5)],close=True,dxfattribs=layer)
   for x in (-11,11):m.add_circle((x,base+(0 if sign>0 else 1)),2.1,dxfattribs=layer)
   m.add_text(('UPPER' if sign>0 else 'LOWER')+' X/Z  2X DIA4.2 DP7.5',height=1.25,dxfattribs=layer).set_placement((-20,base+7))
 if k=='H10':
  doc.layers.add('THREAD_NOTE',color=2)
  m.add_text('H11 3X M2 TAP THRU - DRILL 1.60 REF',height=1.35,dxfattribs={'layer':'THREAD_NOTE'}).set_placement((-24,h/2+4))
 if k=='S22':
  doc.layers.add('CROSS_DRILL',color=4)
  for v in (-7,7):
   for off in [-1.05,1.05]:m.add_line((-13,v+off),(13,v+off),dxfattribs={'layer':'CROSS_DRILL'})
 if 'seat'in d:
  x,y,a,b=d['seat']
  m.add_lwpolyline([(x+u*a/2,y+v*b/2) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],close=True)
 f=(directory or out/'parts')/(k+'.dxf')
 if review:
  doc.layers.add("REVIEW_ONLY",color=1)
  m.add_text(review,height=1.4,dxfattribs={"layer":"REVIEW_ONLY"}).set_placement((-w/2,max(w if d['kind']=='round' else h,12)/2+6))
 if 'relief'in d:
  doc.layers.add('RELIEF_LIMIT_BOTH',color=4)
  a,b,hc=d['relief']
  m.add_lwpolyline([(u*a/2,v*b/2) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],close=True,dxfattribs={'layer':'RELIEF_LIMIT_BOTH'})
  for x,y,dia,*_ in d['holes']:m.add_circle((x,y),dia/2+3,dxfattribs={'layer':'RELIEF_LIMIT_BOTH'})
  if k=='P09':
   for x in [-13,26]:m.add_lwpolyline([(x+u*5,20+v*10)for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],close=True,dxfattribs={'layer':'RELIEF_LIMIT_BOTH'})
 if 'pocket'in d:
  doc.layers.add('TURN_BOTH',color=3)
  for dia in (d['pocket'][0],w-2*d['pocket'][1]):m.add_circle((0,0),dia/2,dxfattribs={'layer':'TURN_BOTH'})
 if k=='P01':
  doc.layers.add('MILL_TOP_1MM_LIMITS',color=4)
  m.add_lwpolyline([(a*(w/2-8),b*(h/2-8))for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]],close=True,dxfattribs={'layer':'MILL_TOP_1MM_LIMITS'})
  for x,y,dia,*_ in d['holes']:m.add_circle((x,y),dia/2+4,dxfattribs={'layer':'MILL_TOP_1MM_LIMITS'})
 doc.saveas(f)
 chk=ezdxf.readfile(f)
 assert not chk.audit().has_errors and chk.units==4

if __name__=="__main__":
 for k,d in read("spec.json")["parts"].items():
  if not d["make"]:continue
  w,h,t=d["size"]
  dxf(k,d,w,h,t)
 print("DXF OK")
