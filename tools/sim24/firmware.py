"""Build the inspection-only twin, execute on host, and inspect the ESP32-S3 image.
Never touches a serial device. The kit contains source, CSV and build metadata only.
"""
from balance import *
from hashlib import sha256
import os,struct,subprocess,sys,shutil
fw=root/'firmware/sim24'
temp=root/'tmp/sim24'
build=fw/'.pio/build/review_n16r8'
def compile():
 temp.mkdir(exist_ok=True,parents=True)
 tools=root/'.toolchain'
 pio=os.getenv('PIO24')or shutil.which('pio')or tools/'host/Scripts/pio.exe'
 zig=os.getenv('ZIG24')or shutil.which('zig')or root/'tmp/cc21/ziglang/zig.exe'
 subprocess.run([sys.executable,Path(__file__).with_name('pincheck.py')],check=True)
 exe=temp/('native24.exe'if os.name=='nt'else 'native24')
 cc=shutil.which('g++')
 command=[cc]if cc else [zig,'c++']
 subprocess.run(command+[fw/'native.cpp','-std=c++14','-Wall','-Wextra','-Werror','-O1','-o',exe],check=True)
 native=subprocess.check_output([exe],text=True)
 head=[['用例','观测值','期望值','一致']]
 rows=list(csv.reader(native.splitlines()))
 save('native.csv',head+[r for r in rows if not r[0].startswith(('D_','R6_'))])
 save('BR/damper/native.csv',head+[r for r in rows if r[0].startswith('D_')])
 save('BR/damper/native6.csv',head+[r for r in rows if r[0].startswith('R6_')])
 env={**os.environ,'PLATFORMIO_SETTING_ENABLE_TELEMETRY':'no'}
 if (tools/'pio').exists():env['PLATFORMIO_CORE_DIR']=str(tools/'pio')
 subprocess.run([pio,'run','-d',fw,'-j','3'],env=env,check=True)
def verify():
 q=list(csv.reader((out/'native.csv').open(encoding='utf-8-sig')))[1:]
 assert len(q)==64 and all(r[1]==r[2]and r[3]=='1' for r in q)
 d=list(csv.reader((out/'BR/damper/native.csv').open(encoding='utf-8-sig')))[1:]
 assert len(d)>=75 and all(r[1]==r[2]and r[3]=='1' for r in d)
 u=list(csv.reader((out/'BR/damper/native6.csv').open(encoding='utf-8-sig')))[1:]
 assert len(u)==38 and all(r[1]==r[2]and r[3]=='1'for r in u)
 assert len({r[0]for r in q+d+u})==len(q)+len(d)+len(u)
 results=[['文件','大小B','平台','结果','SHA256','限定']]
 for f in ['bootloader.bin','firmware.bin','partitions.bin']:
  data=(build/f).read_bytes()
  if f!='partitions.bin':
   assert data[0]==233 and data[3]>>4==4 and int.from_bytes(data[12:14],'little')==9
   comment='镜像头符合 S3 / 16 MB'
  else:
   partitions=[]
   for i in range(0,len(data),32):
    sig,kind,sub,start,length,name,flags=struct.unpack('<HBBII16sI',data[i:i+32])
    if sig!=0x50aa:break
    if partitions:assert start>=partitions[-1][2]+partitions[-1][3]
    partitions.append([name.split(b'\0')[0].decode(),kind,start,length,start+length])
   assert len(partitions)==6 and partitions[-1][-1]==16777216
   assert next(r for r in partitions if r[0]=='app0')[3]>(build/'firmware.bin').stat().st_size
   save('flash24.csv',[['分区','类型','起点字节','容量字节','终点不含'],*partitions])
   comment='六分区，容量与地址无重叠'
  results.append([f,len(data),'ESP32-S3 N16R8',comment,sha256(data).hexdigest(),'交叉编译，未烧录。仅检查程序，不含电机 I/O'])
 for f in sorted(list((fw/'src').glob('*'))+[fw/'native.cpp',fw/'platformio.ini']):
  data=f.read_bytes()
  assert not any(w in data for w in [b'pinMode(',b'analogWrite(',b'digitalWrite(',b'ledcWrite(',b'gpio_set_',b'Wire.begin('])
  results.append([f.relative_to(fw).as_posix(),len(data),'主机 / ESP32-S3','仅自检',sha256(data).hexdigest(),'源文件随包提供。PC 端回放不能证明板上时序。'])
 save('build24.csv',results)
 print(len(q),'+',len(d),'+',len(u),'software cases. ESP32-S3 images verified, no upload.')
if __name__=='__main__':
 if '--verify-existing' not in sys.argv:compile()
 verify()
