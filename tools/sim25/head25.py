"""Local H05 envelope only. No PCB or optical registration claim."""
import sys,json,csv,itertools
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sim24'))
from brskin import skin,cyl,box,volume,cut,combined,mesh,export,BRepAlgoAPI_Common
out=Path('docs/SIM25')
def head(t):
 p=skin(t=t)
 # Keep the central RGB lens at its old pivot and add a separate forward aperture.
 shell=cut(p['H05'],cyl(18,12,29,0,54))
 pc=cut(p['H06'],cyl(18,8,29,0,0))
 # Paired ventilation slots in rear panel. Radius and ribs still need fatigue analysis.
 for x,y in itertools.product([-76,76],[-22,-11,0,11,22]):
  shell=cut(shell,box(58,5,4,x,y,-53))
 return shell,pc
rows=[]
for t in [.6,.65,.7,.8]:
 shell,pc=head(t)
 g=volume(shell)*.00105;window=volume(pc)*.0012
 rows.append([t,g,window,g+window+46+14+47])
print(rows)
with (out/'head.csv').open('w',encoding='utf-8-sig',newline='')as f:
 w=csv.writer(f);w.writerow(['壁厚mm','壳g','面板g','含46g模组头组g']);w.writerows(rows)
shell,pc=head(.65)
from brskin import move
parts={'H05':shell,'H06':move(pc,(0,0,57.4),'z')[0],
 'RGB':cyl(12,13,0,0,64.5),'ToF':cyl(15,14,29,0,62),
 'RGB板占位':box(45,34,14,-12,0,40),'深度板占位':box(33,34,16,30,0,39)}
for x,y in itertools.combinations(parts,2):
 overlap=volume(BRepAlgoAPI_Common(parts[x],parts[y]).Shape())
 assert overlap<1e-4,(x,y,overlap)
export(out/'XL650-25-head.step',combined(list(parts.values())),len(parts))
patch={'shell':dict(mesh(shell),color='e6e1d7'),'pc':dict(mesh(pc),color='253744')}
for k,o,c in zip(['tof','rgb','pcb1','pcb2'],list(parts.values())[2:],['1c9093','194668','328780','536778']):
 patch[k]=dict(mesh(o),color=c)
Path('web/head25.mjs').write_text('export default '+json.dumps(patch,separators=(',',':')),'utf8')
