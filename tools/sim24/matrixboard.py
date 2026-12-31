"""T6: independent XR24 variant with sixteen discrete backside capacitors."""
from pathlib import Path
from balance import out,save,root
from filterboard import read,put,native
import csv,json,hashlib,re,shutil,tempfile,xml.etree.ElementTree as ET,uuid
import filterboard as f

dest=out/'stable/T6'
code='XR24'
lib='C0805_T6'
def uid(v):return str(uuid.uuid5(uuid.NAMESPACE_DNS,'sim24:T6:'+v))

def bank():
 # Through-hole R2 and R3 terminals define each filter's external nodes.
 caps=[]
 for g,val in enumerate(('3n3 C0G','68p C0G','1n C0G','15p C0G')):
  branch='AB'[g//2]
  for lane in range(2):
   key=f'M{g}{lane}'
   x=round(3.25+60*(g//2)+5.15*(g%2)+2.4*lane,2)
   for p,y in enumerate((39.,43.)):
    n=9+g*4+lane*2+p
    nets=(key,'SENSE_'+branch) if p else (('G_' if g%2==0 else 'TRIP_')+branch,key)
    caps.append((f'C{n}',val,x,y,nets))
 return caps

def pcb(work):
 board=(work/'XR24.kicad_pcb').read_text('utf8')
 signal={b:int(a)for a,b in re.findall(r'\(net (\d+) "/([^"]+)"\)',board)}
 new=''
 for ix,net in enumerate(sorted({n for *_,p in bank()for n in p}-set(signal)),37):
  signal[net]=ix
  new+=f'(net {ix} "/{net}")\n'
 assert len(new.strip().splitlines())==8
 board=board.replace('(net 0 "")','(net 0 "")\n'+new)
 board=board.replace('(rev "T5")','(rev "T6")')
 board=board.replace('(36 "B.SilkS"', '(34 "B.Paste" user "b.paste") (35 "F.Paste" user "f.paste") (36 "B.SilkS"')
 def footprint(ref,val,x,y,nets):
  parent=ref!='REF**'
  side='B' if parent else 'F'
  if parent:s=f'(footprint "XR24:{lib}" (layer "B.Cu")(at {x} {y})(path "/{uid(ref)}")'
  else:s=f'(footprint "{lib}" (version 20221018) (generator xl650)(layer "F.Cu")'
  flip='(justify mirror)' if parent else ''
  for typ,text in [('reference',ref),('value',val)]:
   s+=f'\n(fp_text {typ} "{text}"(at 0 0)(layer "{side}.SilkS") hide(effects(font(size 0.8 0.75)(thickness 0.14)){flip}))'
  for i,dy in enumerate((-1,1)):
   net=f'(net {signal[nets[i]]} "/{nets[i]}")'if parent else ''
   s+=f'\n(pad "{i+1}" smd rect(at 0 {dy if parent else -dy})(size 1.45 1.15)(layers "{side}.Cu" "{side}.Paste" "{side}.Mask"){net})'
  return s+'\n(attr smd))\n'
 put(work/('XR24.pretty/'+lib+'.kicad_mod'),footprint('REF**',lib,0,0,None))
 extra=''.join(footprint(*c)for c in bank())
 tracks=[]
 def tap(n,*pts):
  for p,q in zip(pts,pts[1:]):
   tracks.append([n,*p,*q,.25])
 for i,(_,_,x,y,nets)in enumerate(bank()[::2]):
  tap(nets[1],(x,40),(x,42))
 for j,c in enumerate('AB'):
  dx=j*60
  tap('G_'+c,(dx+7.5,36),(dx+7.5,36.15),(dx+5.65,38),(dx+3.25,38))
  tap('TRIP_'+c,(dx+11.5,36),(dx+11.5,37.3),(dx+10.8,38),(dx+8.4,38))
  tap('SENSE_'+c,(dx+3.25,44),(dx+5.65,44),(dx+7.5,44),(dx+8.4,44),(dx+10.8,44))
  tap('SENSE_'+c,(dx+7.5,44),(dx+7.5,46.16))
  # Avoid a dense silkscreen over 0805 pads. Ref mapping is explicit in assembly SVG.
  for text,x,y in [('A9'if not j else'B17',dx+14.9,41.5)]:
   extra+=f'(gr_text "{text}"(at {x} {y})(layer "B.SilkS")(effects(font(size 1 1)(thickness 0.15))(justify mirror)))\n'
 for n,x,y,a,b,w in tracks:
  extra+=f'(segment(start {x} {y})(end {a} {b})(width {w})(layer "B.Cu")(net {signal[n]}))\n'
 file=work/'XR24.kicad_pcb'
 put(file,board.rstrip()[:-1]+'\n'+extra+')\n')
 return file

def execute():
 # The shared drawing generator copies only reviewed T4 files.
 f.filters=bank()
 f.lib=lib
 f.top='XR24 T6 - SIMULATION ONLY'
 f.uid=uid
 with tempfile.TemporaryDirectory(prefix='xr24t6-')as temp:
  work=Path(temp)
  f.change(work,extended=True);brd=pcb(work)
  er,eg=native.check(work,code,'erc')
  dr,dg=native.check(work,code,'drc')
  print('ERC, DRC, open, parity',len(eg[0]),*map(len,dg),flush=True)
  for group in eg+dg:
   for issue in group[:6]:print(issue['type'],issue['description'],str(issue.get('items'))[:189])
  assert not any(eg+dg)
  pin=native.compare(work,code,work)
  assert len(pin)==192
  vn={c.attrib['ref']:c.findtext('value') for c in ET.parse(work/'net.xml').findall('components/comp')}
  desired={r[0]:r[2] for r in read(out/'tune/parts.csv')[1:]}
  desired.update(Q1='MGP060N06L',Q2='MGP060N06L',C1='EEUFR1V102',C5='EEUFR1V102')
  desired.update({r:v for r,v,*_ in bank()})
  assert len(desired)==26 and all(vn[r]==v for r,v in desired.items())
  base=brd.read_bytes()
  link=b'(segment(start 3.25 40)(end 3.25 42)'
  assert base.count(link)==1
  brd.write_bytes(base.replace(link,b'(segment(start 3.25 40)(end 3.25 40.5)'))
  _,off=native.check(work,code,'drc')
  assert len(off[1])>=1
  brd.write_bytes(base.replace(b'(fp_text value "15p C0G"',b'(fp_text value "150p C0G"',1))
  _,bad=native.check(work,code,'drc')
  assert any('C21' in str(q)for q in bad[2])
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
  audit=['T6',er['kicad_version'],len(pin),len(fps),len(eg[0]),*map(len,dg),len(off[1]),len(bad[2]),len(desired),'未放行']
  save('stable/kicad.csv',[['版本','KiCad','电气脚','本地封装','ERC','DRC','断线','图板差异','断线反例','错值反例','复核位号','制造'],audit])
  save('stable/verified.csv',[['板','位号','针号','功能','网络','预期','原生输出','核验'],*pin])
  save('stable/inputs.csv',inputs)
  save('stable/pads.csv',[['位号','型号','从正面投影X','从正面投影Y','背面镜像X','上焊盘','下焊盘']]+
    [[ref,v,x,y,round(120-x,2),*pair]for ref,v,x,y,pair in bank()])
  print(audit)
if __name__=='__main__':
 if not __debug__:raise SystemExit('Require Python assertions')
 execute()
