"""Materialize project-local libraries and exact KiCad net names for the review boards.
Run after system.py and before kicad24.py. No severity overrides or exclusions.
"""
from balance import *
from collections import defaultdict
import re,hashlib
from roles import assign,feeds
boards=(('control','XL22'),('dist','XP24'),('power','XR24'))
def rd(path):
 with path.open(encoding='utf-8-sig')as f:return list(csv.reader(f))
def textfile(p,value):
 p.write_text(value,encoding='utf-8',newline='\n')
def formatboard(folder,code):
 d=out/folder
 brd=d/(code+'.kicad_pcb');sch=d/(code+'.kicad_sch')
 b=brd.read_text('utf8');a=sch.read_text('utf8')
 labels=rd(d/'verified.csv')
 data=read(folder+'/board.json')
 alias={}
 for ref,pin,func,net,x,y in labels[1:]:
  if net.startswith('NC_'):
   actual=func.replace('/','{slash}')
   alias[net]=f'unconnected-({ref}-{actual}-Pad{pin})'
   b=b.replace(f'unconnected-({ref}-{func}-Pad{pin})',alias[net])
  else:alias[net]='/'+net
 assert len(set(alias.values()))==len(alias)
 # The one-sheet labels are local. The PCB must include the root sheet slash.
 for net,can in alias.items():
  b=re.sub(r'(\(net \d+ )"'+re.escape(net)+r'"',lambda q:q[1]+'"'+can+'"',b)
 lib,body=a.split('\n)\n',1)
 top,lib=lib.split('(lib_symbols\n',1)
 # The old sheet origin was 30 mm rather than 24 steps of 1.27 mm.
 offset=round(30.48-float(labels[1][5]),6)
 assert abs(offset)<.481
 def grid(q):
  x,y=float(q[1]),float(q[2])+offset
  assert abs(1.27*round(x/1.27)-x)<.0001 and abs(1.27*round(y/1.27)-y)<.0001
  return '(at %g %g'%(round(x,2),round(y,2))
 body=re.sub(r'\(at ([-\d.]+) ([-\d.]+)',grid,body)
 for row in labels[1:]:row[5]=round(float(row[5])+offset,2)
 save(folder+'/verified.csv',labels)
 fpdir=d/(code+'.pretty')
 fpdir.mkdir(exist_ok=True)
 parts=data['parts']
 fpid={r:code+':'+r+'_'+re.sub('[^A-Za-z0-9._-]+','_',v['val']).strip('_') for r,v in parts.items()}
 paths=dict(re.findall(r'\(symbol\(lib_id "'+code+r':([^"]+)"\)[^\n]*?\(uuid ([^)]*)\)',body))
 assert set(paths)=={r for r in parts if not r.startswith('H')}
 def symbol(q):
  r=q[1];p=q[0]
  return re.sub(r'(\(property "Footprint" )"[^"]+"',lambda x:x[1]+'"'+fpid[r]+'"',p,count=1)
 lib=assign(folder,code,lib,labels)
 lib=re.sub(r'^\(symbol "'+code+r':([^"]+)"[^\n]*',symbol,lib,flags=re.M)
 body=re.sub(r'^\(symbol\(lib_id "'+code+r':([^"]+)"[^\n]*',symbol,body,flags=re.M)
 def footprintref(q):return q[1]+'(footprint "'+fpid[q[2]]+'")'
 body=re.sub(r'(\(path "[^"]+" \(reference "([^"]+)"\)[^\n]*?)\(footprint "[^"]+"\)',footprintref,body)
 lib,body=feeds(folder,code,lib,body,labels[1:])
 textfile(sch,top+'(lib_symbols\n'+lib+'\n)\n'+body)
 textfile(d/(code+'.kicad_sym'),'(kicad_symbol_lib (version 20211014) (generator xl650)\n'+lib.replace('(symbol "'+code+':','(symbol "')+'\n)\n')
 # The parts are as drawn, including orientation, drill and lead forming. The
 # library intentionally uses one name per reference to avoid merging packages
 # with the same value but a different pitch or mounting direction.
 inventory=[]
 def footprint(q):
  block=q[0]
  ref=re.search(r'\(fp_text reference "([^"]+)"',block)[1]
  is_mount=ref.startswith('H')
  ident=fpid[ref]
  header,rest=block.split('\n',1)
  header=re.sub(r'^\(footprint "[^"]+"',lambda m:'(footprint "'+ident+'"',header)
  attr='(attr board_only exclude_from_pos_files exclude_from_bom)' if is_mount else f'(path "/{paths[ref]}")(attr through_hole)'
  rest=re.sub(r'^\(path "/[^"]+"\)|^\(attr [^)]+\)','',rest,flags=re.M).lstrip()
  rest=re.sub(r'^\(attr [^)]+\)\n','',rest)
  name=ident.split(':',1)[1]
  local=re.sub(r'\(net \d+ "[^"]+"\)','',rest)
  local=local.replace('(fp_text reference "'+ref+'"','(fp_text reference "REF**"')
  textfile(fpdir/(name+'.kicad_mod'),f'(footprint "{name}" (version 20221018) (generator xl650) (layer "F.Cu")\n'+
           (attr if is_mount else '(attr through_hole)')+'\n'+local+'\n')
  inventory.append([ref,parts[ref]['val'],ident,'机械定位' if is_mount else '板上器件',rest.count('(pad "')])
  return header+'\n'+attr+'\n'+rest
 b=re.sub(r'^\(footprint "[^"]+"[^\n]*\n.*?^\)$',footprint,b,flags=re.S|re.M)
 assert len(inventory)==len(parts)
 textfile(brd,b)
 for name,suffix in [('sym','.kicad_sym'),('fp','.pretty')]:
  title=name+'_lib_table'
  s='('+title+'\n  (version 7)\n  (lib (name "'+code+'")(type "KiCad")(uri "'+chr(36)+'{KIPRJMOD}/'+code+suffix+'")(options "")(descr "XL650 D24.10 project library"))\n)\n'
  textfile(d/(name+'-lib-table'),s)
 config={'meta':{'filename':code+'.kicad_pro','version':1},
  'board':{'design_settings':{'rules':{'min_clearance':0.2,'min_track_width':0.2,'min_via_diameter':0.6,'min_through_hole_diameter':0.3,'min_via_annular_width':0.15,'min_hole_clearance':0.25,'min_hole_to_hole':0.25,'min_copper_edge_clearance':0.5}}},
  'net_settings':{'classes':[{'name':'Default','clearance':0.2,'track_width':0.25,'via_diameter':0.7,'via_drill':0.3}],'meta':{'version':3}}}
 textfile(d/(code+'.kicad_pro'),json.dumps(config,indent=2)+'\n')
 save(folder+'/local-library.csv',[['位号','值','项目封装','用途','焊盘或孔数'],*inventory])
 save(folder+'/net-alias.csv',[['逻辑网络','KiCad本页网络'],*sorted(alias.items())])
 print(code,len(paths),'symbols,',len(inventory),'footprints,',len(alias),'nets including NC')
if __name__=='__main__':
 for pair in boards:formatboard(*pair)
