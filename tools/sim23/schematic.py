"""Generate two board-level net-label schematics, plus independent parse-and-compare."""
from balance import *
from uuid import uuid5,NAMESPACE_URL
from html import escape
import sys
sys.path.insert(0,str(root/'tmp/parser23'))
from kiutils.schematic import Schematic
from kiutils.board import Board
def names(r,n):
 if r=='A1':return ['J1.'+str(i+1) if i<22 else 'J3.'+str(i-21)for i in range(n)]
 if r.startswith('U'):return ('QB QC QD QE QF QG QH GND QHs /SRCLR SRCLK RCLK /OE SER QA VCC' if int(r[1:])<=2 else '/PL CP E F G H /QH GND QH DS A B C D INH VCC').split()
 if r.startswith('RN'):return ['COM']+['R'+str(i) for i in range(1,n)]
 if r=='D1':return ['K','A']
 if r.startswith('F'):return ['IN','OUT']
 return ['P'+str(i+1)for i in range(n)]
def build(folder,code,cols):
 path=out/folder
 d=json.loads((path/'board.json').read_text('utf8'))
 def uid(tag):return str(uuid5(NAMESPACE_URL,code+'/'+tag))
 def font(n=1.27,extra=''):return f'(effects (font (size {n} {n})) {extra})'
 def prop(i,s,x,y):
  key=['Reference','Value','Footprint','Datasheet'][i]
  return f'(property "{key}" "{s}" (id {i})(at {x} {y} 0){font(1.27,"hide" if i>=2 else "")})'
 def desc(ref,val,fp,x,y):return ''.join(prop(i,v,x,y+2.54*i)for i,v in enumerate([ref,val,fp,'']))
 lib=[];sch=[];lst=[];sv=[];levels=[30]*cols
 for r,a in d['parts'].items():
  if r.startswith('H'):continue
  col=levels.index(min(levels));x=round(22.86+col*93.98,2);y=round(levels[col],2)
  val=a['val'];fp=code+':'+val.replace(' ','_')
  pads=[p for p in d['pads']if p['ref']==r];N=len(pads)
  levels[col]+=N*5.08+20.32
  ref=r.rstrip('0123456789')
  ident=uid(r)
  lib.append(f'(symbol "{code}:{r}" (pin_names (offset 1.27))(in_bom yes)(on_board yes)'+desc(ref,val,fp,0,10.16)+
    f'(symbol "{r}_0_1"(rectangle (start -10.16 2.54)(end 10.16 {round(2.54-5.08*N,2)})(stroke(width 0.254)(type default)(color 0 0 0 0))(fill(type background)))) (symbol "{r}_1_1"')
  instance=f'(symbol(lib_id "{code}:{r}")(at {x} {y} 0)(unit 1)(in_bom yes)(on_board yes)(uuid {ident})'+desc(r,val,fp,x,y-10.16)
  sv.append(f'<rect x="{x-14}" y="{y-12}" width="88" height="{N*5.08+12}" rx="2" fill="#fcffff" stroke="#90afaf" stroke-width=".25"/><text x="{x-10}" y="{y-6}" fill="#006b69" font-size="3.4">{r}  ·  {escape(val)}</text>')
  for j,(p,n)in enumerate(zip(pads,names(r,N),strict=True)):
   i=p['pin'];net=p['net'];v=round(j*5.08,2);Y=round(y+v,2);X=round(x+15.24,2)
   lib.append(f'(pin passive line(at 15.24 {-v} 180)(length 5.08)(name "{n}"{font()})(number "{i}"{font()}))')
   instance+=f'(pin "{i}" (uuid {uid(r+"pin"+str(i))}))'
   nc=net.startswith('NC_')
   sym='no_connect' if nc else f'label "{net}"'
   symbol=f'(no_connect(at {X} {Y})'if nc else f'({sym}(at {X} {Y} 0){font(1.27,"(justify left bottom)")}'
   sch.append(symbol+f'(uuid {uid(r+"net"+str(i))}))')
   sv.append(f'<text x="{x-10}" y="{Y}" font-size="3">{i}   {n}</text><path d="M{x+12} {Y-1}h8" stroke="#658082" stroke-width=".3"/><text x="{x+22}" y="{Y}" font-size="3.1" fill="#974b13">{escape(net) if not nc else "×  NC"}</text>')
  lib.append('))');sch.append(instance+')')
  lst.append(f'(path "/{ident}" (reference "{r}")(unit 1)(value "{val}")(footprint "{fp}"))')
 assert max(levels)<550
 paper="A1" if cols>4 else "A2"
 s=[f'(kicad_sch (version 20211123)(generator eeschema)(uuid {uid("root")})(paper "{paper}")(lib_symbols',*lib,')',*sch,'(sheet_instances (path "/" (page "1")))(symbol_instances',*lst,'))']
 schfile=path/(code+'.kicad_sch')
 schfile.write_text('\n'.join(s),'utf8')
 (path/(code+'-nets.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{cols*464}" height="{max(levels)*4.8}" viewBox="0 0 {cols*94+12} {max(levels)}" fill="#163841" font-family="monospace"><rect width="100%" height="100%" fill="#eff7f6"/><text x="9" y="11" font-size="5">{code}  /  SIM 23    ·    NET LABELS    /    REVIEW ONLY</text>'+''.join(sv)+'</svg>','utf8')
 # Compare actual serialized geometry and labels to actual PCB pad nets.
 sch=Schematic().from_file(str(schfile));pcb=Board().from_file(str(path/(code+'.kicad_pcb')))
 at=lambda p:(round(p.X,3),round(p.Y,3))
 labels={at(l.position):l.text for l in sch.labels};nc={at(l.position)for l in sch.noConnects}
 pins={}
 for f in pcb.footprints:
  ref=next(t.text for t in f.graphicItems if t.type=='reference').strip(chr(34))
  if not ref.startswith('H'):
   for p in f.pads:pins[ref,p.number]=p.net.name
 verify=[]
 for a in sch.schematicSymbols:
  ref=a.properties[0].value
  z=next(l for l in sch.libSymbols if l.entryName==ref)
  for p in z.units[-1].pins:
   pt=round(a.position.X+p.position.X,3),round(a.position.Y-p.position.Y,3)
   name=pins.pop((ref,p.number.strip(chr(34)))).strip(chr(34))
   assert pt in nc if name.startswith('NC_')else labels[pt].strip(chr(34))==name,(ref,p.number,name,pt)
   verify.append([ref,p.number.strip(chr(34)),p.name.strip(chr(34)),name,*pt])
 assert not pins and len(verify)==len(labels)+len(nc)
 save(folder+'/verified.csv',[['位号','针号','功能','网络','原理图X','原理图Y'],*verify])
 print(code,len(verify),'pin labels verified')
if __name__=='__main__':
 build('pcb','XL22',7)
 build('power','XP23',4)
