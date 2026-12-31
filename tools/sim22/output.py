"""Manufacturing REVIEW files. Gerber RS-274X coordinates in mm. Not released."""
from pcb import *
from check import summary
d=json.loads((out/'board.json').read_text())
tracks=d['tracks'];vias=d['vias']
assert d['pads']==pads
def write(name,lines): (out/name).write_text('\n'.join(lines)+'\n',encoding='utf8')
nets={n:i+1 for i,n in enumerate(ends)}
board=['(kicad_pcb (version 20221018) (generator xl22)','(general (thickness 1.6)) (paper "A4")','(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user "b.silkscreen") (37 "F.SilkS" user "f.silkscreen") (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))','(setup (pad_to_mask_clearance 0.05))','(net 0 "")']+[f'(net {i} "{n}")'for n,i in nets.items()]
board.append('(gr_rect (start 0 0)(end 94 152)(stroke (width 0.05)(type default))(fill none)(layer "Edge.Cuts"))')
silk=[]
# compact stroke alphabet for front legend
letters={'0':'02860','1':'147','2':'02345768','3':'02587 35','4':'035 28','5':'203586','6':'206853','7':'026','8':'02860 35','9':'853028','A':'6028 35','C':'2068','J':'02863','N':'6028','R':'602530 48','U':'0682','H':'06 28 35'}
letters.update({'2':'025368','6':'206853','9':'853025','N':'6082','R':'60253 48'})
def mark(ref,x,y):
 for i,c in enumerate(ref):
  for stroke in letters[c].split():
   pts=[(x+1.08*i+.375*(int(a)%3),y+.54*(int(a)//3))for a in stroke]
   silk.extend(zip(pts,pts[1:]))
svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 98 156" width="940" height="1520"><rect width="94" height="152" rx="1" fill="#123842"/>']
for name,layer,x,y,u,v,w in sorted(tracks,key=lambda r:-r[1]):
 side=['F.Cu','B.Cu'][layer]
 board.append(f'(segment(start {x} {y})(end {u} {v})(width {w})(layer "{side}")(net {nets[name]}))')
 color=['#efaf5b','#3dcfc9'][layer]
 svg.append(f'<path d="M{x} {y}L{u} {v}" stroke="{color}" opacity=".77" stroke-width="{w}" stroke-linecap="round"><title>{name}</title></path>')
for name,x,y in vias:
 board.append(f'(via(at {x} {y})(size 0.7)(drill 0.3)(layers "F.Cu" "B.Cu")(net {nets[name]}))')
 svg.append(f'<circle cx="{x}" cy="{y}" r=".24" stroke="#ebe5c9" fill="#122636" stroke-width=".16"/>')
for ref,part in parts.items():
 a=[p for p in pads if p['ref']==ref]
 x0,y0=a[0]['x'],a[0]['y']
 x,y,u,v=part['box']
 typ=part['val'];hole=ref.startswith('H')
 tx=(x+u)/2-.54*len(ref);ty=(y+v)/2-.54
 if ref.startswith('J'):
  if v-y>u-x:tx=x+.15
  else:ty=y+.35
 elif ref.startswith('RN'):tx=u+.35
 elif ref[0] in 'CR':ty=v+.15 if ref!='C7' else v+.1
 if not hole:
  mark(ref,tx,ty)
  silk.append(((x0-1.4,y0-.6),(x0-1.4,y0+.6)))
  svg.append(f'<rect x="{x}" y="{y}" width="{u-x}" height="{v-y}" stroke="#d9f3ed" stroke-width=".13" fill="#173d46" fill-opacity=".34"/>')
  svg.append(f'<text x="{tx}" y="{ty+1.1}" fill="white" font-family="monospace" font-size="1.5">{ref}</text>')
 board.append(f'(footprint "XL22:{typ.replace(" ","_")}" (layer "F.Cu")(at {x0} {y0})')
 board.append(f'(fp_text reference "{ref}"(at {tx-x0+len(ref)*.54:.3f} {ty-y0+.54:.3f})(layer "F.SilkS"){" hide" if hole else ""}(effects(font(size 0.9 0.75)(thickness 0.14))))')
 board.append(f'(fp_text value "{typ}"(at 0 0)(layer "F.SilkS") hide(effects(font(size 1 1)(thickness 0.15))))')
 for p in a:
  n=p['net'];r=p['dia'];dr=p['hole'];num=p['pin'];px=p['x'];py=p['y']
  m='np_thru_hole'if hole else 'thru_hole'
  net=''if hole else f'(net {nets[n]} "{n}")'
  label='' if hole else str(num)
  board.append(f'(pad "{label}" {m} circle(at {px-x0:.4f} {py-y0:.4f})(size {r} {r})(drill {dr})(layers "*.Cu" "*.Mask"){net})')
  fill='#ff7b4a'if num==1 else '#eed49b'
  svg.append(f'<circle cx="{px}" cy="{py}" r="{r/2}" fill="{fill}"><title>{ref}.{num} {n}</title></circle><circle cx="{px}" cy="{py}" r="{dr/2}" fill="#08171d"/>')
 board.append(')')
board.append(')')
write('XL22.kicad_pcb',board)
write('XL22.svg',svg+['</svg>'])
def fmt(x,y):return 'X%dY%d'%(round(x*1e6),round((152-y)*1e6))
def gerber(ext,lines,dots):
 tools=sorted(set([t[-1]for t in lines+dots]))
 a=['G04 XL22 SIMULATION REVIEW ONLY*','%FSLAX46Y46*%','%MOMM*%','%LPD*%']+['%%ADD%dC,%.4f*%%'%(i+10,w)for i,w in enumerate(tools)]+['G01*']
 for i,size in enumerate(tools):
  a.append('D%d*'%(i+10))
  for x,y,u,v,w in lines:
   if w==size:a.extend([fmt(x,y)+'D02*',fmt(u,v)+'D01*'])
  for x,y,w in dots:
   if w==size:a.append(fmt(x,y)+'D03*')
 write('XL22.'+ext,a+['M02*'])
P=[(p['x'],p['y'],p['dia'])for p in pads if not p['ref'].startswith('H')]
for side in (0,1):
 gerber(['GTL','GBL'][side],[tuple(q[2:])for q in tracks if q[1]==side],P+[(x,y,.7)for n,x,y in vias])
 gerber(['GTS','GBS'][side],[],[(x,y,w+.1)for x,y,w in P])
gerber('GKO',[(0,0,94,0,.05),(94,0,94,152,.05),(94,152,0,152,.05),(0,152,0,0,.05)],[])
from check import pt
hits=[(a,b,p['ref']) for a,b in silk for p in pads if pt(a,b,(p['x'],p['y']))<p['dia']/2+.22]
print('Legend clearance',len(hits),hits[:4])
gerber('GTO',[(*a,*b,.14)for a,b in silk],[])
for npth in (False,True):
 holes=[(p['x'],p['y'],p['hole'])for p in pads if p['ref'].startswith('H')==npth]
 if not npth:holes+=[(x,y,.3)for n,x,y in vias]
 tools=sorted({q[2]for q in holes})
 a=['M48',';XL22 REVIEW','METRIC']+['T%02dC%.3f'%(i+1,w)for i,w in enumerate(tools)]+['%','G90']
 for i,r in enumerate(tools):
  a+=['T%02d'%(i+1)]+['X%.4fY%.4f'%(x,152-y)for x,y,w in holes if w==r]
 write('XL22-'+('NPTH'if npth else 'PTH')+'.drl',a+['M30'])
# Assembly-side plug and remote pin table
remote=['DRV1_IN','DRV2_IN','DRV3_IN','DRV4_IN','LIMIT_A','LIMIT_B','OC_COMPARATORS','UART0','LD19_LS','ENC_LS','I2C_HUB','SAFE_IO','REG_5V']
length=[255,270,295,315,420,480,240,185,480,340,140,380,205]
rows=[['板端','壳体','针号','网络','远端接口','远端位','截面mm2','预留mm','端子']]
for i,key in enumerate(remote,1):
 ref='J'+str(i)
 pins=[p for p in pads if p['ref']==ref]
 for p in pins:rows.append([ref,'XHP-'+str(len(pins)),p['pin'],p['net'],key,p['pin'],.22 if i==13 else .13,length[i-1],'SXH-001T-P0.6'])
save('plug',rows)
print(len(rows)-1,'pins',sum(r[-2]for r in rows[1:])/1000,'m')
