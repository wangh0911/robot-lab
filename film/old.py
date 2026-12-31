import cv2
from pathlib import Path
cv2.setNumThreads(1)
for f,k in zip(sorted(Path('docs').glob('*.mp4')),['s5','s6','s7','w']):
 c=cv2.VideoCapture(str(f))
 print(f,c.get(5),c.get(7),flush=True)
 i=0
 while True:
  ok,im=c.read()
  if not ok:break
  cv2.imwrite('tmp/film/'+k+'_'+str(i)+'.jpg',im,[1,95])
  i+=1
 c.release()
