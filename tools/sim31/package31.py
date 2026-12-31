"""Package only the validated offline parent and explicit SIM 31 sources. No user data."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import subprocess,sys,tempfile,hashlib,os
from urllib.request import urlopen
root=Path(__file__).resolve().parents[2]
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def make():
 subprocess.run([sys.executable,"-X","utf8","tools/sim31/site.py"],cwd=root,check=True)
 parent=root/'output/SIM30-XL650.zip'
 assert digest(parent)==parent.with_suffix('.zip.sha256').read_text().split()[0]
 new=root/'output/SIM31-XL650.zip'
 added=['Start31.py','vision.example.json','tests/vision31.py','tests/lab31.test.mjs','tests/lab31-ui.mjs']
 for directory,pattern in [('tools/sim31','*'),('web','*31.*'),('docs/SIM31','*')]:
  added.extend(p.relative_to(root).as_posix()for p in (root/directory).glob(pattern)if p.is_file()and p.suffix in ['.py','.mjs','.html','.css','.csv','.step','.stl','.png','.json','.md'])
 with ZipFile(parent)as before,ZipFile(new.with_suffix('.tmp'),'w',ZIP_DEFLATED,compresslevel=3)as after:
  for name in before.namelist():
   after.writestr('SIM30-START.txt' if name=='START-HERE.txt' else name,before.read(name))
  for name in sorted(added):
   assert name not in before.namelist()
   after.write(root/name,name)
  cmd='@echo off\r\ncd /d "%~dp0"\r\npython -X utf8 Start31.py %*\r\nif errorlevel 1 pause\r\n'
  after.writestr('Start31.cmd',cmd)
  after.writestr('Start31CPU.cmd',cmd.replace('Start31.py','Start31.py --cpu'))
  after.writestr('START-HERE.txt',('小砾 SIM 31 · 全屋视觉及双臂重载实验室 / 未放行制造\r\n请先完整解压。需要 Python 3.10+，Windows 双击 Start31.cmd。无 WebGL 时选 Start31CPU.cmd。\r\n其他平台运行 python -X utf8 Start31.py。仅本机服务。文本授权无需联网。\r\n云端视觉为可选功能。用模型设置临时输入密钥，或将 vision.example.json 复制成 vision.local.json 后配置。详见 docs/SIM31/设计评审.md，选型与国内采购渠道见 docs/SIM25/评审.md。\r\n').encode('utf-8-sig'))
  after.writestr('SIM31.sha256',''.join(digest(root/name)+'  '+name+'\n'for name in sorted(added)))
 new.with_suffix('.tmp').replace(new)
 new.with_suffix('.zip.sha256').write_text(digest(new)+'  '+new.name+'\n',encoding='ascii')
 print(new,new.stat().st_size,flush=True)
def test():
 source=root/'output/SIM31-XL650.zip'
 assert digest(source)==source.with_suffix('.zip.sha256').read_text().split()[0]
 with tempfile.TemporaryDirectory(prefix='sim31-')as t:
  d=Path(t).resolve()
  with ZipFile(source)as z:
   assert all((d/n).resolve().is_relative_to(d)for n in z.namelist())
   assert not any(Path(n).name.endswith('.local.json')for n in z.namelist())
   z.extractall(d)
  for line in (d/'SIM31.sha256').read_text().splitlines():
   sha,file=line.split('  ');assert digest(d/file)==sha
  subprocess.run([sys.executable,'-X','utf8','tests/vision31.py'],cwd=d,check=True)
  old=digest(d/'web/table31.mjs')
  subprocess.run([sys.executable,'-X','utf8','tools/sim31/site.py'],cwd=d,check=True)
  assert old==digest(d/'web/table31.mjs')
  subprocess.run(['node','--test','tests/lab31.test.mjs','tests/lab30.test.mjs','tests/lab29.test.mjs','tests/lab28.test.mjs','tests/lab27.test.mjs','tests/lab26.test.mjs','tests/lab25.test.mjs','tests/lab24.test.mjs'],cwd=d,check=True)
  srv=subprocess.Popen([sys.executable,'-X','utf8','Start31.py','--no-browser','--port','0'],cwd=d,stdout=subprocess.PIPE,text=True)
  try:
   url=srv.stdout.readline().strip()
   assert url.startswith('http://127.0.0.1:')and url.endswith('/lab31.html'),url
   assert 'SIM 31' in urlopen(url,timeout=10).read().decode()
   subprocess.run(['node','tests/lab31-ui.mjs'],cwd=root,env=dict(os.environ,LAB_URL=url.rsplit('/',1)[0]+'/'),check=True,timeout=220)
  finally:srv.terminate();srv.wait(timeout=10)
 print('Isolated offline package verified')
if __name__=='__main__':
 if '--test-only'not in sys.argv:make()
 test()
