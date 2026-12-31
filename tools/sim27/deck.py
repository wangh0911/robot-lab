from base import *
def pocket(k):
 s=base(k);w,h,t=spec[k]['size'];holes=spec[k]['holes']
 if k=='P12':
  # open the middle of the two blind recesses; leave both cross-bore seats.
  s=cut(s,box(9,54,19))
  return s
 if k=='H13':
  for x in [-79,79]:s=cut(s,box(94,6,14,x))
  return s
 if k=='P02':
  s=clip(s,box(w,296,6));h=296
 if k=='P01':
  # original spans -1.5 .. 0.5 in the field. Underside z increases down.
  floor=.14
 elif k=='P02':floor=.15
 elif k=='P04':floor=.95
 else:floor=.18
 rim={'P01':10,'P02':7,'P04':7,'P05':6}[k]
 tool=box(w-2*rim,h-2*rim,5,0,0,floor+2.5)
 if k=='P04':
  tool=cut(tool,cyl(38,12))
  for y in (-35,35):tool=cut(tool,box(330,18,12,0,y))
  for x in (-137,137):tool=cut(tool,box(50,120,12,x))
 if k=='P02':
  for x in (-103,103):tool=cut(tool,box(50,224,12,x))
  for x in (-118,118):tool=cut(tool,box(16,240,12,x))
  for y in (-70,70):tool=cut(tool,box(270,13,12,0,y))
 if k=='P05':
  for z in (-76,19):
   s=cut(s,cyl(2.9,6,-22.5,z+10))
   tool=cut(tool,cyl(10,12,-22.5,z+10))
 for x,y,d,*_ in holes:
  if d<=5.5:tool=cut(tool,cyl(d+9,14,x,y))
 return clean(cut(s,tool))
if __name__=='__main__':
 for k in ['P01','P02','P04','P05','P12','H13']:
  a=pocket(k)
  export(D/(k+'.step'),a,1)
  print(k,round(volume(a)*.0027,2),round((volume(base(k))-volume(a))*.0027*(4 if k=='P12'else 1),2),flush=True)
