import { Courier } from "../../web/courier24.mjs";
import {profile24} from "../../web/profile24.mjs";
import {profileD24} from "../../web/profileD24.mjs";
const damped=process.env.SIM24_DAMPER==='1',design=damped?profileD24:profile24;
import sample from "../../web/example13.mjs";
import { writeFileSync, appendFileSync } from "node:fs";
import { auditPose } from "../../web/design15.mjs";
// Also check the two CAD-specific rectangles of the 188 mm gripper bridge.
// D23 and D24 have the same bridge envelope, D24 adds the wider fallback test.
const bridgeAudit=r=>({truth:r.truth,chassis:{...r.chassis,id:"D23"},arms:r.arms,base:r.base,jobs:r.jobs});
const mode = +process.argv[2] || 0,
  path = damped ? "docs/SIM24/BR/damper/routes/" : "docs/SIM24/";
const route = [
  ["杯子送到书房", "盒子送到客厅", "杯子送到厨房", "盒子送到卧室"],
  ["杯子送到卧室", "杯子送到厨房"],
  ["盒子送到客厅", "盒子送到书房"],
  ["杯子送到书房", "杯子送到客厅"],
][mode];
const count = Number(process.argv[3]||8), stress = count!==8;
if(!Number.isInteger(count)||count<1||count>200||!route)throw Error("Invalid route/count")
const h = new Courier(sample, "日常", undefined, {
    ...design,
    oriented: true,
    id: "D24",
  }),
  j = h.job,
  r = h.r;
const mark=process.argv[4]||'demo'
if(!/^[a-z][a-z0-9]{1,14}$/.test(mark))throw Error("tag")
const suffix =
    (mark==='legacy' ? (stress ? "stress"+count+"_" : "guarded") : mark+count+"_") + mode + ".csv",
  task = path + "run" + suffix,
  log = path + "telemetry" + suffix;
writeFileSync(
  task,
  "\ufeff单号,指令,累计秒,用时秒,行程m,图像帧,礼让,接触,落点mm,间距mm,结果,长轴,DXmm,DYmm,夹宽mm,实测偏角deg,补偿deg,实测长mm,实测宽mm,填充率\n",
);
writeFileSync(
  log,
  "\ufefft,order,dt,m,rad,armDeg,wristMm,gapMm,holdingSec,yieldSec,phase,x,y,leftM,rightM,kineticLostJ,releaseS,peakW,peakBeltMps,captureKg,gapMinMm,tilt,pan\n",
);
const angle=Number(process.argv[5]||0)
if(angle){
 const target=j.items.find(t=>t.key==='盒'),a=angle*Math.PI/360
 target.body.setRotation({x:0,y:Math.sin(a),z:0,w:Math.cos(a)},true)
}
// Ground arcs determine kinetic energy. Roll is a legacy SIM15 display angle normalised to 65 mm.
let prevRoll=[...r.physics.roll], previousKE=0
let t = 0;
const pose = () => [
  r.truth.x,
  r.truth.y,
  r.truth.a,
  ...r.arms.flatMap((a) => [a.angle, a.slide * 1000, a.gap * 62]),
];
try {
  for (let n = 1; n <= count && t < count*280; n++) {
    const order = "授权把" + route[(n - 1) % route.length],
      start = t;
    j.fit23 = null;
    h.command(order, mode === 0 || mode === 3);
    let gap = Infinity,
      prev = pose(),
      total = 0,
      acc = Array(8).fill(0),
      stat=[0,0,0,0,0,0,0,Infinity],
      lines = [];
    for (let i = 1; h.busy && i <= 14000; i++) {
      h.step();
      t += 0.02;
      const a = pose(),
        diff = a.map((v, k) => Math.abs(v - prev[k]));
      const ang = Math.abs(Math.atan2(Math.sin(diff[2]), Math.cos(diff[2])));
      const d = Math.hypot(diff[0], diff[1]);
      total += d;
      const inc = [
        0.02,
        d,
        ang,
        diff[3] + diff[6],
        diff[4] + diff[7],
        diff[5] + diff[8],
        j.target?.held ? 0.02 : 0,
        r.yielding ? 0.02 : 0,
      ];
      for (let k = 0; k < 8; k++) acc[k] += inc[k];
      prev = a;
      const clear=Math.min(auditPose(r,h.actor),auditPose(bridgeAudit(r),h.actor),
        damped?auditPose({...r,arms:[],chassis:{halfWidth:.258,halfLength:.319}},h.actor):Infinity)
      gap = Math.min(gap, clear)
      const k=r.chassis.mass+(j.target?.held?j.target.shape.mass:0)
      const KE=.5*k*((d/.02)**2+(.52**2+(damped?.514:.46)**2)/12*(ang/.02)**2)
      const lost=Math.max(0,previousKE-KE)
      previousKE=KE
      for(let l=0;l<2;l++){
        const dist=.065*Math.abs(r.physics.roll[l]-prevRoll[l])
        prevRoll[l]=r.physics.roll[l];stat[l]+=dist;stat[5]=Math.max(stat[5],dist/.02)
      }
      stat[2]+=lost
      stat[3]+=r.armGuard.stages.filter(m=>m===7||m===5).length*.02
      stat[4]=Math.max(stat[4],lost/.02)
      if(j.target?.held)stat[6]=j.target.shape.mass
      stat[7]=Math.min(stat[7],clear*1000)
      if(!stat.every(Number.isFinite))throw Error('invalid duty input')
      if (i % 50 === 0 || !h.busy) {
        lines.push(
          [
            t.toFixed(2),
            n,
            ...acc.map((v) => +v.toFixed(6)),
            j.step,
            a[0].toFixed(4),
            a[1].toFixed(4),
            ...stat.map(x=>+x.toFixed(6)),+r.tilt.toFixed(3),+r.pan.toFixed(3),
          ].join(","),
        );
        acc.fill(0);stat.fill(0);stat[7]=Infinity;
      }
    }
    appendFileSync(log, lines.join("\n") + "\n");
    const row = [
      n,
      order,
      t.toFixed(2),
      (t - start).toFixed(2),
      total.toFixed(3),
      j.frames,
      h.tracker.count,
      h.contacts + r.physics.collisions,
      j.success ? j.error.toFixed(3) : "",
      (gap * 1000).toFixed(2),
      t > start ? j.phase : h.messages[0].msg,
      ...(j.fit23
        ? [
            j.fit23.turned ? "Y" : "X",
            ...["dx", "dy", "width"].map((a) => (j.fit23[a] * 1000).toFixed(2)),
          ]
        : ["", "", "", ""]),
      ...(j.fit23?.major?[j.fit23.skew,j.fit23.comp,j.fit23.major*1000,j.fit23.minor*1000,j.fit23.fill].map(a=>a.toFixed(5)):["","","","",""]),
    ].join(",");
    console.log(row);if(!j.success)console.error(j.rejected24||j.seen||"no hit");
    appendFileSync(task, row + "\n");
    if (
      !j.success ||
      j.paused ||
      h.busy ||
      h.contacts + r.physics.collisions ||
      gap < 0 ||
      t === start ||
      j.error > 20 ||
      !j.target?.supported ||
      j.target.held
    )
      break;
  }
} finally {
  h.dispose();
}
