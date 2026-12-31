"""Rebuild the review projects. Invoke kicad24.py separately on a machine with KiCad.
The included routed geometry is used by default. --reroute requires a local C compiler.
"""
import os,sys,shutil,subprocess
from balance import root,out
from pathlib import Path
here=Path(__file__).resolve().parent

def run(k,*args):
 subprocess.run([sys.executable,str(here/(k+'.py')),*map(str,args)],check=True,cwd=root)

if __name__=='__main__':
 if '--reroute' in sys.argv:
  compiler=os.environ.get('CC24')or shutil.which('gcc')or shutil.which('clang')or shutil.which('zig')
  if not compiler:raise SystemExit('Supply CC24 pointing to a local C compiler')
  target=root/'tmp/sim24'/('router.exe'if os.name=='nt'else'router')
  target.parent.mkdir(exist_ok=True,parents=True)
  flags=['cc']if 'zig' in Path(compiler).stem else []
  subprocess.run([compiler,*flags,'-std=c11','-O2',str(here/'router.c'),'-o',str(target),'-lm'],check=True)
  run('power',target)
 for k in ['output','cam','schematic','system','project','pincheck']:run(k)
 from system import audit
 audit()
 print('KiCad sources rebuilt. Re-run native checks before creating a new manifest.')
