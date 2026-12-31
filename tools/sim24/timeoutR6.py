"""Replay a fixed 260 s timeout control, same R6 velocities and four-room scenario."""
from r6routes import BASE,home,lines,save,prefix,sha
import subprocess,tempfile,os
from pathlib import Path
def negative():
    (BASE/'tmp/sim24').mkdir(exist_ok=True,parents=True)
    p=Path(tempfile.mkdtemp(dir=BASE/'tmp/sim24',prefix='fixed260-'))
    print(p,flush=True)
    env={**os.environ,'SIM24_NEGATIVE':'fixed260','SIM24_DAMPER':'1','SIM24_MONITOR':str(p/'check.csv'),'SIM24_R6':str(p/'fixed')}
    subprocess.run(['node','--import',(home/'monitorD.mjs').as_uri(),'--import',(home/'fixed260.mjs').as_uri(),str(home/'r6deliver.mjs'),'0','3','0'],
       cwd=p,env=env,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    hd,a=lines(p/'fixed-orders.csv')
    assert len(a)==3 and all(row[10].startswith('配送完成')for row in a[:2])
    assert a[-1][10].startswith('已暂停')and float(a[-1][3])==260.02 and float(a[-1][19])==0
    assert all(float(r[9])>0 and int(r[7])==0 for r in a)
    save(prefix+'fixed260.csv',[hd,*a])
if __name__=='__main__':negative()
