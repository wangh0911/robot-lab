from weight import *
import base64
def update():
 runs=[]
 m=json.loads((root/'web/mass27.mjs').read_text('utf8')[15:])['mass']
 for mode,n in zip(['normal','stress','blind'],[8,4,2]):
  group=json.loads((d/(mode+'.json')).read_text('utf8'))
  assert len(group)==n and all(r['mass']==m for r in group)
  for r in group:
   runs.append([{'normal':'日常','stress':'强噪声','blind':'深度全失'}[mode],25+r['i'],r['order'],int(r['success']),r['contacts'],round(r['error'],3)if r['error']is not None else '',r['t'],round(r['dist'],2),r['state'],r['guard']])
 save('delivery','环境,种子,授权指令,配送完成,记录接触,落点mm,时间s,行驶m,终态,联锁',runs)
 tables={p.stem:list(csv.reader(open(p,encoding='utf-8-sig')))for p in sorted(d.glob('*.csv'))}
 files={r[0]:base64.b64encode((d/(r[0]+'.stl')).read_bytes()).decode()for r in tables['diy'][1:]}
 for key,value in [('table',tables),('download',files)]:
  (root/f'web/{key}27.mjs').write_text('export default '+json.dumps(value,ensure_ascii=False,separators=(',',':')),'utf8')
if __name__=='__main__':update()
