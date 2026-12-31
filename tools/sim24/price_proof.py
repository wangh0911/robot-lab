"""Optional, explicit read-only China catalog check. This never logs in or makes requests for a quote."""
import urllib.request,re,html,sys,datetime
from concurrent.futures import ThreadPoolExecutor
from balance import *
def check(n):
 url='https://www.dfrobot.com.cn/goods-'+str(n)+'.html'
 req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'})
 with urllib.request.urlopen(req,timeout=14) as f:
  tx=f.read().decode('utf8','ignore')
  title=re.search(r'<title>(.{1,150}?)</title>',tx,re.I)
  ids=re.findall(r'\b(?:DFR|SEN|FIT|DRI|TEL|SER|ROB|DFP|KIT)[0-9]{4,5}(?:-[A-Z0-9]+)?',tx)
  price=re.search(r'￥([0-9]+[.]\d\d)',tx)
  assert title and price,n
  return [n,datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat(),url,html.unescape(title[1]).split('-DFRobot')[0][:58],ids[0] if ids else '核型号',price[1],f.status,'页面展示价，未核库存与交期']
if __name__=='__main__':
 assert '--refresh' in sys.argv, 'Requires --refresh for public page access'
 with ThreadPoolExecutor(max_workers=3)as ex:
  rows=list(ex.map(check,[1064,1332,3566,3681,3673,1643,4330,1587,996,3551,4015]))
 for a in rows:print(a[0],a[3][:17],a[4:7])
 save('catalog-proof.csv',[['编号','中国日期','页面','商品','页面型号','展示参考元','HTTP','说明'],*rows])
