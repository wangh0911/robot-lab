"""Isolated XR24 T5 simulation variant. No Gerbers or manufacturing release.

The T4 through-hole positions stay fixed. Three 0805 capacitors are added to the
back. Cross-check the new passive endpoints through KiCad, mutation tests and
physical geometry. Use the reviewed T4 files as inputs. Requires KiCad 8.0.x.
"""
import csv,hashlib,json,re,shutil,tempfile,uuid,xml.etree.ElementTree as ET
from pathlib import Path
import kicad24 as native
from balance import root,out,save

orig=out/'tune/T4'
code='XR24'
dest=out/'damping/T5'
lib='C0805_T5'
top='XR24 T5 - SIMULATION ONLY'
filters=[
 ('C9','68p C0G',14.8,41.5,('TRIP_A','SENSE_A')),
 ('C10','3n3 C0G',14.8,46.5,('SENSE_A','G_A')),
 ('C11','1n C0G',74.8,46.5,('SENSE_B','G_B')),
]
def uid(v):return str(uuid.uuid5(uuid.NAMESPACE_DNS,'sim24:T5:'+v))
def read(p):
 with p.open(encoding='utf-8-sig')as f:return list(csv.reader(f))
def put(p,s):p.write_text(s,encoding='utf8',newline='\n')

def change(work,extended=False,cols=4):
 # Replace identical values in both branches. Footprint IDs retain references.
 swaps=[('IRF3205PBF','MGP060N06L'),('1000u 35V P5','EEUFR1V102')]
 def update(src):
  src=src.replace('XR24 T4 - SIMULATION ONLY',top).replace('(rev "T4")','(rev "T5")')
  for a,b in swaps:
   src=src.replace(a,b).replace(a.replace(' ','_'),b)
  return src
 for file in read(out/'tune/inputs.csv')[1:]:
  full=root/file[0]
  assert hashlib.sha256(full.read_bytes()).hexdigest()==file[1]
  p=work/update(str(full.relative_to(orig)))
  p.parent.mkdir(exist_ok=True,parents=True)
  put(p,update(full.read_text('utf8')))
 # Verification labels use mm, local one-sheet net names.
 pins=read(out/'power/verified.csv')
 alias=read(out/'power/net-alias.csv')
 symbol=work/'XR24.kicad_sym'
 sch=work/'XR24.kicad_sch'
 comp=symbol.read_text('utf8')
 drawing=sch.read_text('utf8')
 def clone(lines,needle):
  seq=lines.splitlines()
  num=next(i for i,l in enumerate(seq)if l.startswith(needle))
  return '\n'.join(seq[num:num+4])
 base=clone(comp,'(symbol "C3"')
 embed=clone(drawing,'(symbol "XR24:C3"')
 placed=next(l for l in drawing.splitlines()if l.startswith('(symbol(lib_id "XR24:C3")'))
 libs=[];syms=[];items=[];paths=[]
 for i,(ref,val,px,py,names)in enumerate(filters):
  x,y=116.84+(i%cols)*129.54,round(384.81+(i//cols)*(33.02 if cols==6 else 38.1),2)
  def sub(t):
   return t.replace('C3_100n_X7R',lib).replace('100n X7R',val).replace('C3',ref)
  libs.append(sub(base));syms.append(sub(embed))
  a=sub(placed)
  a=re.sub(r'\(at ([-\d.]+) ([-\d.]+)',lambda q:'(at %g %g'%(round(x+float(q[1])-398.78,2),round(y+float(q[2])-60.96,2)),a)
  ids=iter([uid(ref),uid(ref+'p1'),uid(ref+'p2')])
  items.append(re.sub(r'\(uuid [0-9a-f-]+\)',lambda q:'(uuid '+next(ids)+')',a))
  for j,net in enumerate(names):
   sx=round(x+15.24,2);sy=round(y+5.08*j,2)
   items.append(f'(label "{net}"(at {sx} {sy} 0)(effects(font(size 1.27 1.27))(justify left bottom))(uuid {uid(ref+net)}))')
   pins.append([ref,str(j+1),'P'+str(j+1),net,str(sx),str(sy)])
  paths.append(f'(path "/{uid(ref)}" (reference "{ref}")(unit 1)(value "{val}")(footprint "XR24:{lib}"))')
 if extended:
  known={name for name,_ in alias}
  for n in sorted({row[3]for row in pins[1:]}-known):
   alias.append([n,'/'+n])
 put(symbol,comp.replace(base,base+'\n'+'\n'.join(libs)))
 drawing=drawing.replace(embed,embed+'\n'+'\n'.join(syms))
 items.append('(text "T5   /   C9 feedback   +   C10 and C11 sense filters   /   B.Cu, 0805"(at 106.68 364.49 0)(effects(font(size 2 2))(justify left))(uuid '+uid("note")+'))')
 if extended:
  items[-1]=items[-1].replace('T5   /   C9 feedback   +   C10 and C11 sense filters','T6   /   Two series pairs in parallel   -   C9:C16 A, C17:C24 B')
  drawing=drawing.replace('(rev "T5")','(rev "T6")')
 drawing=drawing.replace('(sheet_instances','\n'.join(items)+'\n(sheet_instances')
 assert drawing.rstrip().endswith('))')
 put(sch,drawing.rstrip()[:-2]+'\n'+'\n'.join(paths)+'\n))\n')
 for name,rows in [('verified',pins),('net-alias',alias)]:
  with (work/(name+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(rows)

def pcb(work):
 brd=work/'XR24.kicad_pcb'
 board=brd.read_text('utf8')
 signal={b:int(a)for a,b in re.findall(r'\(net (\d+) "/([^"]+)"\)',board)}
 def device(ref,value,layer,x,y,names):
  parent=ref!='REF**'
  name=(code+':' if parent else '')+lib
  start=f'(at {x} {y})(path "/{uid(ref)}")' if parent else '(version 20221018) (generator xl650)'
  if parent:
   body=f'(footprint "{name}" (layer "{layer}.Cu"){start}'
  else:body=f'(footprint "{name}" {start} (layer "{layer}.Cu")'
  flip='(justify mirror)' if layer=='B' else ''
  dy=-1.6 if layer=='B' else 1.6
  body+=f'\n(attr smd)\n(fp_text reference "{ref}"(at 0 {dy})(layer "{layer}.SilkS")(effects(font(size 0.85 0.75)(thickness 0.14)){flip}))'
  body+=f'\n(fp_text value "{value}"(at 0 0)(layer "{layer}.SilkS") hide(effects(font(size 1 1)(thickness 0.15)){flip}))'
  for j,off in enumerate([-1,1]):
   net=f'(net {signal[names[j]]} "/{names[j]}")'if parent else ''
   body+=f'\n(pad "{j+1}" smd rect(at {off} 0)(size 1.15 1.45)(layers "{layer}.Cu" "{layer}.Paste" "{layer}.Mask"){net})'
  return body+'\n)\n'
 put(work/('XR24.pretty/'+lib+'.kicad_mod'),device('REF**',lib,'F',0,0,None))
 extra=''
 for ref,val,x,y,names in filters:
  extra+=device(ref,val,'B',x,y,names)
  def track(n,*pts):
   return ''.join(f'(segment(start {a} {b})(end {c} {d})(width 0.25)(layer "B.Cu")(net {signal[n]}))\n'for (a,b),(c,d) in zip(pts,pts[1:]))
  if ref=='C9':
   extra+=track(names[0],(13.8,41.5),(13.8,39.7),(14.5,39))
   extra+=track(names[1],(15.8,41.5),(15.8,44))
  else:
   dx=x-14.8
   extra+=track(names[0],(13.8+dx,y),(13.8+dx,44))
   extra+=track(names[1],(15.8+dx,y),(18+dx,y))
 board=board.replace('(38 "B.Mask"', '(34 "B.Paste" user "b.paste") (35 "F.Paste" user "f.paste") (38 "B.Mask"')
 # KiCad uses numeric layer order even when names are supplied.
 board=board.replace('(34 "B.Paste" user "b.paste") (35 "F.Paste" user "f.paste") ','').replace('(36 "B.SilkS"', '(34 "B.Paste" user "b.paste") (35 "F.Paste" user "f.paste") (36 "B.SilkS"')
 put(brd,board.rstrip()[:-1]+'\n'+extra+')\n')
 return brd

def execute():
 with tempfile.TemporaryDirectory(prefix='xr24t5-')as temp:
  work=Path(temp)
  change(work);brd=pcb(work)
  er,eg=native.check(work,code,'erc')
  dr,dg=native.check(work,code,'drc')
  print('ERC, DRC, open, parity',len(eg[0]),*map(len,dg))
  for group in eg+dg:
   for issue in group[:6]:print(issue['type'],issue['description'],str(issue.get('items'))[:169])
  assert not any(eg+dg)
  pin=native.compare(work,code,work)
  assert len(pin)==166
  vn={c.attrib['ref']:c.findtext('value') for c in ET.parse(work/'net.xml').findall('components/comp')}
  desired={r[0]:r[2] for r in read(out/'tune/parts.csv')[1:]}
  desired.update(Q1='MGP060N06L',Q2='MGP060N06L',C1='EEUFR1V102',C5='EEUFR1V102')
  desired.update({r:v for r,v,*_ in filters})
  assert all(vn[r]==v for r,v in desired.items())
  base=brd.read_bytes()
  old=b'(segment(start 15.8 41.5)(end 15.8 44)'
  assert base.count(old)==1
  brd.write_bytes(base.replace(old,b'(segment(start 15.8 41.5)(end 15.8 43)'))
  _,off=native.check(work,code,'drc')
  assert len(off[1])>=1
  brd.write_bytes(base)
  brd.write_bytes(base.replace(b'(fp_text value "68p C0G"',b'(fp_text value "680p C0G"'))
  _,bad=native.check(work,code,'drc')
  assert any('C9' in str(q)for q in bad[2])
  brd.write_bytes(base)
  candidates=[work/('XR24.kicad_'+v)for v in ('pcb','sch','sym','pro')]+[work/'fp-lib-table',work/'sym-lib-table']
  fps=sorted((work/'XR24.pretty').glob('*.kicad_mod'))
  inputs=[['路径','SHA256']]
  for f in candidates+fps:
   t=dest/f.relative_to(work)
   t.parent.mkdir(parents=True,exist_ok=True)
   shutil.copyfile(f,t)
   inputs.append([t.relative_to(root).as_posix(),hashlib.sha256(f.read_bytes()).hexdigest()])
  for method,doc in [('erc',er),('drc',dr)]:
   put(dest.parent/(method+'.json'),json.dumps(doc,indent=2,ensure_ascii=False)+'\n')
  audit=['T5',er['kicad_version'],len(pin),len(fps),len(eg[0]),*map(len,dg),len(off[1]),len(bad[2]),len(desired),'未放行']
  save('damping/kicad.csv',[['版本','KiCad','电气脚','本地封装','ERC','DRC','断线','图板差异','断线反例','错值反例','复核位号','制造'],audit])
  save('damping/verified.csv',[['板','位号','针号','功能','网络','预期','原生输出','核验'],*pin])
  save('damping/inputs.csv',inputs)
  print(audit)
if __name__=='__main__':
 if not __debug__:raise SystemExit('Assertions required')
 execute()
