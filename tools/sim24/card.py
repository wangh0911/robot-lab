"""Local sourcing, board view and sensitivity study. No vendor API or ordering."""
from balance import out,save,js
import json,csv,re
from html import escape

def table(k):
 with (out/(k+'.csv')).open(encoding='utf-8-sig')as f:return list(csv.reader(f))

def sources():
 # Quote and actual tolerances stay open. One row for a group of equal parts.
 h=['版次','位号','数量','厂家','订货型号','立创编号','功能规格','主表项号','待复核','境内入口','资料','库存交期','采购']
 def line(name,ref,n,mfr,part,num,desc,index,note,sku,url=''):
  return [name,ref,n,mfr,part,num,desc,index,note,'https://item.szlcsc.com/'+str(sku)+'.html',url,'未核实','未下单']
 res=[]
 for r in table('tune/parts')[1:]:
  res.append(['T4 / T5',r[0],1,r[6],r[7],r[8],r[2]+' · '+r[5]+' ppm/K','06',r[14],r[9],'',r[15],r[16]])
 res+=[
 line('T5','Q1 Q2',2,'美佳音','MGP060N06L','C49242748','N 沟道 · 60 V · TO-220-3L','10','商品描述有极性冲突。资料页标注 G-D-S。需查实物极性、批次、脚径和动态损耗。',51670454,'https://datasheet.lcsc.com/datasheet/pdf/36ffdd5df04e5fd38fdda978816bf7c0.pdf?productCode=C49242748'),
 line('T5','C1 C5',2,'松下','EEUFR1V102','C128518','1000 µF · 35 V · P5','12','厂商 100 kHz 阻抗上限 18 mΩ。宽频串阻、纹波和发热待核。',139803,'https://industrial.panasonic.com/ww/products/pt/aluminum-cap-lead/models/EEUFR1V102'),
 line('T5','C9',1,'风华','0805CG680J500NT','C1834','68 pF · C0G · 50 V · 5%','06','背面，A 路输出至采样。核寄生、回差和开路。',2186),
 line('T5','C10',1,'风华','0805CG332J500NT','C190573','3.3 nF · C0G · 50 V · 5%','06','背面，A 路采样对地。核输入电压及短路。',211104),
 line('T5','C11',1,'风华','0805CG102J500NT','C29925','1 nF · C0G · 50 V · 5%','06','背面，B 路采样对地。核过冲和延迟。',30679),
 line('对照','Q1 Q2',2,'英飞凌','IRLZ44NPBF','C38774','N 沟道 · 55 V · TO-220AB','10','未装入 T5。栅源额定 ±16 V。检查损耗、瞬态余量、孔径及安装净空。',39757,'https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf'),
 line('待核','C1 C5',2,'南通江海','ECR1VBK102MLL125020','C233100','1000 µF · 35 V · P5','12','只核名义规格和外形，串阻、低温、高频纹波未核，不能按 18 mΩ 代入。',232935),
 line('待核','C1 C5',2,'艾华','ERR1VM102W20OT','C721226','1000 µF · 35 V · P5','12','只核名义规格和外形，串阻、低温、高频纹波未核，不能按 18 mΩ 代入。',764975)]
 assert sum(r[2]for r in res if 'T5'in r[0])==13
 save('damping/parts.csv',[h,*res])

def back():
 """Rear face, mirrored left/right. Derive tracks and pads from KiCad source."""
 doc=(out/'damping/T5/XR24.kicad_pcb').read_text('utf8')
 nets={j:k for j,k in re.findall(r'\(net (\d+) "/([^"]+)"\)',doc)}
 tracks=re.findall(r'\(segment\(start ([\d.]+) ([\d.]+)\)\(end ([\d.]+) ([\d.]+)\)\(width ([\d.]+)\)\(layer "B.Cu"\)\(net (\d+)\)\)',doc)
 placements={}
 for fp in doc.split('(footprint "XR24:C0805_T5"')[1:]:
  x,y=re.search(r'\(at ([\d.]+) ([\d.]+)\)',fp).groups()
  ref=re.search(r'\(fp_text reference "(C\d+)"',fp)[1]
  placements[ref]=(float(x),float(y))
 assert len(tracks)>40 and set(placements)=={'C9','C10','C11'}
 pads=json.loads((out/'power/board.json').read_text('utf8'))['pads']
 def txt(x,y,w,n=13,c='#d8e6e0',anchor='start'):
  return f'<text x="{x}" y="{y}" fill="{c}" text-anchor="{anchor}" font-size="{n}" font-weight="600">{escape(w)}</text>'
 s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 412" width="1440" height="824" role="img" aria-label="T5 背面局部，在板的背后向前看，横向镜像"><rect width="720" height="412" fill="#112e32"/>'
 s+='<g font-family="Segoe UI,Microsoft YaHei,sans-serif">'
 s+=txt(22,31,'XR24   /   T5     背面局部',18,'#f1f6f3')+txt(696,30,'从背面看   ·   与顶层左右相反',13,'#aac5be','end')
 palette={'SENSE':'#ebae66','TRIP':'#8fc2ff','G':'#68c3b8'}
 for i,branch in enumerate('BA'):
  x0=20+i*350;dx=0 if branch=='A'else 60
  X=lambda x:round(x0+165-(float(x)-dx-14.8)*16,2)
  Y=lambda y:round(195+(float(y)-42.75)*16,2)
  s+=f'<clipPath id="back{branch}"><rect x="{x0}" y="56" width="330" height="266" rx="8"/></clipPath><g clip-path="url(#back{branch})">'
  s+=f'<rect x="{x0}" y="56" width="330" height="266" fill="#154044"/>'
  for x,y,a,b,w,j in tracks:
   net=nets[j].split('_')[0]
   s+=f'<line x1="{X(x)}" y1="{Y(y)}" x2="{X(a)}" y2="{Y(b)}" stroke="{palette.get(net,"#497071")}" stroke-width="{float(w)*16:.2f}" stroke-linecap="round"><title>{nets[j]}</title></line>'
  for p in pads:
   x=X(p['x']);y=Y(p['y'])
   if not x0-20<x<x0+349 or not 30<y<345:continue
   colour=palette.get(p['net'].split('_')[0],'#83a29c')
   s+=f'<circle cx="{x}" cy="{y}" r="{p["dia"]*8}" fill="{colour}"/><circle cx="{x}" cy="{y}" r="{p["hole"]*8}" fill="#10272b"><title>{p["ref"]} · {p["pin"]} · {p["net"]}</title></circle>'
  for ref,(u,v) in placements.items():
   x=X(u);y=Y(v)
   if not x0<x<x0+330:continue
   for delta in (-16,16):s+=f'<rect x="{x+delta-9.2}" y="{y-11.6}" width="18.4" height="23.2" rx="1.5" fill="#cdd8cf"/>'
   s+=f'<rect x="{x-14}" y="{y-10}" width="28" height="20" rx="2" fill="#efdfae" stroke="#d3b687"/>'
   s+=txt(x,y-20,ref,14,'#f4fcf6','middle')
  s+='</g>'
  s+=txt(x0+4,351,('B   /   C11   1 nF' if not i else 'A   /   C9   68 pF      C10   3.3 nF'),15,'#e2f1ee')
 for i,(key,name) in enumerate(zip(palette,['采样','比较器输出','支路地'])):
  x=26+i*143
  s+=f'<rect x="{x}" y="380" width="18" height="5" fill="{palette[key]}"/>'+txt(x+26,387,name)
 s+=txt(698,387,'局部铜层   /   仅供核对',13,'#aac5be','end')+'</g></svg>'
 (out/'damping/back.svg').write_text(s,'utf8')
 js('back',s)
if __name__=='__main__':sources();back()

def bank_data():
 old=table('damping/parts')
 rows=[old[0]];mapped=[]
 caps={'C9':('C13 C14 C15 C16','背面，A 路反馈'),'C10':('C9 C10 C11 C12','背面，A 路对地'),'C11':('C17 C18 C19 C20','背面，B 路对地')}
 for r in old[1:]:
  if 'T5' not in r[0]:continue
  q=r[:];q[0]='T6'
  if r[1] in caps:
   q[1],purpose=caps[r[1]]
   q[2]='4'
   q[8]=purpose+'。分两串并联，须核寄生、容差和焊接桥连。'
  mapped.extend(q[1].split())
  rows.append(q)
 rows.append(['T6','C21 C22 C23 C24','4','风华','0805CG150J500NT','C63339','15 pF · C0G · 50 V · 5%','06','B 路反馈。低容值须核走线电容和污染。','https://item.szlcsc.com/64402.html','','未核实','未下单'])
 assert len(set(mapped+rows[-1][1].split()))==26
 save('stable/parts.csv',rows)
 refs=[
 ['器件','出处','所用信息','复核入口'],
 ['LM393P','TI 第 8 页','全温失调 9 mV，偏流及输出条件。开集电极动态另设扫描。','https://www.ti.com/lit/ds/symlink/lm393.pdf'],
 ['TL431BCLP','TI 第 12 页','初始与温度偏差按 12 和 16 mV，实际分流点另加 5 mV 假设。','https://www.ti.com/lit/ds/symlink/tl431.pdf'],
 ['MGP060N06L','立创收录数据表 1、2 页','N 沟道，4.5 V 时最大 11.5 mΩ，10 V 时最大 7.2 mΩ，按 23 mΩ 施压。',rows[7][10]],
 ['EEUFR1V102','松下规格页','阻抗上限带有频率条件。串阻敏感性独立假设，不能用作老化预测。',rows[8][10]],
 ['IRLZ44NPBF','英飞凌第 1、2 页','T5 对照。5 V 时最大 25 mΩ，栅源 ±16 V，模型按 50 mΩ。',next(r[10]for r in old if r[4]=='IRLZ44NPBF')],
 ['IRF3205PBF','英飞凌原厂','原配对照。低门压需要独立验证。',next(r[-1]for r in table('channels')if r[0]=='MTECH')]]
 save('stable/references.csv',refs)

def back6(triple=False):
 layout='triple/T7' if triple else 'stable/T6'
 group=layout.split('/')[0]
 doc=(out/layout/'XR24.kicad_pcb').read_text('utf8')
 tracks=re.findall(r'\(segment\(start ([\d.]+) ([\d.]+)\)\(end ([\d.]+) ([\d.]+)\)\(width ([\d.]+)\)\(layer "B.Cu"\)\(net (\d+)\)\)',doc)
 nets={j:k for j,k in re.findall(r'\(net (\d+) "/([^"]+)"\)',doc)}
 parts=table(group+'/pads')[1:]
 def tx(x,y,text,n=14,col='#e2f1ee',align='start'):
  return f'<text x="{x}" y="{y}" fill="{col}" font-size="{n}" font-weight="600" text-anchor="{align}">{escape(text)}</text>'
 s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 412" width="1440" height="824" role="img" aria-label="T6 背面装配位置，板后向前看，横向镜像"><rect width="720" height="412" fill="#112e32"/><g font-family="Segoe UI,Microsoft YaHei,sans-serif">'
 s+=tx(22,29,'XR24   /   T6     背面装配',18)+tx(698,29,'0805    ·    左右镜像    /    位号为图注',13,'#a2c6bd','end')
 if triple:s=s.replace('T6','T7').replace('0805','0603')
 colors={'SENSE':'#ebb870','TRIP':'#86b7ff','G':'#59c7b8'}
 for i,(branch,high,low) in enumerate([('B','15 pF','1 nF'),('A','68 pF','3.3 nF')]):
  x0=20+i*350;dx=60 if not i else 0
  X=lambda x:round(x0+165-(float(x)-7.05-dx)*20,2)
  Y=lambda y:round(181+(float(y)-41)*20,2)
  s+=f'<clipPath id="m{branch}"><rect x="{x0}" y="44" width="330" height="276" rx="10"/></clipPath><g clip-path="url(#m{branch})">'
  s+=f'<rect x="{x0}" y="44" width="330" height="276" fill="#154044"/>'
  for x,y,a,b,w,net in tracks:
   if max(Y(y),Y(b))<42 or min(Y(y),Y(b))>325 or max(X(x),X(a))<x0 or min(X(x),X(a))>x0+330:continue
   cl=colors.get(nets[net].split('_')[0],'#66868a')
   s+=f'<line x1="{X(x)}" y1="{Y(y)}" x2="{X(a)}" y2="{Y(b)}" stroke="{cl}" stroke-width="{float(w)*20:.2f}" stroke-linecap="round"><title>{nets[net]}</title></line>'
  for q in json.loads((out/'power/board.json').read_text('utf8'))['pads']:
   x=X(q['x']);y=Y(q['y'])
   if not x0-20<x<x0+350 or not 30<y<340:continue
   cl=colors.get(q['net'].split('_')[0],'#66868a')
   s+=f'<circle cx="{x}" cy="{y}" r="{q["dia"]*10}" fill="{cl}"/><circle cx="{x}" cy="{y}" r="{q["hole"]*10}" fill="#10272b"><title>{q["ref"]} / {q["net"]}</title></circle>'
  for ref,value,x,y,_,top,bottom in parts:
   if not x0<X(x)<x0+330:continue
   assert f'(at {x} {y})(path ' in doc
   u=X(x);v=Y(y)
   s+=f'<g><title>{ref} · {value} · {top} / {bottom}</title>'
   if triple:
    for dy in (-15.5,15.5):
     s+=f'<rect x="{u-9.5:.1f}" y="{v+dy-9:.1f}" width="19" height="18" rx="4.5" fill="#b7c9c8"/>'
    s+=f'<rect x="{u-8}" y="{v-16}" width="16" height="32" rx="2" fill="#f2dbad" stroke="#d4b974"/>'
    s+=f'<g transform="rotate(-90 {u} {v})">'+tx(u,v+3.5,ref,11,'#16383d','middle')+'</g></g>'
    continue
   for dy in (-20,20):s+=f'<rect x="{u-14.5}" y="{v+dy-11.5}" width="29" height="23" rx="1.5" fill="#cbd8d5"/>'
   s+=f'<rect x="{u-14}" y="{v-20}" width="28" height="40" rx="3" fill="#f2dbad" stroke="#d4b974"/>'
   s+=tx(u,v+4,ref,12,'#16383d','middle')+'</g>'
  s+='</g>'+tx(x0+6,348,branch+' 路    /    反馈  '+high+'       对地  '+low,15)
 for j,(color,k)in enumerate(zip(colors,['采样','输出','支路地'])):
  x=24+j*104
  s+=f'<rect x="{x}" y="380" width="18" height="5" fill="{colors[color]}"/>'+tx(x+25,387,k,13)
 s+=tx(697,387,'灰色为串联中点    ·    同值两串并联',13,'#a2c6bd','end')+'</g></svg>'
 if triple:s=s.replace('同值两串并联','每串三只，共三串')
 (out/group/'back.svg').write_text(s,'utf8')
 js('back7'if triple else 'back6',s)
if __name__=='__main__':bank_data();back6()
