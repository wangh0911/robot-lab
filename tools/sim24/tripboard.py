"""XR24 T7. Layout trial only. 3 x 3 capacitors, 0603 metric 1608.
Nominal lands and keepout based on KiCad Capacitor_SMD C_0603_1608Metric.
No fabrication export. No clearance assumptions on assembled enclosure.
"""
from pathlib import Path
import csv,json,hashlib,re,shutil,tempfile,xml.etree.ElementTree as ET,uuid
from balance import out,save,root
from filterboard import read,put,native
import filterboard as f
dest=out/'triple/T7'
code='XR24'
lib='C0603_T7'
def uid(v):return str(uuid.uuid5(uuid.NAMESPACE_DNS,'sim24:T7:'+v))

# Stagger columns clear of the 3.5, 7.5 and 11.5 through-hole axes.
xs=(2.27,4.73,6.27,8.73,10.27,12.73)
ys=(38.08,41.08,44.08)
def bank():
 caps=[]
 for g,v in enumerate(('3n3 C0G','68p C0G','1n C0G','15p C0G')):
  c='AB'[g//2]
  for lane in range(3):
   x=xs[g%2*3+lane]+60*(g//2)
   nodes=[('G_' if not g%2 else 'TRIP_')+c,f'X{g}{lane}0',f'X{g}{lane}1','SENSE_'+c]
   for p,y in enumerate(ys):
    n=9+g*9+3*lane+p
    caps.append((f'C{n}',v,round(x,3),y,tuple(nodes[p:p+2])))
 return caps

def traces():
 tracks=[]
 def tap(n,*pts):
  for p,q in zip(pts,pts[1:]):
   tracks.append([n,*[round(x,4)for x in (*p,*q)],.25])
 for i,(_,_,x,y,nets)in enumerate(bank()):
  if i%3!=2:
   tap(nets[1],(x,y+.775),(x,ys[i%3+1]-.775))
 for j,c in enumerate('AB'):
  dx=j*60
  a,b,d,e,g,h=[v+dx for v in xs]
  t,u=37.305,44.855
  tap('G_'+c,(dx+7.5,36),(dx+7.5,36.075),(d,t),(b,t),(a,t))
  tap('TRIP_'+c,(dx+11.5,36),(dx+11.5,36.075),(g,t),(e,t))
  tap('TRIP_'+c,(g,t),(h,t))
  tap('SENSE_'+c,(a,u),(b,u),(d,u),(dx+7.5,u),(e,u),(g,u),(h,u))
  tap('SENSE_'+c,(dx+7.5,u),(dx+7.5,46.16))
 return tracks

def pcb(work):
 board=(work/'XR24.kicad_pcb').read_text('utf8')
 signal={b:int(a)for a,b in re.findall(r'\(net (\d+) "/([^"]+)"\)',board)}
 new=''
 for ix,net in enumerate(sorted({n for *_,p in bank()for n in p}-set(signal)),37):
  signal[net]=ix
  new+=f'(net {ix} "/{net}")\n'
 assert len(new.strip().splitlines())==24
 board=board.replace('(net 0 "")','(net 0 "")\n'+new)
 board=board.replace('(rev "T5")','(rev "T7")')
 board=board.replace('(36 "B.SilkS"', '(34 "B.Paste" user "b.paste") (35 "F.Paste" user "f.paste") (36 "B.SilkS"')
 board=board.replace('(44 "Edge.Cuts" user)','(44 "Edge.Cuts" user) (46 "B.CrtYd" user "b.courtyard") (47 "F.CrtYd" user "f.courtyard") (48 "B.Fab" user "b.fabrication") (49 "F.Fab" user "f.fabrication")')
 def footprint(ref,val,x,y,nets):
  parent=ref!='REF**'
  side='B' if parent else 'F'
  if parent:s=f'(footprint "XR24:{lib}" (layer "B.Cu")(at {x} {y})(path "/{uid(ref)}")'
  else:s=f'(footprint "{lib}" (version 20221018) (generator xl650)(layer "F.Cu")'
  flip='(justify mirror)' if parent else ''
  for typ,text in [('reference',ref),('value',val)]:
   s+=f'\n(fp_text {typ} "{text}"(at 0 0)(layer "{side}.SilkS") hide(effects(font(size 0.8 0.75)(thickness 0.14)){flip}))'
  for a,b,layer in [(.73,1.48,'CrtYd'),(.4,.8,'Fab')]:
   s+=f'\n(fp_rect(start {-a} {-b})(end {a} {b})(layer "{side}.{layer}")(width 0.05)(fill none))'
  for i,dy in enumerate((-.775,.775)):
   net=f'(net {signal[nets[i]]} "/{nets[i]}")'if parent else ''
   s+=f'\n(pad "{i+1}" smd roundrect(at 0 {dy if parent else -dy})(size 0.95 0.9)(layers "{side}.Cu" "{side}.Paste" "{side}.Mask")(roundrect_rratio 0.25){net})'
  return s+'\n(attr smd))\n'
 put(work/('XR24.pretty/'+lib+'.kicad_mod'),footprint('REF**',lib,0,0,None))
 extra=''.join(footprint(*c)for c in bank())
 for text,x in [('A9',15.7),('B27',75.7)]:
  extra+=f'(gr_text "{text}"(at {x} 41.5)(layer "B.SilkS")(effects(font(size 1 1)(thickness 0.15))(justify mirror)))\n'
 for n,x,y,a,b,w in traces():
  extra+=f'(segment(start {x} {y})(end {a} {b})(width {w})(layer "B.Cu")(net {signal[n]}))\n'
 file=work/'XR24.kicad_pcb'
 put(file,board.rstrip()[:-1]+'\n'+extra+')\n')
 return file

def execute():
 # The shared drawing generator copies only reviewed T4 files.
 f.filters=bank()
 f.lib=lib
 f.top='XR24 T7 - SIMULATION ONLY'
 f.uid=uid
 with tempfile.TemporaryDirectory(prefix='xr24t7-')as temp:
  work=Path(temp)
  f.change(work,extended=True,cols=6)
  sch=work/'XR24.kicad_sch'
  drawing=sch.read_text('utf8').replace('(rev "T6")','(rev "T7")').replace('T6   /   Two series pairs in parallel   -   C9:C16 A, C17:C24 B   /   B.Cu, 0805','T7   /   Three parallel strings of three series capacitors   -   C9:C26 A, C27:C44 B   /   B.Cu, 0603')
  assert 'rev "T7"' in drawing and 'B.Cu, 0603' in drawing
  put(sch,drawing)
  brd=pcb(work)
  er,eg=native.check(work,code,'erc')
  dr,dg=native.check(work,code,'drc')
  print('ERC, DRC, open, parity',len(eg[0]),*map(len,dg),flush=True)
  for group in eg+dg:
   for issue in group[:6]:print(issue['type'],issue['description'],str(issue.get('items'))[:189])
  assert not any(eg+dg)
  pin=native.compare(work,code,work)
  assert len(pin)==232
  vn={c.attrib['ref']:c.findtext('value') for c in ET.parse(work/'net.xml').findall('components/comp')}
  desired={r[0]:r[2] for r in read(out/'tune/parts.csv')[1:]}
  desired.update(Q1='MGP060N06L',Q2='MGP060N06L',C1='EEUFR1V102',C5='EEUFR1V102')
  desired.update({r:v for r,v,*_ in bank()})
  assert len(desired)==46 and all(vn[r]==v for r,v in desired.items())
  base=brd.read_bytes()
  link=b'(segment(start 2.27 38.855)(end 2.27 40.305)'
  assert base.count(link)==1
  brd.write_bytes(base.replace(link,b'(segment(start 2.27 38.855)(end 2.27 39.355)'))
  _,off=native.check(work,code,'drc')
  assert len(off[1])>=1
  brd.write_bytes(base.replace(b'(fp_text value "15p C0G"',b'(fp_text value "150p C0G"',1))
  _,bad=native.check(work,code,'drc')
  assert any('C36' in str(q)for q in bad[2])
  brd.write_bytes(base)
  candidates=[work/('XR24.kicad_'+v)for v in ('pcb','sch','sym','pro')]+[work/'fp-lib-table',work/'sym-lib-table']
  fps=sorted((work/'XR24.pretty').glob('*.kicad_mod'))
  inputs=[['路径','SHA256']]
  for p in candidates+fps:
   t=dest/p.relative_to(work)
   t.parent.mkdir(parents=True,exist_ok=True)
   shutil.copyfile(p,t)
   inputs.append([t.relative_to(root).as_posix(),hashlib.sha256(p.read_bytes()).hexdigest()])
  for method,doc in [('erc',er),('drc',dr)]:
   put(dest.parent/(method+'.json'),json.dumps(doc,indent=2,ensure_ascii=False)+'\n')
  audit=['T7',er['kicad_version'],len(pin),len(fps),len(eg[0]),*map(len,dg),len(off[1]),len(bad[2]),len(desired),'未放行']
  save('triple/kicad.csv',[['版本','KiCad','电气脚','本地封装','ERC','DRC','断线','图板差异','断线反例','错值反例','复核位号','制造'],audit])
  save('triple/verified.csv',[['板','位号','针号','功能','网络','预期','原生输出','核验'],*pin])
  save('triple/inputs.csv',inputs)
  save('triple/pads.csv',[['位号','型号','从正面投影X','从正面投影Y','背面镜像X','上焊盘','下焊盘']]+
    [[ref,v,x,y,round(120-x,2),*pair]for ref,v,x,y,pair in bank()])
  print(audit)
if __name__=='__main__':
 if not __debug__:raise SystemExit('Require Python assertions')
 execute()
