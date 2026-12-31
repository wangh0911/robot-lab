// D21 engineering prototype. No Wi-Fi, automatic arming, flashing or writes to NVS.
#include <Arduino.h>
#include <Wire.h>
#include "protocol.h"
using namespace XL;
Controller ctl;
Sensors s;
#if XL_IO
constexpr int pwmPin[]={4,5,6,7,15,16,17,18};
constexpr int dataPin=11,clk=12,latch=13,loadPin=9,clkIn=10,serialIn=14,gate=47,stopPin=21;
volatile int32_t counts[2]={};
void IRAM_ATTR leftEdge(){counts[0]+=digitalRead(40)?1:-1;}
void IRAM_ATTR rightEdge(){counts[1]+=digitalRead(42)?-1:1;}
bool reg8(int addr,int r,int v){
 Wire.beginTransmission(addr);Wire.write(r);Wire.write(v);return Wire.endTransmission()==0;
}
bool startADC(int k,int channel){
 uint16_t conf=0x83e3|((4+channel)<<12);
 Wire.beginTransmission(0x48+k);Wire.write(1);Wire.write(conf>>8);Wire.write(conf&255);return !Wire.endTransmission();
}
bool head(int ch,int a){
 int p=307+a*2;
 Wire.beginTransmission(0x40);Wire.write(6+ch*4);Wire.write(0);Wire.write(0);Wire.write(p&255);Wire.write(p>>8);
 return !Wire.endTransmission();
}
void ioInit(){
 digitalWrite(gate,LOW);pinMode(gate,OUTPUT);digitalWrite(gate,LOW);
 pinMode(stopPin,INPUT_PULLUP);
 for(int p:{dataPin,clk,latch,loadPin,clkIn})pinMode(p,OUTPUT);
 pinMode(serialIn,INPUT_PULLUP);
 for(int p:{39,40,41,42})pinMode(p,INPUT_PULLUP);
 attachInterrupt(39,leftEdge,RISING);attachInterrupt(41,rightEdge,RISING);
 for(int i=0;i<8;i++){ledcSetup(i,1000,10);ledcAttachPin(pwmPin[i],i);ledcWrite(i,0);}
 Wire.begin(8,48,400000);Wire.setTimeOut(4);
 if(!reg8(0x40,0,0x10)||!reg8(0x40,254,121)||!reg8(0x40,0,0x20))return;
 delay(2);s.healthy=true;
}
bool sampleADC(){
 // 3 ADS1115 units operate in parallel. External conditioners give 0.25..3.0 V.
 int a[12]={};
 for(int ch=0;ch<4;ch++){
  for(int k=0;k<3;k++)if(!startADC(k,ch))return false;
  delayMicroseconds(1500);
  for(int k=0;k<3;k++){
   Wire.beginTransmission(0x48+k);Wire.write(1);
   if(Wire.endTransmission(false)||Wire.requestFrom(uint8_t(0x48+k),uint8_t(2))!=2)return false;
   int high=Wire.read();int low=Wire.read();
   if(high!=(0x83|((4+ch)<<4))||low!=0xe3)return false;
   Wire.beginTransmission(0x48+k);Wire.write(0);
   if(Wire.endTransmission(false)||Wire.requestFrom(uint8_t(0x48+k),uint8_t(2))!=2)return false;
   int raw=Wire.read()<<8;raw|=Wire.read();
   if(raw<1800||raw>24200)return false;
   a[k*4+ch]=bound(raw-2000,0,22000);
  }
 }
 for(int i=0;i<2;i++){
  s.arm[i]=a[4*i]*65/22000;s.wrist[i]=a[4*i+1]*218/22000;
  s.gap[i]=66+a[4*i+2]*62/22000;s.force[i]=a[4*i+3]*100/22000;
  s.range[i]=a[10+i]*2000/22000;
 }
 s.mv=a[8]*15000/22000;s.temp=a[9]*100/22000;
 return true;
}
void sense(uint32_t now){
 s.stop=digitalRead(stopPin);
 if(s.stop)digitalWrite(gate,LOW);
 digitalWrite(loadPin,LOW);delayMicroseconds(2);digitalWrite(loadPin,HIGH);
 uint32_t bits=0;
 for(int i=0;i<24;i++){
  bits=(bits<<1)|digitalRead(serialIn);
  digitalWrite(clkIn,HIGH);digitalWrite(clkIn,LOW);
 }
 s.faults=bits;
 if(!sampleADC())s.healthy=false;
 static int32_t prev[2]={};static uint32_t last=0;
 if(now-last>=50){
  for(int i=0;i<2;i++){
   int32_t n=counts[i];int32_t change=int32_t(uint32_t(n)-uint32_t(prev[i]));
   s.rpm[i]=int((int64_t)change*60000/(1440*(now-last)));prev[i]=n;
  }
  last=now;
 }
}
void publish(){
 uint16_t bits=0;
 digitalWrite(gate,LOW);
 for(int i=0;i<8;i++){
  int v=ctl.pwm[i];
  if(v)bits|=1U<<(2*i+(v<0));
  ledcWrite(i,mag(v));
 }
 digitalWrite(latch,LOW);shiftOut(dataPin,clk,MSBFIRST,bits>>8);
 shiftOut(dataPin,clk,MSBFIRST,bits&255);digitalWrite(latch,HIGH);
 if(ctl.running&&(!head(0,ctl.pan)||!head(1,ctl.tilt))){s.healthy=false;ctl.off(SENSOR);}
 if(ctl.running&&s.healthy&&!digitalRead(stopPin))digitalWrite(gate,HIGH);
}
#else
void ioInit(){s.healthy=true;s.stop=false;s.mv=12000;s.temp=35;
 for(int i=0;i<2;i++){s.range[i]=800;s.gap[i]=128;}}
void sense(uint32_t){
 for(int i=0;i<2;i++){
  s.rpm[i]+=(ctl.pwm[i]/8-s.rpm[i])/4;
  int* value[]={&s.arm[i],&s.wrist[i],&s.gap[i]};
  for(int j=0;j<3;j++){int v=ctl.pwm[i+2+j*2];*value[j]+=(v>0)-(v<0);}
 }
}
void publish(){}
#endif
void setup(){Serial.begin(115200);ioInit();}
void loop(){
 static uint32_t last=0,report=0;
 static char line[100];static size_t used=0;static bool overflow=false;
 uint32_t now=millis();
 if(now-last<10)return;
 bool late=now-last>50;
 last=now;sense(now);
 if(late&&ctl.armed)ctl.off(LINK);
 for(int i=0;i<100&&Serial.available();i++){
  char c=Serial.read();
  if(c=='\n'){
   line[used]=0;
   if(!overflow)parse(line,ctl,s,millis());
   used=0;overflow=false;
  }else if(c!='\r'){
   if(c<' '||c>'~'||used>=sizeof(line)-1)overflow=true;
   else line[used++]=c;
  }
 }
 if(millis()-now>=50)ctl.off(LINK);
 ctl.tick(s,millis());publish();
 if(now-report>=100){
  report=now;Serial.printf("XL21,%u,%d,%d,%d,%d,%d,%d,%d,%d",now,XL_IO,ctl.armed,ctl.reason,s.mv,s.temp,s.rpm[0],s.rpm[1],s.faults);
  for(int v:ctl.pwm)Serial.printf(",%d",v);
  Serial.println();
 }
}
