import { Courier } from "../../web/courier14.mjs";
const final = process.argv.includes("--final");
const design = final
  ? (await import("../../web/profile23.mjs")).profile23
  : (await import("../../web/profile22.mjs")).profile22;
import sample from "../../web/example13.mjs";
import { writeFileSync, appendFileSync } from "node:fs";
import { auditPose } from "../../web/design15.mjs";
const mode = +process.argv[2] || 0,
  path = "docs/SIM23/";
const route = [
  ["杯子送到书房", "盒子送到客厅", "杯子送到厨房", "盒子送到卧室"],
  ["杯子送到卧室", "杯子送到厨房"],
  ["盒子送到客厅", "盒子送到书房"],
  ["杯子送到书房", "杯子送到客厅"],
][mode];
const retry = process.argv.includes("--review");
const h = new Courier(sample, "日常", undefined, {
    ...design,
    oriented: true,
    id: "D23",
  }),
  j = h.job,
  r = h.r;
const suffix =
    (final ? "final" : "") + mode + (retry ? "_review" : "") + ".csv",
  task = path + "run" + suffix,
  log = path + "telemetry" + suffix;
writeFileSync(
  task,
  "\ufeff单号,指令,累计秒,用时秒,行程m,图像帧,礼让,接触,落点mm,间距mm,结果,长轴,DXmm,DYmm,夹宽mm\n",
);
writeFileSync(
  log,
  "\ufefft,order,dt,m,rad,armDeg,wristMm,gapMm,holdingSec,yieldSec,phase,x,y\n",
);
let t = 0;
const pose = () => [
  r.truth.x,
  r.truth.y,
  r.truth.a,
  ...r.arms.flatMap((a) => [a.angle, a.slide * 1000, a.gap * 62]),
];
try {
  for (let n = 1; n <= (final ? 8 : mode === 0 ? 8 : 10) && t < 12000; n++) {
    const order = "授权把" + route[(n - 1) % route.length],
      start = t;
    j.fit23 = null;
    h.command(order, mode === 0 || mode === 3);
    let gap = Infinity,
      prev = pose(),
      total = 0,
      acc = Array(8).fill(0),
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
      gap = Math.min(gap, auditPose(r, h.actor));
      if (i % 50 === 0 || !h.busy) {
        lines.push(
          [
            t.toFixed(2),
            n,
            ...acc.map((v) => +v.toFixed(6)),
            j.step,
            a[0].toFixed(4),
            a[1].toFixed(4),
          ].join(","),
        );
        acc.fill(0);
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
    ].join(",");
    console.log(row);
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
