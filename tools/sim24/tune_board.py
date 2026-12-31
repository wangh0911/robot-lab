"""Produce and audit an isolated XR24/T4 study, never alter the released PCB.

The file names inside T4 preserve the original KiCad project and library names.
No fabrication files are emitted. Hold lead diameter and pulse performance open.
"""
from balance import root,out,save
import kicad24 as k
import csv,re,json,shutil,tempfile
import xml.etree.ElementTree as et
from pathlib import Path
from hashlib import sha256
src=out/'power'
mode='T4'
parts=[
 ('R1','45k3','44k2',44200,0.1,25,'国巨','MFP25SBRD52-44K2','C1781439',1872229,1.9,3.4),
 ('R2','10k','10k2',10200,0.1,25,'Stackpole','RNMF12BTE10K2','C3426973',3992287,2.4,6.4),
 ('R3','680k','2M2',2200000,1,100,'千志电子','MF1/4W-2.2MΩ±1% T','C127227',138508,2.3,6.5),
 ('R16','48k7','46k4',46400,0.1,50,'Vishay','RNC55H4642BSRE5','C3427382',3992698,2.4,6.4),
 ('R17','10k','10k',10000,0.1,25,'Stackpole','RNF14BTE10K0','C2441625',2533476,2.4,6.4),
 ('R18','680k','1M',1000000,1,100,'千志电子','MF1/4W-1MΩ±1% T','C119389',120658,2.3,6.5),
]

def values():
 for ref,a,b,ohm,band,ppm,mfr,pn,sku,page,dia,length in parts:
  old,new=[f'{s} {band}%'for s in (a,b)]
  yield ref,old,new,ohm,band,ppm,mfr,pn,sku,'https://item.szlcsc.com/'+str(page)+'.html',dia,length,10.16,.8,'核脚径、成形余量与最小订量','未核实','未下单'

def rewrite(work):
 target=work/'XR24.pretty'
 target.mkdir(exist_ok=True)
 for f in ('fp-lib-table','sym-lib-table','XR24.kicad_pro'):
  shutil.copyfile(src/f,work/f)
 # The name includes the resistance in the stock local footprint library.
 # Keep identifiers synchronized, independent of placement order or equal values.
 moves={}
 for ref,old,new,*_ in values():
  def lid(s):return ref+'_'+s.replace(' ','_').replace('%','')
  moves[lid(old)]=(lid(new),old,new)
 for fp in (src/'XR24.pretty').glob('*.kicad_mod'):
  if fp.stem not in moves:
   shutil.copyfile(fp,target/fp.name);continue
  nn,old,new=moves[fp.stem]
  data=fp.read_text('utf8').replace(fp.stem,nn).replace('"'+old+'"','"'+new+'"')
  (target/(nn+'.kicad_mod')).write_text(data,encoding='utf8')
 for f in ['XR24.kicad_sch','XR24.kicad_pcb','XR24.kicad_sym']:
  rows=(src/f).read_text('utf8').splitlines()
  next_value=None
  for n,line in enumerate(rows):
   if next_value and '(fp_text value "'in line:
    old,new=next_value
    assert '"'+old+'"'in line
    rows[n]=line.replace('"'+old+'"','"'+new+'"')
    next_value=None;continue
   for ident,(new_id,old,new) in moves.items():
    if '"XR24:'+ident+'"' not in line:continue
    if f.endswith('_pcb'):next_value=(old,new)
    else:assert '"'+old+'"'in line,(n,old)
    rows[n]=line.replace('"XR24:'+ident+'"','"XR24:'+new_id+'"').replace('"'+old+'"','"'+new+'"')
   if n==0 and f.endswith('_sch'):
    rows[n]=rows[n].replace('(lib_symbols','(title_block (title "XR24 T4 - SIMULATION ONLY") (rev "T4"))(lib_symbols')
   if n==1 and f.endswith('_pcb'):
    rows[n]+=' (title_block (title "XR24 T4 - SIMULATION ONLY") (rev "T4"))'
  assert not next_value
  (work/f).write_text('\n'.join(rows)+'\n',encoding='utf8')
 # Require unchanged positions, tracks, pads, vias and copper layer definitions.
 def physical(folder):
  return [l for l in (folder/'XR24.kicad_pcb').read_text('utf8').splitlines() if not l.startswith(('(general','(fp_text value','(footprint '))]
 assert physical(work)==physical(src)
 def anchors(folder):
  return [l.split('"')[-1] for l in (folder/'XR24.kicad_pcb').read_text('utf8').splitlines() if l.startswith('(footprint ')]
 assert anchors(work)==anchors(src)
 return sorted(f.relative_to(work)for f in work.rglob('*') if f.is_file())

def run():
 dest=out/'tune'/mode
 table=[['位号','原值','试配','Ω','精度%','温漂ppm','厂家','订货型号','立创编号','境内入口','体径mm','体长mm','孔距mm','钻孔mm','待复核','库存','状态'],*values()]
 audit=[['组合','KiCad','电气脚','本地封装','ERC','DRC','未接通','图板差异','单改板上R2检出数','交叉核值','制造状态']]
 files=[['路径','SHA256']]
 with tempfile.TemporaryDirectory(prefix='xr24-')as tmp:
  work=Path(tmp)
  items=rewrite(work)
  version=k.cli(root,'version')
  er,eg=k.check(work,'XR24','erc')
  dr,dg=k.check(work,'XR24','drc')
  assert not any(eg+dg),[(p['type'],p['description'])for e in eg+dg for p in e][:10]
  pins=k.compare(work,'XR24','power')
  assert len(pins)==160
  nets=et.parse(work/'net.xml')
  vn={c.attrib['ref']:c.findtext('value') for c in nets.findall('components/comp')}
  for ref,old,new,ohm,*_ in values():assert vn[ref]==new,(ref,new,vn[ref])
  p=work/'XR24.kicad_pcb'
  original=p.read_bytes()
  assert original.count(b'(fp_text value "10k2 0.1%"')==1
  p.write_bytes(original.replace(b'(fp_text value "10k2 0.1%"',b'(fp_text value "10k 0.1%"'))
  _,bad=k.check(work,'XR24','drc')
  p.write_bytes(original)
  assert any('R2' in str(x) for x in bad[2]),bad
  audit.append([mode,version,len(pins),len(items)-6,len(eg[0]),*map(len,dg),len(bad[2]),'六位号一致','仿真候选'])
  for name in items:
   t=dest/name
   t.parent.mkdir(parents=True,exist_ok=True)
   shutil.copyfile(work/name,t)
   files.append([t.relative_to(root).as_posix(),sha256(t.read_bytes()).hexdigest()])
  for method,doc in [('erc',er),('drc',dr)]:
   (dest.parent/(method+'.json')).write_text(json.dumps(doc,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
 save('tune/parts.csv',table)
 save('tune/kicad.csv',audit)
 save('tune/inputs.csv',files)
 print(audit[1])
if __name__=='__main__':
 if not __debug__:raise SystemExit('Require Python assertions')
 run()
