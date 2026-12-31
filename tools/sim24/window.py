from magnet import *
def main():
 rows=[['工艺','头部间隙mm','径隙mm','磁导率','拐点T','安匝','吸力N','磁通μWb','铁件峰T','节点数','网格mm','残差']]
 for mode,rad,mur,sat in [('选材',.10,700,1.50),('材料偏差',.12,350,1.4)]:
  c=replace(Layout(),radial=rad)
  for gap in [1.245,1.16,1.05,.85,.65,.45,.25,.125]:
   for ni in ([546,563] if gap==1.245 else [136,143,546]if gap==.125 else [546]):
    for ds in ([.24,.14] if gap==1.245 or gap==.125 else [.22]):
     v=force(c,gap,ni,ds,mur,sat,45,.005)
     a=[mode,gap,rad,mur,sat,ni,round(v['force'],6),round(v['flux']*1e6,5),round(v['peak'],4),v['nodes'],ds,v['residual']]
     print(*a[:7],ds,flush=True)
     rows.append(a)
     save('W35-selected.csv',rows)
if __name__=='__main__':main()
