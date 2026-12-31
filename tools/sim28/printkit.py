from base import *
D=root/'docs/SIM28'
stls=[]
def printpart(key,p,how,qty,rho=1.21,material="TPU 95A"):
 # Mesh cylindrical holes finely, verify serialized triangles by topology and volume.
 BRepMesh_IncrementalMesh(p,.003,False,.1,False)
 g=mesh(p);v=np.array(g['pos']).reshape(-1,3);v-=v.min(axis=0)
 faces=v[np.array(g['idx']).reshape(-1,3)]
 edges=Counter();total=0
 with (D/(key+'.stl')).open('wb')as f:
  f.write(b'XL650 / SIM28 / millimetres'.ljust(80,b' ')+struct.pack('<I',len(faces)))
  for a,b,c in faces:
   n=np.cross(b-a,c-a);norm=np.linalg.norm(n);assert norm>1.e-8
   total+=a.dot(n)/6
   for x,y in [(a,b),(b,c),(c,a)]:edges[tuple(x),tuple(y)]+=1
   f.write(struct.pack('<12fH',*(n/norm),*a,*b,*c,0))
 assert all(n==1 and edges[b,a]==1 for(a,b),n in edges.items()),key
 assert abs(total/volume(p)-1)<.002 and max(v.max(axis=0)[:2])<=210
 stls.append([key,material,qty,*np.round(v.max(axis=0),2),round(volume(p)*rho*.001,3),how,len(faces)])
def ring(od,id,z0,z1):
 return cut(cyl(od,z1-z0,0,0,(z0+z1)/2),cyl(id,z1-z0+2,0,0,(z0+z1)/2))
def rc(d,z0,z1):return cyl(d,z1-z0,0,0,(z0+z1)/2)
