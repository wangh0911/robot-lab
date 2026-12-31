"""Small-gap magnetic data for release. Quasi-static, no remanence or eddy currents."""
from coils import source,lay
from magnet import *
def run():
 a=source(lay(13))
 table=[['组','径隙mm','轴隙mm','电流A','静拉力N','链磁通mWb匝','割线电感mH','残差','节点数']]
 for name,g,rad,mu,sat in [('近端高导',.085,.080,1400,1.65),('近端',.125,.100,700,1.5),('未退',1.245,.100,700,1.5)]:
  c=replace(Layout(),radial=rad)
  for A in [.005,.010,.018,.025,.05,.10,.20,.342,.35,.5,.85,1.20,1.38]:
   v=force(c,g,A*408,.205,mu,sat,45,.003,a)
   psi=408*v['flux']
   row=[name,rad,g,A,round(v['force'],7),round(psi*1e3,7),round(psi*1e3/A,6),v['residual'],v['nodes']]
   print(*row[:7],flush=True);table.append(row)
   save('W35-linkage.csv',table)
if __name__=='__main__':run()
