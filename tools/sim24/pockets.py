def lighten(k,d,cut,box,cyl):
 s=d['shape'];w,h,t=d['size']
 if k=='P01':
  # Mill the top face, leaving a perimeter and full-height screw lands.
  tool=box(w-16,h-16,2,0,0,t/2)
  for x,y,dia,*_ in d['holes']:tool=cut(tool,cyl(dia+8,6,x,y,0))
  s=cut(s,tool)
 if 'relief'in d:
  a,b,hc=d['relief']
  for f in (-1,1):
   tool=box(a,b,hc+1,0,0,f*(t-hc+1)/2)
   for x,y,dia,*_ in d['holes']:
    tool=cut(tool,cyl(dia+6,t+4,x,y))
   if k=='P09':
    for x in [-13,26]:tool=cut(tool,box(10,20,t+4,x,20,0))
   s=cut(s,tool)
 if 'pocket'in d:
  hub,rim,web=d['pocket'];depth=(t-web)/2
  tool=cut(cyl(w-2*rim,depth+1),cyl(hub,depth+2))
  from solid import move
  for face in (-1,1):
   tool2=tool
   if k=='H01' and face>0:
    for x in [-33,33]:
     for y in [-33,33]:tool2=cut(tool2,cyl(11,depth+3,x,y))
   s=cut(s,move(tool2,(0,0,face*(web+depth+1)/2))[0])
 if 'web'in d:
  # Keep end lands for P08 tapped holes and F05 through-bosses.
  depth=(t-d['web'])/2
  for sign in (-1,1):
   z=sign*(t-depth+1)/2
   tool=box(262,114.5,depth+1,0,0,z)
   for x in [-109,109]:
    for y in [-54,54]:tool=cut(tool,box(14,25,depth+3,x,y,z))
   for x,y,dia in d['holes']:tool=cut(tool,cyl(14,depth+3,x,y,z))
   s=cut(s,tool)
 if 'skin'in d:
  # Exterior skins, perimeter ribs and fan bosses.
  depth=t-d['skin']
  z=(d.get('outer',1)*-1)*(d['skin']+1)/2
  tool=box(w-12,h-12,depth+1,0,0,z)
  if k=='C02':
   for x,y,dia,*_ in d['holes']:
    if dia==3.4:tool=cut(tool,cyl(10,depth+3,x,y,z))
  if k=='C04':
   tool=cut(tool,cut(cyl(124,depth+3,0,0,z),cyl(115,depth+5,0,0,z)))
   tool=cut(tool,cyl(36,depth+3,0,0,z))
   for x in [-33,33]:
    for y in [-33,33]:tool=cut(tool,cyl(11,depth+3,x,y,z))
  s=cut(s,tool)
 if k in ['T12','T13']:
  s=cut(s,cyl(10.1,10,0,0,-5.5 if k=='T12' else 5.5))
 return s
