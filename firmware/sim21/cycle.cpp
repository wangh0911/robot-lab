// Host-only discrete plant, no board I/O. Nonlinearities, slack and gravity not modelled.
#include "src/core.h"
#include <stdio.h>
using namespace XL;
int main(){
 Sensors s;s.stop=false;s.healthy=true;s.temp=40;s.mv=11100;
 Controller c;Cmd q;int t=0,id=0;
 double pos[2][3]={{0,0,128},{0,0,128}},rpm[2]={};
 double rate[]={180.,16.75516,5.33333};
 puts("phase,ms,Lrpm,Rrpm,armDeg,wristMm,openingMm,force_dN,reason,pan,tilt");
 s.gap[0]=s.gap[1]=128;s.range[0]=s.range[1]=800;
 c.accept('A',++id,q,s,0);
 auto phase=[&](const char* name,int duration){
  for(int step=0;step<duration;step+=10,t+=10){
   if(!(step%100))c.accept('M',++id,q,s,t);
   c.tick(s,t);
   if(!(step%100)||!c.running||step==duration-10)
    printf("%s,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d\n",name,t,s.rpm[0],s.rpm[1],s.arm[0],s.wrist[0],s.gap[0],s.force[0],c.reason,c.pan,c.tilt);
   if(!c.running)return false;
   for(int side=0;side<2;side++){
    rpm[side]+=(c.pwm[side]*(side?.110:.117)-rpm[side])*.08;
    if(t%50==0)s.rpm[side]=int(rpm[side]+.5);
    int* vals[]={&s.arm[side],&s.wrist[side],&s.gap[side]};
    for(int i=0;i<3;i++){
     double& u=pos[side][i];u+=.01*rate[i]*c.pwm[2+2*i+side]/1023.;
     if(i==2&&u<86)u=86;
     *vals[i]=int(u+.5);
    }
    s.force[side]=pos[side][2]<=86?50:0;
   }
  }
  return true;
 };
 q.v[8]=40;q.v[9]=-20;
 if(!phase("look",800)||c.pan!=40||c.tilt!=-20)return 1;
 q.v[4]=218;if(!phase("extend",20000)||s.wrist[0]<217)return 2;
 q.v[6]=66;if(!phase("grasp",15000)||s.force[0]!=50)return 3;
 q.v[4]=0;if(!phase("retract",20000)||s.wrist[0]>1)return 4;
 q.v[2]=45;if(!phase("raise",3500)||s.arm[0]<44)return 5;
 q.v[0]=q.v[1]=32;if(!phase("carry",5000)||mag(s.rpm[0]-32)>2||mag(s.rpm[1]-32)>2)return 6;
 q.v[0]=q.v[1]=0;q.v[2]=0;if(!phase("lower",3000)||s.arm[0]>1)return 7;
 q.v[4]=218;if(!phase("place",20000)||s.wrist[0]<217)return 8;
 q.v[6]=128;if(!phase("release",18000)||s.gap[0]<127||s.force[0])return 9;
 q.v[4]=0;if(!phase("home",20000)||s.wrist[0]>1)return 10;
 c.off(STOP);
 return c.running?11:0;
}
