"""Electrical roles in the per-board ERC models. External interfaces are assumptions."""
from collections import Counter
from balance import *
import re
def role(code,ref,num,func,net):
 i=int(num)
 if code=='XL22':
  if ref=='J13':return 'power_out','外部 5 V 与回流。仅在单一供电时成立'
  if ref=='A1':
   if net=='3V3':return ('power_out' if i==1 else 'passive'),'板载稳压器同一输出，两脚已并联'
   if net in ('5V','GND'):return 'power_in','主控电源输入'
   if net in ('SCL','SDA'):return 'bidirectional','外部上拉值待查'
   if net.startswith('NC_'):return 'bidirectional'if i!=3 else 'input','留空，保持开发板原状'
   if net in 'RX LRX STOP SENSE LA LB RA RB'.split():return 'input','接收或外部状态'
   return 'output','逻辑输出，电平待核'
  if ref.startswith('U'):
   if func in ('VCC','GND'):return 'power_in','并行逻辑供电'
   if ref in ('U1','U2'):
    if func=='QHs':return 'output','串行输出'
    if func.startswith('Q'):return 'tri_state','595 三态输出，核国产版引脚'
   elif func in ('QH','/QH'):return 'output','165 串行输出，核国产版引脚'
   return 'input','时钟、控制或数据输入'
 if code=='XR24':
  if ref in ('J1','J4') or (ref in ('J3','J6')and i==1):return 'power_out','外部母线、回流或辅助电源，需独立验证'
  if ref in ('U1','U3'):
   if func in ('GND','VCC'):return 'power_in','比较器电源'
   if func.startswith('OUT'):return 'open_collector','LM393P 开集电极，外接上拉'
   return 'input','比较器输入'
  if ref in ('U2','U4'):
   if func in ('GND','VDD'):return 'power_in','TC4420 并联供电脚'
   if func=='IN':return 'input','非反相输入'
   if func=='NC':return 'no_connect','封装空脚'
   return ('output' if i==6 else 'passive'),'6 / 7 为同一推挽级的并联输出'
  if ref.startswith('Q')and func=='G':return 'input','功率管栅极'
  if ref.startswith('Z')and func=='REF':return 'input','TL431 参考端'
 if code=='XP24':
  if ref=='J1':return 'power_out','外部受控供电和回流'
  if ref.startswith('J'):return 'power_in','负载接口，含熔丝后的供电'
 return 'passive','被动、连接或分立端点。ERC 不验证物理额定值'

def assign(folder,code,lib,labels):
 data=[['位号','针','功能','本页网络','ERC类型','模型前提']]
 match={(a[0],a[1]):a for a in labels[1:]}
 current=None;result=[]
 for line in lib.splitlines():
  if line.startswith('(symbol "'+code+':'):current=line.split('"')[1].split(':')[1]
  if line.startswith('(pin '):
   pin=re.search(r'\(number "([^"]+)"',line)[1]
   ref,num,func,net,*_=match.pop((current,pin))
   kind,note=role(code,ref,num,func,net)
   data.append([ref,pin,func,net,kind,note])
   line=re.sub(r'^\(pin [a-z_]+ line','(pin '+kind+' line',line)
  result.append(line)
 assert not match
 save(folder+'/erc-pins.csv',data)
 print(code,dict(Counter(r[4]for r in data[1:])))
 return '\n'.join(result)

def sourcecheck(code,pins):
 """Validate the real passive feed chain independently before adding flags.
 The 6 downstream flags are bookkeeping for ERC, not ideal voltage sources.
 """
 n={(r[0],int(r[1])):r[3]for r in pins}
 if len(n)!=len(pins):raise ValueError('repeated pad')
 paths=[]
 def match(ref,pin,expect):
  if n.get((ref,pin))!=expect:raise ValueError(f'{code} feed {ref}.{pin}: expected {expect}')
 if code=='XP24':
  match('J1',1,'K1_OUT');match('J1',2,'PGND')
  for i,net in enumerate(('D1_TRACK','D2_ARM','D34_TOOL','AUX_BRAKE'),1):
   match('F'+str(i),1,'K1_OUT');match('F'+str(i),2,net)
   match('J'+str(i+1),1,net);match('J'+str(i+1),2,'PGND')
   paths.append((net,f'J1.1 > F{i} > J{i+1}.1','熔丝后负载接口，假设熔丝导通且回流完整'))
 if code=='XR24':
  for i,end in enumerate(('A','B')):
   bus,aux,reg,rail,gnd=[v+'_'+end for v in ('K1','AUX','OR','VDD','G')]
   match('J'+str(i*3+1),1,bus);match('J'+str(i*3+1),2,gnd)
   match('J'+str(i*3+3),1,aux);match('J'+str(i*3+3),2,gnd)
   for j,source in [(3,aux),(4,bus)]:
    diode='D'+str(5*i+j);match(diode,2,source);match(diode,1,reg)
   r='R'+str(i*15+10)
   match(r,1,reg);match(r,2,rail)
   match('U'+str(i*2+1),8,rail);match('U'+str(i*2+1),4,gnd)
   for k in (1,8):match('U'+str(i*2+2),k,rail)
   for k in (4,5):match('U'+str(i*2+2),k,gnd)
   match('D'+str(i*5+5),1,rail);match('D'+str(i*5+5),2,gnd)
   paths.append((rail,f'D{5*i+3} or D{5*i+4} > {r} > {rail}','二极管或接与 68 Ω 限流后供电，幅值和动态响应须另核'))
 return paths

def feeds(folder,code,lib,body,pins):
 from uuid import uuid5,NAMESPACE_URL
 if code=='XR24':
  # The two electrically NC pins need no explicit no-connect marker.
  for r in pins:
   if r[2]=='NC':
    x,y=r[4:]
    lines=body.splitlines()
    kept=[q for q in lines if not (q.startswith('(no_connect') and
      abs(float(q.split('(at ')[1].split()[0])-float(x))<.001 and
      abs(float(q.split('(at ')[1].split(')')[0].split()[1])-float(y))<.001)]
    assert len(lines)==len(kept)+1
    body='\n'.join(kept)
 paths=sourcecheck(code,pins)
 rows=[['本页网络','供电路径','供电标志','假设']]
 if paths:
  assert 'ERC_FEED' not in lib
  font='(effects (font (size 1.27 1.27)))'
  def uid(t):return str(uuid5(NAMESPACE_URL,code+'/flag/'+t))
  lib+='\n'+f'(symbol "{code}:ERC_FEED" (pin_numbers hide)(pin_names hide)(in_bom no)(on_board no)'+\
    f'(property "Reference" "#FLG" (id 0)(at 0 6.35 0)(effects (font (size 1.27 1.27)) hide))'+\
    f'(property "Value" "PWR_FLAG" (id 1)(at 0 5.08 0){font})'+\
    '(symbol "ERC_FEED_0_1" (polyline(pts(xy 0 1.27)(xy 2.54 2.54)(xy 0 3.81)(xy -2.54 2.54)(xy 0 1.27))(stroke(width 0.254)(type default))(fill(type none))))'+\
    f'(symbol "ERC_FEED_1_1"(pin power_out line(at 0 0 90)(length 1.27)(name "feed"{font})(number "1"{font}))))'
  markers=[];instances=[]
  for i,(net,path,note)in enumerate(paths):
   ref='#FLG0'+str(i+1);x=round(38.1+i*93.98,2);y=330.2 if code=='XR24'else 177.8
   markers.extend([f'(symbol(lib_id "{code}:ERC_FEED")(at {x} {y} 0)(unit 1)(in_bom no)(on_board no)(uuid {uid(ref)})'+
     f'(property "Reference" "{ref}"(id 0)(at {x} {round(y-7.62,2)} 0)(effects(font(size 1.27 1.27))hide))'+
     f'(property "Value" "PWR_FLAG"(id 1)(at {x} {round(y-5.08,2)} 0){font})(pin "1"(uuid {uid(ref+"p")})))',
     f'(label "{net}"(at {x} {y} 0)(effects(font(size 1.27 1.27))(justify left bottom))(uuid {uid(ref+"lab")}))',
     f'(text "ERC only: {path}"(at {x} {round(y+5.08,2)} 0)(effects(font(size 1.27 1.27))(justify left))(uuid {uid(ref+"text")}))'])
   instances.append(f'(path "/{uid(ref)}"(reference "{ref}")(unit 1)(value "PWR_FLAG")(footprint ""))')
   rows.append([net,path,ref,note])
  body=body.replace('(sheet_instances','\n'.join(markers)+'\n(sheet_instances').replace('(symbol_instances\n','(symbol_instances\n'+'\n'.join(instances)+'\n')
 save(folder+'/feed-paths.csv',rows)
 return lib,body

