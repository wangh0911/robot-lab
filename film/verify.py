from render import *
import re
movie=next(O.glob('小砾_*.mp4'))
v=cv.VideoCapture(str(movie))
assert v.isOpened()
print('dimensions fps frames',*[v.get(p) for p in [3,4,5,7]],flush=True)
assert v.get(7)==tot and v.get(5)==25
audio=sp.Popen([FF,'-v','error','-xerror','-i',str(movie),'-map','0:a:0','-ac','1','-ar','8000','-f','s16le','pipe:1'],stdout=sp.PIPE)
samples=np.frombuffer(audio.communicate()[0],np.int16).astype(np.float32)
assert audio.returncode==0 and abs(len(samples)/8000-tot/25)<.05
clip=[]
with wave.open(str(O/'小砾_完整解说.wav'),'rb') as w:
 for r in rows:
  s=np.frombuffer(w.readframes(1764*r['frames']),np.int16).astype(float).reshape(-1,1764*2)
  a=np.mean(abs(s),axis=1)
  start=r['start']*320;chunk=samples[start:start+r['frames']*320].reshape(-1,320)
  b=np.mean(abs(chunk),axis=1)
  corr=np.corrcoef(a,b)[0,1]
  clip.append(corr)
  assert corr>.88,(r['n'],corr)
print('audio sync',len(clip),min(clip),'captions',sum(len(r['cues']) for r in rows),flush=True)
samples={r['start']+int(r['frames']*.68):r for r in rows}
images=[]
for i in range(tot):
 assert v.grab(),i
 if i in samples:
  ok,p=v.retrieve();assert ok
  images.append(cv.resize(p,(162,288),interpolation=cv.INTER_AREA))
  assert np.std(p[280:1000,60:1020])>13 and np.std(p[1510:1730])>12
  if len(images)%10==0:print(i,'decoded',flush=True)
assert not v.grab()
v.release()
cv.imwrite(str(D/'verified.jpg'),np.vstack([np.hstack(images[i:i+7]) for i in range(0,49,7)]))
print('ok',len(images),tot,tot/25,movie.stat().st_size)
