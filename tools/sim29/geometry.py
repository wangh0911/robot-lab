"""P8. Mesh and ledger share the same solids. Local normal for a wheel points along -X."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sim28'))
from mech import *
out=root/'docs/SIM29';out.mkdir(exist_ok=True);Q.D=out
prev={r[0]:r for r in list(csv.reader(open(D/'ledger.csv',encoding='utf-8-sig')))[1:]if r[1]=='装入'}
def build():
 # Two bearing lands, fixed to P03 on the inboard end. No credit for a sliding spacer.
 # Outer tips meet the polymer liner and leave 0.5 mm axial clearance to the moving wheel.
 boss=clean(union(ring(14,7.06,-13,13.5),ring(8.4,7.06,-13.5,13.5)))
 boss=cut(boss,cyl(10,17))
 wheel=clean(cut(read(D/'T03.step'),cyl(11.6,56)))
 bush=ring(8.6,7.1,-25,25)
 damper=ring(11.6,8.6,-3,3)
 w=spec['T14'].copy();w['size']=[481,130,23]
 land=grooves(w,2.5);path=w['profile']
 web=cut(section(circuit(path,2.5),4),section(circuit(path,w['depth']),6))
 tread=join([world(land,(0,0,i)) for i in (-13.5,13.5)]+[web])
 items={'T03':(wheel,1.42,'POM','167e79'),'T09':(boss,2.70,'铝合金','c1ced1'),'B29':(bush,1.42,'POM','e9d5ab'),'S29':(damper,1.18,'弹性体','fa9147'),'T14':(tread,1.13,'弹性覆层','25393c')}
 layout=[];sites=[]
 for n in (-1,1):
  for j,z in enumerate([-45,50,105]):
   for name,x in [('T03',190),('T09',151.5),('B29',190),('S29',172),('S29',208)]:
    sites.append((name,n*x,30,z))
  sites.append(('T14',n*190,0,0))
 for n,(name,x,y,z)in enumerate(sites):
  s,rho,mat,col=items[name]
  o=world(flip(s) if x<0 and name=='T09' else s,(x,y,z),'x')
  g=volume(o)*rho*.001
  c=centroid(o);key=name+'_'+str(n)
  parts[key]=o
  account.append([key,'装入','覆层'if name=='T14'else '双支承'if name=='T09'else '弹性轮',mat,round(g,6),*np.round(c,6)])
  layout.append([key,name,x,y,z])
 for key,r in prev.items():
  if key.startswith(('RT03','RT14')):account.append([key,'拆下','覆层'if key.startswith('RT14')else '弹性轮',r[3],-float(r[4]),*r[5:]])
 for key,r in inv.items():
  if key.startswith('T09-'):account.append([key,'拆下','双支承','原隔套',-float(r[2]),*r[3:6]])
 for n in [-1,1]:
  account.append(['G29_'+str(n),'预留','传动','同包络减速比变更',35,n*112,65,-165])
  account.append(['A29_'+str(n),'预留','双支承','固定、轴向限位与粘接',6,n*143,30,37])
 save('ledger','图号,动作,部位,材料或依据,变化g,X,Y,Z',account)
 save('layout','实例,图号,X,Y,Z',layout)
 print('delta',sum(float(r[4])for r in account),flush=True)
 models={k:dict(mesh(s),color=col,size=[42.45,7.1,50]if k=='T03'else spec['T14']['size']) for k,(s,rho,m,col) in items.items()}
 (root/'web/parts29.mjs').write_text('export default '+json.dumps(dict(parts=models,layout=layout),separators=(',',':')),'utf8')
 for key,(s,*_) in items.items():export(out/(key+'.step'),s,len(group(s)))
 export(out/'P8-kit.step',join(parts.values()),36)
if __name__=='__main__':build()
