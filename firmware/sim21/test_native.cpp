#include "src/protocol.h"
#include <stdio.h>
#include <assert.h>
using namespace XL;
Sensors good(){
 Sensors s;s.healthy=true;s.stop=false;s.mv=11700;s.temp=41;
 for(int i=0;i<2;i++){s.range[i]=600;s.gap[i]=128;}
 return s;
}
void expect(const char* name, bool yes){printf("%s,%s\n",name,yes?"PASS":"FAIL");fflush(stdout);assert(yes);}
bool allOff(Controller &c){for(int v:c.pwm)if(v)return false;return !c.running&&!c.armed;}
bool frame(Controller &c,Sensors s,const char* str,uint32_t ms,bool damage=false){
 char buf[120];int x=0;for(auto p=str;*p;p++)x^=*p;
 snprintf(buf,120,"%s*%02X",str,damage?x^1:x);return parse(buf,c,s,ms);
}
int main(){
 puts("case,result");
 Controller c;Cmd q;Sensors s=good();
 expect("boot disarmed",allOff(c));
 q.v[0]=q.v[1]=28;
 expect("motion before arm denied",!c.accept('M',0,q,s,0));
 expect("arm fresh",frame(c,s,"A,65535",1));
 expect("bad checksum rejected",!frame(c,s,"M,0,20,20,0,0,0,0,128,128,0,0",5,true));
 expect("sequence wrap",frame(c,s,"M,0,30,30,0,0,0,0,128,128,0,0",10));
 c.tick(s,10);
 expect("two tracks PI",c.pwm[0]==c.pwm[1]&&c.pwm[1]>0);
 expect("replay",!c.accept('M',0,q,s,150));c.tick(s,210);
 expect("200ms watchdog",allOff(c)&&c.reason==LINK);
 expect("manual reset required",!c.accept('M',1,q,s,230));
 for(int i=0;i<9;i++){
  Controller k;auto a=good();k.accept('A',1,Cmd{},a,0);k.accept('M',2,q,a,5);
  switch(i){
   case 0:a.stop=true;break;case 1:a.healthy=false;break;case 2:a.mv=9900;break;
   case 3:a.temp=80;break;case 4:a.faults=1<<12;break;case 5:a.range[0]=120;break;
   case 6:a.wrist[1]=12;break;case 7:a.force[0]=70;break;case 8:a.gap[0]=180;break;
  }
  k.tick(a,15);const int expected[]={ESTOP,SENSOR,POWER,HOT,JAM,OBJECT,SEQUENCE,JAM,SENSOR};
  const char* labels[]={"estop","adc disconnect","undervoltage","thermal","hardware fault","front blocked","extended wrist","excess force","bad position"};
  expect(labels[i],allOff(k)&&k.reason==expected[i]);
 }
 Controller u;u.accept('A',1,Cmd{},s,1000);u.accept('M',2,q,s,1010);u.tick(s,1010);
 q.v[0]=q.v[1]=-30;u.accept('M',3,q,s,1020);u.tick(s,1129);
 expect("reverse blanking",u.pwm[1]==0);u.tick(s,1130);expect("reverse resume",u.pwm[1]<0);
 s.range[1]=110;u.tick(s,1131);expect("rear stop",allOff(u));
 s=good();q=Cmd{};q.v[2]=30;q.v[5]=180;q.v[6]=70;q.v[7]=75;q.v[8]=35;q.v[9]=-10;
 u.accept('A',4,Cmd{},s,1300);u.accept('M',5,q,s,1310);u.tick(s,1310);
 expect("left shoulder right wrist both jaws and head",u.pwm[2]>0&&u.pwm[5]>0&&u.pwm[6]<0&&u.pwm[7]<0&&u.pan==1&&u.tilt==-1);
 s.force[0]=50;u.tick(s,1320);expect("individual force stop",u.pwm[6]==0&&u.pwm[7]<0);
 s.faults=2;u.tick(s,1330);expect("end limit",allOff(u)&&u.reason==LIMIT);
 s=good();u.accept('A',6,Cmd{},s,1400);q.v[4]=5;expect("lift interlock",!u.accept('M',7,q,s,1410)&&allOff(u));
 Controller stuck;q=Cmd{};q.v[0]=32;stuck.accept('A',1,Cmd{},s,0);
 for(int t=1;t<=720;t+=10){if((t-1)%100==0)stuck.accept('M',2+t/100,q,s,t);stuck.tick(s,t);}
 expect("wheel stall with fresh commands",allOff(stuck)&&stuck.reason==STALL);
 Controller v;v.accept('A',1,Cmd{},s,0xfffffff0U);v.accept('M',2,q,s,1);v.tick(s,21);
 expect("clock wrap",v.pwm[0]>0);
 char stop[]="STOP";expect("asynchronous stop",parse(stop,v,s,22)&&allOff(v));
}
