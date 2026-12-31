#pragma once
#include "checkD.h"
// No physical outputs. These inputs remain unqualified unless a test case
// explicitly populates them. All tolerance limits include measurement error.
namespace xl24 {
enum class Review6 : uint8_t { OK, Legacy, Proof, ReturnSpeed, Play, Anchor, Timing, Gear, Stall, Timeout };
struct Frame6 {
  FrameD d;
  bool slackProof=false, anchorProof=false, earlyProof=false, brakeProof=false, returnProof=false;
  int stiffnessNm=8000, dissipationNsM=18, firstUs=610, lastUs=10420, meshUm=48;
  int travelUm=0, stallMs=0, activeMs=0, missionMs=0;
};
inline Review6 inspect6(const Frame6 &q){
  if(inspectD(q.d)!=ReviewD::OK)return Review6::Legacy;
  if(!q.slackProof||!q.anchorProof||!q.earlyProof||!q.brakeProof||!q.returnProof)return Review6::Proof;
  if(q.d.base.wristUmSec< -6000)return Review6::ReturnSpeed;
  if(q.d.idleUm>140)return Review6::Play;
  if(q.stiffnessNm<7000||q.stiffnessNm>9000||q.dissipationNsM<12||q.dissipationNsM>24)return Review6::Anchor;
  if(q.firstUs<550||q.lastUs>10613||q.firstUs>q.lastUs)return Review6::Timing;
  if(q.meshUm<25||q.meshUm>60)return Review6::Gear;
  if(q.stallMs<0||q.stallMs>=1000||q.activeMs<0||q.activeMs>40000)return Review6::Stall;
  // Credit only net measured progress, not an open-loop movement request.
  // The reference is 16.755 mm/s rounded down, so credit rounds down too.
  if(q.travelUm<0||q.travelUm>436000||q.missionMs<0)return Review6::Timeout;
  const int earned=int(int64_t(q.travelUm)*10755/(6*16755));
  if(q.missionMs>260000+earned||q.missionMs>307000)return Review6::Timeout;
  return Review6::OK;
}
struct Watch6 {
  WatchD inner;
  Review6 why=Review6::Proof;
  Action sample(uint32_t now,const Frame6& q){
    const Review6 code=inspect6(q);
    FrameD f=q.d;
    if(code!=Review6::OK){ f.base.feedback=false;why=code; }
    Action result=inner.sample(now,f);
    if(code==Review6::OK && inner.inner.cause==Fault::OK)why=Review6::OK;
    return result;
  }
};
inline bool test6(Report add){
  Frame6 p;
  int failures=0;
  auto log=[&](const char* label,Review6 x,Review6 y,bool state=true){
    if(x!=y||!state)++failures;
    add(label,int(x),int(y),x==y&&state);
  };
  log("R6_COLD",inspect6(p),Review6::Legacy);
  auto& d=p.d;
  d.base.releaseUs=9400;d.signedTrial=d.axisOK=d.leverOK=d.gripOK=true;
  d.dampingOK=d.captureOK=d.bothOnPads=d.branchA=d.branchB=d.supplyA=d.supplyB=true;
  d.separateReturns=d.fourReadings=d.liveContinuity=true;
  d.aPlus=d.aMinus=12064;d.bPlus=d.bMinus=12421;
  log("R6_NO_REPORT",inspect6(p),Review6::Proof);
  p.slackProof=p.anchorProof=p.earlyProof=p.brakeProof=p.returnProof=true;
  log("R6_NORMAL",inspect6(p),Review6::OK);
  auto request=[](Frame6& v){auto& f=v.d.base;f.left=f.arm=f.retract=true;f.seated=f.retracted=false;};
  auto trial=[&](const char* label,Frame6 f,Review6 want){
    Watch6 m;Frame6 go=p;request(go);request(f);
    Frame6 clear=p;clear.d.base.ack=true;
    bool ok=m.sample(1000,go)==Action::None;
    ok=ok&&m.sample(2000,clear)==Action::None&&m.sample(3000,go)==Action::LeftDrum;
    ok=ok&&m.sample(4000,f)==Action::None;
    Review6 seen=m.why;
    ok=ok&&m.sample(5000,go)==Action::None&&m.sample(6000,clear)==Action::None;
    ok=ok&&m.sample(7000,p)==Action::None&&m.sample(8000,go)==Action::LeftDrum;
    log(label,seen,want,ok);
  };
  #define RTEST(member,value,why) {Frame6 q=p;q.member=value;trial("R6_" #member "=" #value,q,Review6::why);}
  RTEST(d.base.estop,true,Legacy)
  RTEST(d.aMinus,12065,Legacy)
  RTEST(d.damperEquiv,30000,Legacy)
  RTEST(d.base.releaseUs,9701,Legacy)
  RTEST(d.base.wristUmSec,16757,Legacy)
  RTEST(d.base.wristUmSec,-6001,ReturnSpeed)
  RTEST(slackProof,false,Proof)
  RTEST(anchorProof,false,Proof)
  RTEST(earlyProof,false,Proof)
  RTEST(brakeProof,false,Proof)
  RTEST(returnProof,false,Proof)
  RTEST(d.idleUm,-1,Legacy)
  RTEST(d.idleUm,141,Play)
  RTEST(stiffnessNm,6999,Anchor)
  RTEST(stiffnessNm,9001,Anchor)
  RTEST(dissipationNsM,11,Anchor)
  RTEST(dissipationNsM,25,Anchor)
  RTEST(firstUs,549,Timing)
  RTEST(firstUs,10500,Timing)
  RTEST(lastUs,10614,Timing)
  RTEST(meshUm,24,Gear)
  RTEST(meshUm,61,Gear)
  RTEST(stallMs,-1,Stall)
  RTEST(stallMs,1000,Stall)
  RTEST(activeMs,40001,Stall)
  RTEST(activeMs,-1,Stall)
  RTEST(travelUm,-1,Timeout)
  RTEST(travelUm,436001,Timeout)
  RTEST(missionMs,-1,Timeout)
  RTEST(missionMs,260001,Timeout)
  #undef RTEST
  Frame6 u=p;
  u.travelUm=436000;u.missionMs=306640;u.stallMs=999;u.activeMs=40000;
  u.d.idleUm=140;u.d.base.wristUmSec=-6000;u.firstUs=550;u.lastUs=10613;
  u.meshUm=25;u.stiffnessNm=7000;u.dissipationNsM=12;
  log("R6_LOW_LIMITS",inspect6(u),Review6::OK);
  u.meshUm=60;u.stiffnessNm=9000;u.dissipationNsM=24;u.d.base.wristUmSec=16756;
  log("R6_HIGH_LIMITS",inspect6(u),Review6::OK);
  u.missionMs=306650;trial("R6_EXHAUST",u,Review6::Timeout);
  u.missionMs=307001;trial("R6_MAX",u,Review6::Timeout);
  u.missionMs=277240;u.travelUm=378000;log("R6_CUP_REPLAY",inspect6(u),Review6::OK);
  return failures==0;
}
}
