#pragma once
#include "watch24.h"
#include "pins24.h"
namespace xl24 {
using Report = void (*)(const char*, int, int, bool);
inline bool signalTest(Report add) {
  unsigned failures=0;
  Frame base;
  auto check=[&](const char* name, int actual, int want, bool ok){
    if(!ok || actual!=want)++failures;
    add(name,actual,want,ok && actual==want);
  };
  auto test=[&](const char *name, Frame bad, Fault target){
    Supervisor c; Frame q; q.ack=true;
    c.sample(1000,q); q.ack=false; q.arm=true; q.turn=true;
    bool moving=c.sample(2000,q)==Action::Shoulder;
    bad.arm=true; bad.turn=true;
    bool closed=c.sample(3000,bad)==Action::None;
    const Fault result=c.cause;
    closed=closed && c.sample(4000,q)==Action::None;
    q.ack=true;c.sample(5000,q); // stale held command cannot reset
    closed=closed && c.cause!=Fault::OK;
    q=Frame();c.sample(6000,q);q.ack=true;
    closed=closed && c.sample(7000,q)==Action::None && c.cause==Fault::OK;
    q.ack=false;closed=closed && c.sample(8000,q)==Action::None;
    check(name,int(result),int(target),moving && closed);
  };
  #define INJECT(field,value,fault) {Frame f; f.field=value; test(#field "=" #value,f,Fault::fault);}
  INJECT(estop,true,Emergency)
  INJECT(isolator,false,Emergency)
  INJECT(powered,false,Power)
  INJECT(busMv,10199,Power)
  INJECT(busMv,14800,Power)
  INJECT(shunt,false,Power)
  INJECT(feedback,false,Feedback)
  INJECT(retract,true,Feedback)
  INJECT(ageUs,2001,Latency)
  INJECT(ageUs,-1,Latency)
  INJECT(airflow,false,Thermal)
  INJECT(thermal,false,Thermal)
  INJECT(cabinDeciC,550,Thermal)
  INJECT(windingDeciC,700,Thermal)
  INJECT(sinkDeciC,700,Thermal)
  INJECT(rope,false,Hold)
  INJECT(brake,false,Hold)
  INJECT(lashUm,71,Hold)
  INJECT(lashUm,70,Hold)
  INJECT(lashUm,14,Hold)
  INJECT(guideMinUm,15,Cartridge)
  INJECT(guideMaxUm,24,Cartridge)
  INJECT(guideMinUm,23,Cartridge)
  INJECT(faceWearNm,2000,Cartridge)
  INJECT(faceWearNm,-1,Cartridge)
  INJECT(offsetUm,40,Cartridge)
  INJECT(offsetUm,-40,Cartridge)
  INJECT(wearProof,false,Hold)
  INJECT(trackWearUm,900,Hold)
  INJECT(stripWearUm,18,Hold)
  INJECT(stripGapUm,76,Hold)
  INJECT(nutWearUm,150,Hold)
  INJECT(ringWearUm,24,Hold)
  INJECT(wormWearUm,10,Hold)
  INJECT(trackBonded,false,Hold)
  INJECT(cleanRings,false,Hold)
  INJECT(dragMicroNm,118495,Hold)
  INJECT(dragMicroNm,255001,Hold)
  INJECT(weightG,151,Stroke)
  INJECT(clearanceUm,11499,Stroke)
  INJECT(shoulderMilliDeg,-1001,Stroke)
  INJECT(wristUmSec,16757,Stroke)
  INJECT(cartridge,false,Cartridge)
  INJECT(movingMg,1801,Cartridge)
  INJECT(offsetUm,-41,Cartridge)
  INJECT(forceMn,2299,Cartridge)
  INJECT(widthUm,449,Cartridge)
  INJECT(widthUm,471,Cartridge)
  INJECT(releaseUs,10001,Timing)
  INJECT(demag,false,Timing)
  INJECT(peakUs,60001,Current)
  INJECT(current,false,Current)
  INJECT(left,true,Conflict)
  INJECT(retracted,false,Conflict)
  INJECT(seated,false,Conflict)
  #undef INJECT
  Supervisor c;
  base.arm=base.turn=true;
  auto boot=c.sample(100,base);
  check("boot with held request",int(c.cause),int(Fault::Boot),boot==Action::None);
  base=Frame();base.ack=true;c.sample(1000,base);
  base.ack=false;base.left=true;base.seated=false;base.retract=true;base.arm=true;
  Action go=c.sample(2000,base);
  check("left drum after proof",int(go),int(Action::LeftDrum),c.cause==Fault::OK);
  base.retract=false;c.sample(3000,base);
  check("lose retract",int(c.cause),int(Fault::Conflict),c.active==Action::None);
  base=Frame();base.ack=true;c.sample(4000,base);base.ack=false;
  c.sample(6001,base);check("missing tick",int(c.cause),int(Fault::Expired),c.active==Action::None);
  Supervisor u; base.ack=true;u.sample(0xfffffc18u,base);
  base.ack=false;u.sample(0,base);
  check("timer wrap",int(u.cause),0,u.active==Action::None);
  base.right=true;base.left=true;base.arm=true;base.seated=false;base.retract=true;
  u.sample(1000,base);
  check("two drums",int(u.cause),int(Fault::Conflict),u.active==Action::None);
  Frame lim;lim.busMv=10200;lim.shoulderMilliDeg=1000;lim.ageUs=2000;lim.weightG=150;
  lim.movingMg=1800;lim.offsetUm=39;lim.forceMn=2300;lim.lashUm=69;lim.dragMicroNm=118496;lim.peakUs=60000;
  check("lower limits",int(Supervisor::inspect(lim)),0,true);
  lim.busMv=14799;lim.dragMicroNm=255000;
  check("upper limits",int(Supervisor::inspect(lim)),0,true);
  bool unique=true;uint64_t bits=0;
  for(const auto p:reviewedPins){
    if(p>=49 || (bits&(1ull<<p)) || p==35 || p==36 || p==37 || p==38 || p==19 || p==20)unique=false;
    bits|=1ull<<p;
  }
  check("pin reservations",int(unique),1,true);
  return !failures;
}
}
