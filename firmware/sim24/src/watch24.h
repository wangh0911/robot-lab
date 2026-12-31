#pragma once
#include <stdint.h>
// Independent software model only. The state value is not a GPIO or driver command.
namespace xl24 {
enum class Fault : uint8_t { OK, Boot, Emergency, Power, Feedback, Latency, Thermal, Hold, Stroke, Cartridge, Timing, Current, Conflict, Expired, MissingAck };
enum class Action : uint8_t { None, Shoulder, LeftDrum, RightDrum };
struct Frame {
  int busMv=12000, cabinDeciC=320, windingDeciC=370, sinkDeciC=310;
  int dragMicroNm=185000, lashUm=50, weightG=150, clearanceUm=15000;
  int movingMg=1680, offsetUm=37, forceMn=2350, widthUm=460, releaseUs=10000;
  // Software inspection bounds, including thermal and reading uncertainty.
  int guideMinUm=18, guideMaxUm=22, faceWearNm=1000, stripGapUm=60;
  int trackWearUm=0, stripWearUm=0, nutWearUm=0, ringWearUm=0, wormWearUm=0;
  bool wearProof=true, trackBonded=true, cleanRings=true;
  int shoulderMilliDeg=0, wristUmSec=0, peakUs=0, ageUs=1000;
  bool estop=false, powered=true, thermal=true, airflow=true, shunt=true, isolator=true;
  bool feedback=true, brake=true, rope=true, cartridge=true, demag=true, current=true;
  bool retract=false, seated=true, brakesSet=true, retracted=true, shoulderAtZero=true;
  bool left=false, right=false, turn=false, arm=false, ack=false;
};
struct Supervisor {
  Fault cause=Fault::Boot;
  Action active=Action::None;
  uint32_t prev=0;
  bool fresh=true, wasArm=false, wasAck=false;
  static Fault inspect(const Frame& f) {
    if(f.estop || !f.isolator) return Fault::Emergency;
    if(!f.powered || f.busMv<10200 || f.busMv>=14800 || !f.shunt) return Fault::Power;
    if(!f.feedback || (f.seated && f.retract)) return Fault::Feedback;
    if(f.ageUs<0 || f.ageUs>2000) return Fault::Latency;
    if(!f.airflow || !f.thermal || f.cabinDeciC>=550 || f.windingDeciC>=700 || f.sinkDeciC>=700) return Fault::Thermal;
    if(!f.rope || !f.brake || f.lashUm<15 || f.lashUm>=70 || f.dragMicroNm<118496 || f.dragMicroNm>255000) return Fault::Hold;
    if(f.weightG<0 || f.weightG>150 || f.clearanceUm<11500 || f.shoulderMilliDeg>1000 || f.shoulderMilliDeg< -1000 || f.wristUmSec>16756 || f.wristUmSec< -16756) return Fault::Stroke;
    if(!f.wearProof || !f.trackBonded || !f.cleanRings ||
       f.trackWearUm<0 || f.trackWearUm>=900 || f.stripWearUm<0 || f.stripWearUm>=18 ||
       f.stripGapUm<0 || f.stripGapUm>=76 || f.nutWearUm<0 || f.nutWearUm>=150 ||
       f.ringWearUm<0 || f.ringWearUm>=24 || f.wormWearUm<0 || f.wormWearUm>=10) return Fault::Hold;
    if(f.guideMinUm<16 || f.guideMaxUm>=24 || f.guideMinUm>f.guideMaxUm ||
       f.faceWearNm<0 || f.faceWearNm>=2000) return Fault::Cartridge;
    if(!f.cartridge || f.movingMg<=0 || f.movingMg>1800 || f.offsetUm>=40 || f.offsetUm<= -40 || f.forceMn<2300 || f.widthUm<450 || f.widthUm>470) return Fault::Cartridge;
    if(f.releaseUs<0 || f.releaseUs>10000 || !f.demag) return Fault::Timing;
    if(!f.current || f.peakUs<0 || f.peakUs>60000) return Fault::Current;
    if(int(f.turn)+int(f.left)+int(f.right)>1 || (f.turn && (!f.retracted || !f.seated)) ||
       ((f.left||f.right) && (!f.brakesSet || !f.shoulderAtZero || !f.retract))) return Fault::Conflict;
    return Fault::OK;
  }
  Action sample(uint32_t now, const Frame& f) {
    const uint32_t dt=now-prev; prev=now;
    const bool badTick=!fresh && (dt==0 || dt>2000);fresh=false;
    const bool edge=f.arm && !wasArm, reset=f.ack && !wasAck; wasArm=f.arm; wasAck=f.ack;
    const Action request=f.turn?Action::Shoulder:f.left?Action::LeftDrum:f.right?Action::RightDrum:Action::None;
    const Fault err=inspect(f);
    if(err!=Fault::OK || badTick){
      if(cause==Fault::OK || cause==Fault::Boot) cause=err!=Fault::OK?err:Fault::Expired;
      return active=Action::None;
    }
    if(f.ack) {
      if(reset && !f.arm && request==Action::None && f.seated && f.brakesSet && !f.shoulderMilliDeg && !f.wristUmSec)
        cause=Fault::OK;
      else if(cause==Fault::OK && (f.arm || request!=Action::None)) cause=Fault::MissingAck;
      return active=Action::None;
    }
    if(cause!=Fault::OK || request==Action::None || !f.arm) return active=Action::None;
    if(active!=Action::None && active!=request){cause=Fault::Conflict;return active=Action::None;}
    if(active==Action::None && !edge){cause=Fault::MissingAck;return Action::None;}
    return active=request;
  }
};
}
