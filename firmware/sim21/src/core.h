#pragma once
#include <stdint.h>
namespace XL {
enum {READY=0, ESTOP=1, LINK=2, SENSOR=3, POWER=4, HOT=5, JAM=6, LIMIT=7, OBJECT=8, SEQUENCE=9, STALL=10, STOP=11};
struct Sensors {
 bool healthy=false,stop=true;
 int mv=0,temp=0,range[2]={0,0},rpm[2]={},arm[2]={},wrist[2]={},gap[2]={},force[2]={};
 uint32_t faults=0;
};
struct Cmd {
 // L,R wheel rpm, L,R shoulder degrees, L,R slide mm, L,R opening mm, pan and tilt degrees
 int v[10]={0,0,0,0,0,0,128,128,0,0};
 bool valid()const{
  for(int i=0;i<2;i++)if(v[i]<-42||v[i]>42||v[2+i]<0||v[2+i]>65||v[4+i]<0||v[4+i]>218||v[6+i]<66||v[6+i]>128||(v[2+i]&&v[4+i]))return false;
  return v[8]>=-85&&v[8]<=85&&v[9]>=-40&&v[9]<=35;
 }
};
inline int bound(int value,int lo,int hi){return value<lo?lo:value>hi?hi:value;}
inline int mag(int v){return v<0?-v:v;}
struct Controller{
 int pwm[8]={},reason=STOP,lastSign[8]={},integ[2]={},still[8]={},position[8]={},pan=0,tilt=0;
 uint32_t lastOn[8]={},rx=0;
 uint16_t seq=0;bool known=false,armed=false,running=false;
 Cmd c;
 void off(int why){
  armed=running=false;reason=why;
  for(int i=0;i<8;i++){pwm[i]=0;still[i]=0;}
  integ[0]=integ[1]=0;
 }
 int check(const Sensors&s){
  if(s.stop)return ESTOP;
  if(!s.healthy||s.range[0]<0||s.range[1]<0||s.temp<0)return SENSOR;
  if(s.mv<10200||s.mv>12900)return POWER;
  if(s.temp>=80)return HOT;
  if(s.faults&0xfffff000UL)return JAM;
  for(int i=0;i<2;i++){
   if(s.arm[i]<0||s.arm[i]>66||s.wrist[i]<0||s.wrist[i]>219||s.gap[i]<65||s.gap[i]>129||s.force[i]<0)return SENSOR;
   if(s.force[i]>60)return JAM;
  }
  return READY;
 }
 bool accept(char op,uint16_t n,const Cmd&request,const Sensors&s,uint32_t ms){
  if(op=='S'){off(STOP);return true;}
  if(known&&(uint16_t(n-seq)==0||uint16_t(n-seq)>=32768))return false;
  int why=check(s);
  if(why){off(why);return false;}
  if(op=='A'){
   if(armed||request.v[0]||request.v[1]||mag(s.rpm[0])>2||mag(s.rpm[1])>2)return false;
   off(READY);armed=true;
  }else if(op=='M'&&armed&&ms-rx<200&&request.valid()){
   c=request;running=true;
  }else{off(SEQUENCE);return false;}
  known=true;seq=n;rx=ms;return true;
 }
 void tick(const Sensors&s,uint32_t ms){
  int why=check(s);if(why){off(why);return;}
  if(!armed)return;
  if(ms-rx>=200){off(LINK);return;}
  if(!running)return;
  int request[8]={};
  for(int i=0;i<2;i++){
   int speed=c.v[i],range=s.range[speed<0];
   if(speed&&range<160){off(OBJECT);return;}
   if(range<360)speed=bound(speed,-12,12);
   if(s.temp>=75)speed=bound(speed,-15,15);
   int err=speed-s.rpm[i];
   if(!speed||speed*integ[i]<0)integ[i]=0;
   if(speed)integ[i]=bound(integ[i]+err,-220,220);
   request[i]=speed?bound(8*speed+5*err+integ[i]/2,-580,580):0;
   if((c.v[2+i]>0&&s.wrist[i]>2)||(c.v[4+i]>0&&s.arm[i]>1)||
      ((c.v[0]||c.v[1])&&(s.wrist[i]>3||c.v[4+i]>0))){off(SEQUENCE);return;}
   for(int k=0;k<3;k++){
    int j=2+2*k+i,x=k==0?s.arm[i]:k==1?s.wrist[i]:s.gap[i],e=c.v[j]-x;
    // Gap resolution 1 mm. At 5.33 mm/s and 40% duty each count takes ~470 ms.
    const int cap=k==0?300:1000;
    request[j]=mag(e)<=1?0:(e>0?1:-1)*bound((k==0?35:88)*mag(e),k==2?410:k==1?280:145,cap);
    if(k==2&&e<0&&s.force[i]>=50)request[j]=0;
    if(request[j]&&(s.faults&(1UL<<(2*(j-2)+(request[j]>0))))){off(LIMIT);return;}
   }
  }
  for(int i=0;i<8;i++){
   int v=request[i],sign=(v>0)-(v<0);
   // Coast command is disabled for >=120 ms on every reversal, even after reset.
   if(sign&&lastSign[i]&&sign!=lastSign[i]&&ms-lastOn[i]<120)v=0;
   if(v){lastOn[i]=ms;lastSign[i]=sign;}
   pwm[i]=v;
   int j=i%2,meas=i<2?s.rpm[i]:i<4?s.arm[j]:i<6?s.wrist[j]:s.gap[j];
   bool stuck=i<2?mag(meas)<2:position[i]==meas;
   if((mag(v)>120 || (i<2 && mag(c.v[i])>=4 && v))&&stuck){if(++still[i]>70){off(STALL);return;}}else still[i]=0;
   position[i]=meas;
  }
  pan+=bound(c.v[8]-pan,-1,1);tilt+=bound(c.v[9]-tilt,-1,1);
 }
};
}
