#pragma once
#include "suite.h"
// 24D offline inspection twin. No I/O. No inspection is asserted at startup.
// Comparisons use integer upper/lower bounds including the indicated uncertainty.
// The virtual fixture populates them only inside the test harness.
namespace xl24 {
enum class ReviewD : uint8_t {
  OK, Baseline, Missing, ReturnPath, Lash, Shaft, Pad, Stop, Velocity, Latch, Loss,
  Contact, Maintenance, Tension, Energy, Contention, Speed
};
struct FrameD {
  Frame base;
  bool signedTrial=false, axisOK=false, leverOK=false, gripOK=false;
  bool dampingOK=false, captureOK=false, bothOnPads=false, secondShoulder=false;
  bool branchA=false, branchB=false, supplyA=false, supplyB=false;
  bool separateReturns=false, fourReadings=false, liveContinuity=false;
  // Offline, 20 C, pole measurements in micro-ohms. An open or missing lead is invalid.
  int aPlus=-1, aMinus=-1, bPlus=-1, bMinus=-1;
  int preloadMN=42000, padGapUm=40, stiffness=2850, supportUm=60000;
  int torsionURad=1020, freeFlexUm=35, restFlexUm=72, releasedMNm=380;
  int restMarkNm=0, damperEquiv=0, idleUm=120, damping=95, capMN=7000;
  int gateSpeed=112000, gateTravel=650, gripMN=4700;
  int stopMNm=3100, residualUJ=1000;
};
inline ReviewD inspectD(const FrameD& q){
  const Frame& a=q.base;
  if(Supervisor::inspect(a)!=Fault::OK)return ReviewD::Baseline;
  if(!q.signedTrial||!q.axisOK||!q.leverOK||!q.gripOK)return ReviewD::Missing;
  if(!q.branchA||!q.branchB||!q.supplyA||!q.supplyB||!q.separateReturns||
     !q.fourReadings||!q.liveContinuity||q.aPlus<=0||q.aMinus<=0||q.bPlus<=0||q.bMinus<=0||
     q.aPlus>12064||q.aMinus>12064||q.bPlus>12421||q.bMinus>12421)return ReviewD::ReturnPath;
  if(a.lashUm<24||a.lashUm>69)return ReviewD::Lash;
  if(q.torsionURad<700||q.torsionURad>1300||q.freeFlexUm<1||q.freeFlexUm>42||
     q.restFlexUm<1||q.restFlexUm>80||q.releasedMNm< -500||q.releasedMNm>500)return ReviewD::Shaft;
  if(q.padGapUm<10||q.padGapUm>60||q.stiffness<2450||q.stiffness>3300||
     q.supportUm<53000||q.supportUm>67000||q.preloadMN<0||q.preloadMN>70000)return ReviewD::Pad;
  if(q.stopMNm<0||q.stopMNm>3500)return ReviewD::Stop;
  if(a.shoulderMilliDeg< -350||a.shoulderMilliDeg>350)return ReviewD::Velocity;
  if(a.releaseUs>9700||a.movingMg>1780||a.offsetUm< -38||a.offsetUm>38||
     a.widthUm>466||a.guideMaxUm>22||a.forceMn<2350||!q.captureOK)return ReviewD::Latch;
  if(!q.dampingOK||q.damping<75||q.damping>115||q.capMN<6600||q.capMN>7400)return ReviewD::Loss;
  if((a.left||a.right||!a.retracted)&&(!q.bothOnPads||q.preloadMN<1000||
     !a.shoulderAtZero||!a.brakesSet))return ReviewD::Contact;
  if(q.damperEquiv<0||q.damperEquiv>=30000||q.restMarkNm<0||q.restMarkNm>=8000)return ReviewD::Maintenance;
  if(q.idleUm<0||q.idleUm>220||q.gripMN<0||q.gripMN>5000)return ReviewD::Tension;
  if(q.residualUJ<0||q.residualUJ>1000)return ReviewD::Energy;
  if(q.secondShoulder)return ReviewD::Contention;
  if(q.gateSpeed<0||q.gateSpeed>200000||q.gateTravel<0||q.gateTravel>750)return ReviewD::Speed;
  return ReviewD::OK;
}
struct WatchD {
  Supervisor inner;
  ReviewD diagnostic=ReviewD::Missing;
  Action sample(uint32_t stamp,const FrameD& q){
    const ReviewD status=inspectD(q);
    Frame f=q.base;
    if(status!=ReviewD::OK){ f.feedback=false;diagnostic=status; }
    const Action request=inner.sample(stamp,f);
    if(status==ReviewD::OK && inner.cause==Fault::OK)diagnostic=ReviewD::OK;
    return request;
  }
};
inline bool testD(Report add){
  FrameD p;
  int fails=0;
  auto check=[&](const char* name,ReviewD got,ReviewD want,bool ok){
    if(got!=want||!ok)++fails;
    add(name,int(got),int(want),ok&&got==want);
  };
  check("D_UNVERIFIED",inspectD(p),ReviewD::Missing,true);
  p.base.releaseUs=9400;
  p.signedTrial=p.axisOK=p.leverOK=p.gripOK=true;
  p.dampingOK=p.captureOK=p.bothOnPads=true;
  p.branchA=p.branchB=p.supplyA=p.supplyB=true;
  p.separateReturns=p.fourReadings=p.liveContinuity=true;
  p.aPlus=p.aMinus=12064;p.bPlus=p.bMinus=12421;
  auto wrist=[](FrameD& q){q.base.left=true;q.base.arm=true;q.base.retract=true;q.base.seated=false;q.base.retracted=false;};
  auto trial=[&](const char* name,FrameD f,ReviewD expect){
    WatchD m;
    FrameD clear=p;clear.base.ack=true;
    FrameD go=p;wrist(go);
    bool ok=m.sample(1000,go)==Action::None;
    ok=ok&&m.sample(2000,clear)==Action::None&&m.inner.cause==Fault::OK;
    ok=ok&&m.sample(3000,go)==Action::LeftDrum;
    wrist(f);
    ok=ok&&m.sample(4000,f)==Action::None;
    const ReviewD code=m.diagnostic;
    ok=ok&&m.sample(5000,go)==Action::None;
    ok=ok&&m.sample(6000,clear)==Action::None&&m.inner.cause==Fault::OK;
    ok=ok&&m.sample(7000,p)==Action::None&&m.sample(8000,go)==Action::LeftDrum;
    check(name,code,expect,ok);
  };
  #define DTEST(field,value,why) {FrameD q=p;q.field=value;trial("D_" #field "=" #value,q,ReviewD::why);}
  DTEST(base.estop,true,Baseline)
  DTEST(base.busMv,14800,Baseline)
  DTEST(base.busMv,10199,Baseline)
  DTEST(base.feedback,false,Baseline)
  DTEST(base.weightG,151,Baseline)
  DTEST(base.dragMicroNm,118495,Baseline)
  DTEST(base.right,true,Baseline)
  DTEST(base.wristUmSec,-16757,Baseline)
  DTEST(base.ageUs,2001,Baseline)
  DTEST(base.faceWearNm,2000,Baseline)
  DTEST(signedTrial,false,Missing)
  DTEST(axisOK,false,Missing)
  DTEST(leverOK,false,Missing)
  DTEST(gripOK,false,Missing)
  DTEST(branchA,false,ReturnPath)
  DTEST(branchB,false,ReturnPath)
  DTEST(supplyA,false,ReturnPath)
  DTEST(supplyB,false,ReturnPath)
  DTEST(separateReturns,false,ReturnPath)
  DTEST(fourReadings,false,ReturnPath)
  DTEST(liveContinuity,false,ReturnPath)
  DTEST(aPlus,12065,ReturnPath)
  DTEST(aMinus,12065,ReturnPath)
  DTEST(bPlus,12422,ReturnPath)
  DTEST(bMinus,12422,ReturnPath)
  DTEST(aMinus,-1,ReturnPath)
  DTEST(bMinus,0,ReturnPath)
  DTEST(aMinus,101064,ReturnPath)
  DTEST(bMinus,101421,ReturnPath)
  DTEST(base.lashUm,23,Lash)
  DTEST(torsionURad,699,Shaft)
  DTEST(torsionURad,1301,Shaft)
  DTEST(freeFlexUm,43,Shaft)
  DTEST(restFlexUm,81,Shaft)
  DTEST(releasedMNm,-501,Shaft)
  DTEST(releasedMNm,501,Shaft)
  DTEST(padGapUm,9,Pad)
  DTEST(padGapUm,61,Pad)
  DTEST(stiffness,2449,Pad)
  DTEST(stiffness,3301,Pad)
  DTEST(supportUm,52999,Pad)
  DTEST(supportUm,67001,Pad)
  DTEST(preloadMN,70001,Pad)
  DTEST(stopMNm,3501,Stop)
  DTEST(base.shoulderMilliDeg,351,Velocity)
  DTEST(base.shoulderMilliDeg,-351,Velocity)
  DTEST(base.releaseUs,9701,Latch)
  DTEST(base.movingMg,1781,Latch)
  DTEST(base.offsetUm,39,Latch)
  DTEST(base.offsetUm,-39,Latch)
  DTEST(base.widthUm,467,Latch)
  DTEST(base.guideMaxUm,23,Latch)
  DTEST(base.forceMn,2349,Latch)
  DTEST(captureOK,false,Latch)
  DTEST(dampingOK,false,Loss)
  DTEST(damping,74,Loss)
  DTEST(damping,116,Loss)
  DTEST(capMN,6599,Loss)
  DTEST(capMN,7401,Loss)
  DTEST(bothOnPads,false,Contact)
  DTEST(preloadMN,999,Contact)
  DTEST(damperEquiv,-1,Maintenance)
  DTEST(damperEquiv,30000,Maintenance)
  DTEST(restMarkNm,8000,Maintenance)
  DTEST(restMarkNm,-1,Maintenance)
  DTEST(idleUm,221,Tension)
  DTEST(gripMN,5001,Tension)
  DTEST(residualUJ,1001,Energy)
  DTEST(residualUJ,-1,Energy)
  DTEST(secondShoulder,true,Contention)
  DTEST(gateSpeed,200001,Speed)
  DTEST(gateTravel,751,Speed)
  #undef DTEST
  FrameD edge=p;wrist(edge);
  edge.base.movingMg=1780;edge.base.releaseUs=9700;edge.base.lashUm=69;
  edge.damperEquiv=29999;edge.restMarkNm=7999;edge.capMN=7400;
  check("D_AT_BOUNDARY",inspectD(edge),ReviewD::OK,true);
  FrameD turn=p;turn.base.turn=turn.base.arm=true;turn.base.shoulderMilliDeg=350;
  turn.bothOnPads=false;turn.preloadMN=0;
  check("D_TURN",inspectD(turn),ReviewD::OK,true);
  turn.base.retracted=false;
  check("D_TURN_EXTENDED",inspectD(turn),ReviewD::Baseline,true);
  return !fails;
}
}
