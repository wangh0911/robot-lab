"""BR-12S A01 coupon revisions. Alter the first lightening slot only.
Clip all comparisons to the same bearing and bolt geometry."""
from brparts import *
defs={
 'bridged':([[-110.,0.,14.,2.],[-58.,0.,14.,2.]],'双窗'),
 'short':([[-63.,0.,15.,11.]],'短孔'),
 'narrow':([[-84.,0.,8.,53.]],'窄孔'),
 'closed':([],'实根')}
def plate_alt(name):
    d=definitions()['A01']
    assert d['holes'][10]==[-84,0,15,53]
    d['holes'][10:11]=deepcopy(defs[name][0])
    return d
def run():
    data=[]
    a=definitions()['A01']
    raw=volume(part_shape(a))
    target=br/'rest/arms'
    target.mkdir(parents=True,exist_ok=True)
    for code,(holes,label) in defs.items():
        d=plate_alt(code)
        v=part_shape(d)
        a=export(target/(code+'.step'),v,1)
        assert abs(volume(a)-volume(v))<.001
        dxf(code,d,*d['size'],target,'BR-12S A01 '+code+' / REVIEW ONLY')
        data.append([code,label,R(volume(a)),R((volume(a)-raw)*.00270),R((volume(a)-raw)*.00270*4),str(holes)])
    save('BR/rest/arms/versions.csv',[['代号','方案','单片体积mm3','单片增重g','全换增重g','第一槽替代孔'],*data])
if __name__=='__main__':run()
