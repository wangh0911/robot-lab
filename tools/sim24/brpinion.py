"""M1 20-degree external pinion and damper gear. Ideal full depth involutes,
radial root transition, no generated fillet, tooth-strength or lubrication claim.
Dimensions on the 15-tooth side follow the TD62 outline. The 12T side is custom.
"""
import math as m
from math import pi,cos,sin,atan,tan,sqrt,acos
import numpy as np
from brgate import r,fp,write
alpha=m.radians(20)
span=14.19
def invol(t):return tan(t)-t
def props(n):
    x=.4 if n==12 else .3
    pitch=n/2
    return x,pitch*cos(alpha),pitch+1+x,pitch-1.25+x
def width(n,R):
    x,b,tip,root=props(n)
    return (pi*.5+2*x*tan(alpha))/n+invol(alpha)-invol(acos(b/max(R,b)))
def outline(n,detail=9):
    x,b,tip,root=props(n)
    P=[]
    pitch=2*pi/n
    for k in range(n):
        rad=pitch*k
        def append(radius,offset):
            P.append([float(radius*cos(rad+offset)),float(radius*sin(rad+offset))])
        append(root,-width(n,b))
        for a in np.linspace(0.,acos(b/tip),detail):
            R=b/cos(a)
            append(R,-width(n,R))
        for a in np.linspace(-width(n,tip),width(n,tip),max(4,detail//2))[1:-1]:append(tip,a)
        for a in np.linspace(0.,acos(b/tip),detail)[::-1]:
            R=b/cos(a)
            append(R,width(n,R))
        append(root,width(n,b))
        for a in np.linspace(width(n,b),pitch-width(n,b),max(4,detail//2))[1:-1]:append(root,a)
    return np.array(P)
def remote(points,n,phi):
    # signed tangential margin at points falling inside addendum on the other gear
    p=2*pi/n
    x,b,tip,root=props(n)
    R=np.hypot(points[:,0],points[:,1])
    offset=(np.arctan2(points[:,1],points[:,0])-phi+p/2)%p-p/2
    a=np.arccos(b/np.maximum(b,R))
    flank=(abs(offset)-((pi*.5+2*x*tan(alpha))/n+invol(alpha)-np.tan(a)+a))*R
    return np.minimum(R-root,np.maximum(R-tip,flank)).min()
def mesh(angle,a,d=64):
    g1=outline(12,d)
    g2=outline(15,d)
    results=[]
    for u in angle:
        t=-u*.8
        one=g1@np.array([[cos(u),sin(u)],[-sin(u),cos(u)]])-[a,0]
        two=g2@np.array([[cos(t),sin(t)],[-sin(t),cos(t)]])+[a,0]
        results.append(min(remote(one,15,t),remote(two,12,u)))
    return min(results),sum(v<-1e-6 for v in results)
def main():
    data=[]
    for s in (13.5,14.08,14.12,14.16,14.19,14.22,14.30,14.45,14.65):
        aw=acos(13.5*cos(alpha)/s)
        intgap=2*s*(invol(aw)-invol(alpha)-2*.7*tan(alpha)/27)
        ratio=(sum(sqrt(props(n)[2]**2-props(n)[1]**2)for n in (12,15))-s*sin(aw))/(pi*cos(alpha))
        gap=s-8.8-5.15
        mn,count=mesh(np.linspace(0,pi/6,241),s)
        data.append([s,*fp([m.degrees(aw),intgap,ratio,gap,mn]),241,count,
                     '试配窗' if 14.16<=s<=14.22 and intgap>.025 and ratio>=1.20 and not count else '对照'])
    write('gear','中心距,工作压力角,节圆侧隙,横向重合度,径向余肉,轮廓符号指标,角样本,穿入角数,判定',data)
    assert sum(q[-1]=='试配窗'for q in data)==3 and data[0][-2]>0
    print(data[4])
if __name__=='__main__':main()
