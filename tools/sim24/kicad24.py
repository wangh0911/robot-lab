"""Run the native KiCad CLI against copies, including parity and negative controls.
Usage from any directory: python tools/sim24/kicad24.py. Requires KiCad 8.0.9 or
a compatible CLI. The full test writes evidence only after the native checks run.
No changes to an installed symbol/footprint library or board under review.
"""
from balance import *
from project import boards,rd
from roles import sourcecheck
from collections import Counter
from pathlib import Path
from hashlib import sha256
import xml.etree.ElementTree as et
import tempfile,subprocess,shutil,os,re,sys
exe=os.environ.get('KICAD_CLI','kicad-cli')
def cli(folder,*args):
 p=subprocess.run([exe,*args],cwd=folder,capture_output=True,encoding='utf8',errors='replace',timeout=125)
 if p.returncode:
  raise RuntimeError(str(args)+' '+(p.stdout+p.stderr)[-620:])
 return p.stdout.strip()
def check(folder,code,action):
 ext='pcb'if action=='drc'else'sch'
 name=action+'.json'
 options=['--schematic-parity','--all-track-errors']if ext=='pcb'else[]
 cli(folder,ext,action,'--format','json','--severity-all',*options,'-o',name,code+'.kicad_'+ext)
 raw=json.loads((folder/name).read_bytes())
 groups=[raw.get(t,[])for t in ('violations','unconnected_items','schematic_parity')]
 if ext=='sch':groups=[[v for z in raw['sheets']for v in z['violations']],[],[]]
 else:assert all(t in raw for t in ('violations','unconnected_items','schematic_parity'))
 return raw,groups
def compare(folder,code,sub):
 cli(folder,'sch','export','netlist','--format','kicadxml','-o','net.xml',code+'.kicad_sch')
 nets=et.parse(folder/'net.xml')
 pins={}
 for net in nets.findall('nets/net'):
  for pt in net.findall('node'):
   key=pt.attrib['ref'],pt.attrib['pin']
   if key[0].startswith('#'):continue
   assert key not in pins
   pins[key]=net.attrib['name']
 names={r[0]:r[1]for r in rd(out/sub/'net-alias.csv')[1:]}
 lines=[]
 for ref,pin,func,net,*_ in rd(out/sub/'verified.csv')[1:]:
  native=pins.pop((ref,pin),None)
  expected=names[net]
  # KiCad XML unescapes the leading slash in the name of inverting pins.
  if native is None and net.startswith('NC_'):
   if not (code=='XR24'and func=='NC'):raise ValueError((ref,pin,func,net,'missing'))
   native='NC type, no net'
  else:
   assert native in (expected,expected.replace('{slash}','/')),(ref,pin,func,net,native,expected)
  lines.append([code,ref,pin,func,net,expected,native,'一致' if native!='NC type, no net' else '专用空脚'])
 assert not pins,list(pins)[:4]
 return lines
def challenge(folder,sub,code):
 sch=folder/(code+'.kicad_sch');brd=folder/(code+'.kicad_pcb')
 original=brd.read_text('utf8')
 rail={'control':'3V3','dist':'D1_TRACK','power':'VDD_A'}[sub]
 index=re.search(r'\(net (\d+) "/'+rail+r'"\)',original)[1]
 broken,count=re.subn(r'^\(segment.*?\(net '+index+r'\)\)\s*$', '',original,flags=re.M)
 assert count>=1,(code,index)
 brd.write_text(broken,encoding='utf8')
 raw,groups=check(folder,code,'drc')
 brd.write_text(original,encoding='utf8')
 assert groups[1],(code,'open missed')
 errors=[v for v in groups[1]if v.get('severity')=='error']
 assert errors,(code,'open not an error')
 result=[[code,'原生 DRC','移除 '+rail+' 走线',count,len(errors),'未接通','检出']]
 # Delete the true source on the controller. Remove the declared post-fuse/
 # post-resistor feed on power boards. The symbol library is left intact.
 text=sch.read_text('utf8')
 if code=='XL22':
  assert '(pin power_out line' in text
  bad=text.replace('(pin power_out line','(pin passive line',1)
  label='移除 A1 的 3V3 输出属性'
 else:
  lines=text.splitlines()
  bad='\n'.join(q for q in lines if not q.startswith('(symbol(lib_id "'+code+':ERC_FEED"'))
  label='移除受保护端供电声明'
 sch.write_text(bad,encoding='utf8')
 raw,groups=check(folder,code,'erc')
 errors=[v for v in groups[0]if v['type']=='power_pin_not_driven'and v['severity']=='error']
 assert errors,(code,[v['type']for v in groups[0]][:6])
 result.append([code,'原生 ERC',label,1 if code=='XL22'else (2 if code=='XR24'else 4),len(errors),'缺供电驱动','检出'])
 # A flag cannot prove current can flow. Separately sever an actual passive
 # path in memory and require the point-to-point graph validator to fail.
 pins=rd(out/sub/'verified.csv')[1:]
 refs={'XL22':[], 'XP24':['F1','F2','F3','F4'], 'XR24':['D3','D4','R10','D8','D9','R25']}[code]
 for ref in refs:
  broken=[v[:] for v in pins]
  p=next(r for r in broken if r[0]==ref and r[1]=='2')
  p[3]='CUT'
  try:sourcecheck(code,broken)
  except ValueError as e:
   assert ref+'.2' in str(e)
   result.append([code,'路径复核','断开 '+ref+'.2',1,1,'无源支路断开','检出'])
  else:raise RuntimeError('Passive break missed '+ref)
 return result
def main():
 version=cli(root,'version')
 print('KiCad CLI',version,flush=True)
 result=[['电路板','KiCad版本','原理图电气脚','配套封装含安装孔','ERC错误','ERC警告','DRC错误','DRC警告','未接通','图板差异','复核结论']]
 bad=[['板','检查','故障副本操作','修改数','检出数','现象','结论']]
 hashes=[['板','输入文件','SHA256']]
 verified=[['板','位号','针号','功能','逻辑网名','板上网名','KiCad输出','处理']]
 reports={}
 for sub,code in boards:
  source=out/sub
  with tempfile.TemporaryDirectory(prefix='review24-')as tmp:
   f=Path(tmp)
   candidates=[source/(code+'.kicad_'+s)for s in ('sch','pcb','pro','sym')]
   candidates.extend([source/'sym-lib-table',source/'fp-lib-table'])
   fps=sorted((source/(code+'.pretty')).glob('*.kicad_mod'))
   for p in candidates+fps:
    target=f/p.relative_to(source)
    target.parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(p,target)
    hashes.append([code,p.relative_to(root).as_posix(),sha256(p.read_bytes()).hexdigest()])
   er,eg=check(f,code,'erc')
   dr,dg=check(f,code,'drc')
   assert er['kicad_version']==dr['kicad_version']==version
   reports[sub,'erc']=er;reports[sub,'drc']=dr
   counts=[sum(v['severity']==s for v in group)for group in (eg[0],dg[0]) for s in ('error','warning')]
   print(code,'ERC/DRC',counts,'open',len(dg[1]),'parity',len(dg[2]),flush=True)
   assert not any(eg+dg),(code,[(v['type'],v['description'])for r in eg+dg for v in r][:8])
   rows=compare(f,code,sub)
   verified.extend(rows)
   result.append([code,version,len(rows),len(fps),*counts,len(dg[1]),len(dg[2]),'当前规则内'])
   bad.extend(challenge(f,sub,code))
 assert len(verified)==443 and len(bad)==17
 for (sub,method),doc in reports.items():
  (out/sub/(method+'.json')).write_text(json.dumps(doc,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
 save('kicad.csv',result);save('kicad-faults.csv',bad);save('kicad-netlist.csv',verified)
 save('kicad-input.csv',hashes)
 print(len(verified)-1,'positions;',len(bad)-1,'negative controls;',len(hashes)-1,'native inputs',flush=True)
if __name__=='__main__':
 if not __debug__:raise SystemExit('Do not run checks with Python optimization enabled')
 main()
