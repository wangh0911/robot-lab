"""Catalogue comparison and explicit, non-installed torque-limiter challenge.
No vendor or certification claim. Only 24D-R6 is used as the reference.
Run with --damper. Formulae assume a limiter upstream of the 12T pinion.
"""
from restoreD import *
from collections import Counter
from datetime import datetime, timezone, timedelta
def catalog():
    date=datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    local='https://tok-inc.com/cn/about/index.html'
    tok='https://cn.torquelimiter-tok-inc.com/products/tld4-618-'
    sh='https://www.origin-shanghai.com/cn/products4.php'
    ot='https://www.origin-shanghai.com/cn/pdf/OTLP-ch.pdf#page=2'
    group=[
     ('欧利晶 OTLP6-500A','欧利晶精密机械（上海）',49.,.10,6.,'±10% 仅初始公差',ot,sh,'原公差不落在 R6 窗内，另算较低限力能否接住'),
     ('TOK TLD4-618-50W-1','上海拓阔或深圳拓基',49.,0.,6.,'仅取标称',tok+'50w-1/',local,'标称低于 R6 下限'),
     ('TOK TLD4-618-60W','上海拓阔或深圳拓基',58.8,0.,6.,'仅取标称',tok+'60w/',local,'标称高于上限，不能把公差默认为零'),
     ('TOK TLD4-618-70W-1','上海拓阔或深圳拓基',68.6,0.,6.,'仅取标称',tok+'70w-1/',local,'小轮前不可用，另放阻尼轴时传动效率下界仍受限'),
     ('TOK TLEU1-618-40W','上海拓阔或深圳拓基',40.,0.,6.,'仅取标称','https://cn.torquelimiter-tok-inc.com/product-families/',local,'磁滞系列的此档偏低')]
    report=[]
    for label,s,tolamp,er,d,how,url,cn,note in group:
        lo=tolamp*(1-er);hi=tolamp*(1+er)
        assert d>4.99 and (lo<54.12 or hi>57.72)
        report.append([date,label,s,d,tolamp,how,*fp([lo,hi,lo/8.2,hi/7.8,lo-54.12,57.72-hi]),'排除直装',note,url,cn])
    write('damper/r6-supply','中国日期,原厂型号,中国境内入口,轴径mm,标称mNm,取值依据,低端mNm,高端mNm,绳端低N,绳端高N,低端余mNm,高端余mNm,结论,限制,原厂参数,国内渠道',report)
def ends(fn):
    vals=[]
    for item,lo,hi in [('OTLP6-500A 出厂',44.10,53.90),('加3%漂移假设',44.10*.97,53.9*1.03),
                       ('标称58.8示例',58.80,58.80),('R6稳态目标',54.12,57.72)]:
        for rmin,rmax in [(7.8,8.2),(7.95,8.05)]:
            for loss in (0,.5,1.):
                a=(lo-loss)/rmax;b=(hi+loss)/rmin
                vals.append([item,*fp([lo,hi,rmin,rmax,loss,a,b]),'力窗内'if a>=6.6-1e-8 and b<=7.4+1e-8 else '超限'])
    write('damper/r6-drift','情景,最低矩mNm,最高矩mNm,小半径mm,大半径mm,装机额外误差mNm,下限N,上限N,原力窗',vals)
    # Re-evaluate the full 150 g hypercube for OTLP6. Retain R6 stiffness, timing and stop criteria.
    # First use the catalogue only. A long-duration adaptation must not silently promote the alternative.
    out=[];debug=[]
    for i,g in enumerate((150,0,75,90)):
        for early in (False,True):
            base=[retime(*q,earliest=early)for q in jobs(g)]
            low,high=44.1/8.2,53.9/7.8
            work=[(replace(c,cap=low if c.cap==6.6 else high),t,f)for c,t,f in base]
            p,why=inspect(fn,work,'OTLP6 '+str(g)+'g '+str(early))
            for side in (0,1):
                sel=np.array([i for i,v in enumerate(work)if (v[0].cap==low)==(side==0)],int)
                assert len(sel)==65536
                reasons=Counter(why[i]for i in sel)
                for verdict,count in reasons.items():
                    ids=sel[[why[i]==verdict for i in sel]]
                    q=p[ids]
                    out.append([g,'最早'if early else '最晚',r([low,high][side]),verdict,count,*fp([q[:,j].max()for j in (1,3,5,6,7,8,9,17,22,25)])])
                    if verdict=='瞬态条件内':continue
                    kset={int(ids[int(q[:,j].argmax())])for j in (1,3,5,6,7,8,9,17,20,22,25)}
                    for k in sorted(kset):
                        c,t,f=work[k]
                        sample=simulate(fn,[work[k]],dt=.00000625,threads=1)[0]
                        debug.append([g,'最早'if early else '最晚',k+1,verdict,criteria(sample,c),t,f,*astuple(c),*fp(sample)])
            write('damper/otl-test','负载g,回位,限力N,结论,组合,捕获前位移mm,速度mm每秒,下落mm,锚压缩mm,绳力N,单指N,托座N,能差mJ,离座mm,齿面力N',out)
            write('damper/otl-reject',','.join(['负载g','回位','角点','25微秒','6.25微秒','预扭Nm','预弯N',*Trial.__annotations__,*labels()]),debug)
    print('catalog candidate rejected',sum(q[4]for q in out if q[3]!='瞬态条件内'),flush=True)
if __name__=='__main__':
    assert damped
    catalog();ends(build())
