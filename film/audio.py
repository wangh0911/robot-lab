"""Trim individual Jianying narration takes, align original script against local word timestamps."""
from pathlib import Path
import numpy as np
import wave, re, difflib, json, math
D=Path('tmp/film')
O=Path('output/XiaoliFilm')
story=[s.split('|') for s in Path('film/story.txt').read_text('utf8').strip().splitlines()]
def stamp(t):
 ms=round(1000*t)
 return f'00:{ms//60000:02d}:{ms//1000%60:02d},{ms%1000:03d}'
def plain(t):return re.sub(r'\W','',t)
def align(n,txt,dur):
 ref=plain(txt)
 path=D/f'asr{n}.json'
 words=json.loads(path.read_text('utf8'))['result'] if path.exists() else []
 hyp='';times=[]
 for x in words:
  w=x['word'];hyp+=w
  times.extend(np.linspace(x['start'],x['end'],len(w),endpoint=False))
 anchors={0:.15,len(ref):dur}
 for a,b,l in difflib.SequenceMatcher(None,ref,hyp,autojunk=False).get_matching_blocks():
  for k in range(l):anchors[a+k]=times[b+k]
 keys=sorted(anchors)
 parts=re.findall(r'[^，。？！]+[，。？！]?',txt)
 groups=[]
 for part in parts:
  if groups and len(groups[-1]+part)<=18 and groups[-1][-1]=='，' and not (part in ('看，','等一等，','小砾，','再说，','现在，','刚开始，','后来，','试着问，','只有重新说，','你觉得，')):groups[-1]+=part
  else:groups.append(part)
 out=[];idx=0
 for g in groups:
  start=max(0,round(25*(np.interp(idx,keys,[anchors[i] for i in keys])-.08)))
  idx+=len(plain(g))
  g=g.rstrip('，。')
  if out and start-out[-1][0]<13 and len(out[-1][1]+g)<29:out[-1][1]+='，'+g
  else:out.append([start if out else 0,g])
 return out
rows=[];srt=[];guide=[];pos=0
with wave.open(str(O/'12月27日.wav'),'rb') as wav, wave.open(str(O/'小砾_完整解说.wav'),'wb') as out:
 hz=wav.getframerate();spf=hz//25
 out.setparams(wav.getparams())
 for n,(chapter,title,txt) in enumerate(story,1):
  s=np.frombuffer(wav.readframes(hz*25),'<i2').reshape(-1,2)
  active=np.flatnonzero(np.abs(s[:,0].astype('i4'))>240)
  assert active.size and active[0]<hz and active[-1]<hz*19
  end=active[-1]/hz
  tail=1.56 if n==len(story) else .72 if chapter!=story[n][0] else .39
  count=math.ceil((end+tail)*25)
  out.writeframes(s[:count*spf].tobytes())
  cues=align(n,txt,end)
  for i,(a,g) in enumerate(cues):
   b=cues[i+1][0] if i+1<len(cues) else count
   assert b>a
   srt.append(f'{len(srt)+1}\n{stamp((pos+a)/25)} --> {stamp((pos+b)/25)}\n{g}\n')
  if n==1 or story[n-2][0]!=chapter:guide.append(f'\n{stamp(pos/25)[3:8]}   {chapter}\n')
  guide.append(f'{stamp(pos/25)[3:8]}   {title}\n{txt}\n')
  rows.append(dict(n=n,chapter=chapter,title=title,text=txt,frames=count,start=pos,cues=cues))
  pos+=count
(O/'小砾_完整字幕.srt').write_text('\n'.join(srt),'utf-8-sig')
(O/'小砾_章节与解说稿.txt').write_text('小砾  /  机器人实验室  ·  软件仿真全功能介绍\n剪映专业版  ·  解说小帅\n'+'\n'.join(guide),'utf-8-sig')
(D/'timeline.json').write_text(json.dumps(rows,ensure_ascii=False),'utf8')
print(pos,pos/25,len(srt),len(list(D.glob('asr*.json'))))
print([c for r in rows for c in r['cues'] if len(c[1])>20])
