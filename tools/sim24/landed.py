"""Read two public catalogue tables. No accounts, inquiry or transaction.
Ordinary run checks saved facts offline. --live writes only to tmp. --record
updates the dated document, and refuses to silently reprice the budget."""
from brgate import *
from pathlib import Path
from urllib.request import urlopen
from html import unescape
from decimal import Decimal
from datetime import datetime,timezone,timedelta
import re,sys
catalogue=[
    ('S03','6901-2RS','B01/03/001',4,(12,24,6),'HRB 61901-2RS1'),
    ('B03 / S14','688-2RS','B01/01/001',8,(8,16,5),'GKRW 688-2RS')]
def download():
    stamp=datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    result=[]
    base=Decimal(read('BR/damper/cost')[0][2])
    for component,model,code,count,dims,priority in catalogue:
        url='https://www.caloc.cn/product/'+code+'/'+model+'.html'
        with urlopen(url,timeout=25)as stream:
            assert stream.geturl().startswith('https://www.caloc.cn/')
            html=stream.read().decode('utf-8')
        # Only visible public price cells. Exclude commented-out member values.
        block=re.sub('<!--.*?-->','',html.split('id="c_table"')[1].split('</table>')[0],flags=re.S)
        found={}
        for line in re.findall(r'<tr[^>]*>(.*?)</tr>',block,re.S):
            cols=re.findall(r'<td[^>]*>(.*?)</td>',line,re.S)
            v=[' '.join(unescape(re.sub('<[^>]+>','',p.split('<br')[0])).split())for p in cols[:7]]
            assert len(v)==7
            if v[0]=='商品':
                assert v[3:7]==['发货仓','产地','库存','含税单价']
                continue
            key,brand,size,warehouse,origin,stock,unit=v
            clean=key.removesuffix('轴承')
            assert tuple(float(v)for v in size.split('X'))==dims
            assert warehouse and int(stock)>=0 and Decimal(unit)>0
            found[clean]=[brand,warehouse,origin or '该页未列',int(stock),Decimal(unit)]
        charge=found[priority][-1]*count
        for part,(brand,warehouse,origin,stock,unit)in found.items():
            reason='参照用量价' if part==priority else '需核规格和交付'
            if part=='NTN 6901LLU':reason='境内备选，批次产地未列'
            if brand in ('FAG','NMB')or'GKRW 6901' in part or 'RDC4'in part:reason='排除直换，核密封或游隙'
            if stock<count:reason='展示数小于用量'
            val=unit*count
            diff=val-charge
            result.append([stamp,component,part,'×'.join(map(str,dims)),warehouse,origin,stock,count,
                          '%.2f'%unit,'%.2f'%val,'%.2f'%diff,'%.2f'%(base+diff),reason,url])
    return result
def verify(rows):
    quoted={v[2]:v for v in read('BR/damper/market')if v[0]in('A01','A02','A06')}
    assert set(quoted).issubset({t[2] for t in rows})
    for r in rows:
        if r[2] in quoted:assert Decimal(r[8])==Decimal(quoted[r[2]][7]),(r[2],'check price change')
        assert Decimal(r[9])==int(r[7])*Decimal(r[8])
        assert Decimal(r[11])==Decimal(read('BR/damper/cost')[0][2])+Decimal(r[10])
        assert r[4] and r[5] and r[-1].startswith('https://www.caloc.cn/product/')
    print('checked',len(rows),'rows, origin shown for',sum(v[5]!='该页未列'for v in rows),'budget lines unchanged')
if __name__=='__main__':
    columns='中国日期,部位,型号,尺寸mm,展示仓,页面产地,当时展示数,单台件数,含税单价元,单台摊用元,单独换此项差元,整机试算元,限制,核验入口'
    if '--live'in sys.argv or '--record'in sys.argv:
        result=download()
        t=out.parents[1]/'tmp/sim24';t.mkdir(exist_ok=True,parents=True)
        with (t/'landed-preview.csv').open('w',encoding='utf-8-sig',newline='')as f:
            csv.writer(f).writerows([columns.split(','),*result])
        verify(result)
        if '--record'in sys.argv:write('damper/landed',columns,result)
    else:verify(read('BR/damper/landed'))
