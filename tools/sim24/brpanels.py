"""Navier thin-plate screen for H05, H06 simply supported panels.
N, mm, MPa. The transverse load patch is centred; no credit for curvature.
Large displacement / edge failure is a reject, not a linear strength conclusion.
"""
from brgate import *
import numpy as np
def navier(a,b,h,E,v,rho,g,F,side,modes):
    n=np.arange(1,modes+1,2,dtype=float)
    i=n[:,None];j=n[None,:]
    kx=np.pi*i/a;kz=np.pi*j/b
    s=np.sin(np.pi*n/2)
    D=E*h**3/(12*(1-v*v))
    pressure=g*9.81*rho*1.e-6*h
    p=pressure*16/(np.pi**2*i*j)
    # Fourier terms at centre, in-plane UDL + small pressure pad.
    weight=s[:,None]*s[None,:]
    p+=4*F/(a*b)*weight*np.sinc(i*side/(2*a))*np.sinc(j*side/(2*b))
    w=p*weight/D/(kx*kx+kz*kz)**2
    sx=6*D/h**2*((kx*kx+v*kz*kz)*w).sum()
    sy=6*D/h**2*((v*kx*kx+kz*kz)*w).sum()
    return [w.sum(),np.sqrt(sx*sx+sy*sy-sx*sy),500*np.pi*np.sqrt(D/(rho*h*1e-9))*(1/a**2+1/b**2)/1000]
def run():
    t=[]
    for case,a,b,h,E,v,rho in [('顶底板',246.4,104.4,.8,1900,.36,1.05),('后面板',246.4,86.4,.8,1900,.36,1.05),
                   ('端壁避开轴孔',104.4,86.4,.8,1900,.36,1.05),('面窗格',57,65.6,1.2,2200,.37,1.20),
                   ('面窗断支撑',222,68,1.2,2200,.37,1.20),('顶板半跨对照',123.2,104.4,.8,1900,.36,1.05)]:
        for F,derate in product((0,.5,2.,10.),(1.,.7)):
            w,s,f=navier(a,b,h,E*derate,v,rho,1.5,F,20,81)
            old=navier(a,b,h,E*derate,v,rho,1.5,F,20,41)[0]
            # Frequency SI conversion: D Nmm -> kg mm²/s² x1000, density kg/mm2.
            check=.5*m.pi*m.sqrt(E*derate*h**3*1000/(12*(1-v*v)*rho*h*1.e-6))*(1/a**2+1/b**2)
            assert abs(check-f)<1.e-5
            t.append([case,a,b,h,E*derate,1.5,F,20,*fp([w,s,f,abs(w-old),w/h]),'小挠度范围内'if w<=h/2 else '超出小挠度'])
    write('damper/panels','区域,长,宽,厚,假设模量MPa,惯性g,另加中心力N,加载边长,中心挠度mm,中心等效MPa,一阶频率Hz,级数差mm,挠厚比,判定',t)
    for q in t:
        if q[6]==0:print(q[0],q[4],q[8],q[-1])
if __name__=='__main__':run()
