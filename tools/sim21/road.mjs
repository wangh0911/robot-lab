import { trial } from "../../web/rig16.mjs";
import { suite, description } from "../../web/report16.mjs";
import { chassis21, transmission } from "../../web/profile21.mjs";
import { writeFileSync } from "node:fs";
const save = (file, rows) =>
  writeFileSync(
    new URL("../../docs/SIM21/" + file + ".csv", import.meta.url),
    "\ufeff" + rows.map((r) => r.join(",")).join("\r\n"),
  );
const results = [
  [
    "项目",
    "工况",
    "结论",
    "原因",
    "时间s",
    "最高速度m/s",
    "停车距离mm",
    "最小稳定余量mm",
    "峰值电流A",
    "制动初速m/s",
  ],
];
for (const [id, o] of [
  ...suite.filter(([k, p]) => !p.arm),
  ...[1, 2, 3, 4, 6, 7].map((grade) => ["slope", { grade }]),
  ["brake", { grade: 0, speed: 0.24 }],
  ["grip", { grams: 250, force: 5 }],
  ["grip", { grams: 250, force: 5, friction: 0.2 }],
]) {
  const r = trial(
    id,
    { force: 5, ...o, ...(o.fault === "hot" ? { grade: 5 } : {}) },
    chassis21,
  );
  const f = (q, k = 1) => (q == null ? "" : +(q * k).toFixed(4));
  const pass =
    id === "fault"
      ? r.trip
        ? "触发保护"
        : "未触发"
      : r.pass
        ? "通过"
        : "未通过";
  results.push([
    id,
    description(r.p).replace(
      /臂 [0-9.]+ g/,
      "臂 " + r.p.arm.toFixed(1) + " g",
    ) +
      " / " +
      r.p.speed +
      " m/s / " +
      r.p.force +
      " N",
    pass,
    r.message,
    f(r.seconds),
    f(r.peakSpeed),
    f(r.stopDist, 1000),
    f(r.minGap),
    f(r.maxCurrent),
    f(r.brakeSpeed),
  ]);
}
save("road", results);
console.log(results.length - 1);
const arm = [
  [
    "质量g",
    "肩角deg",
    "伸腕mm",
    "摩擦系数",
    "重力矩Nm",
    "助力Nm",
    "电机Nm",
    "单指N",
    "螺杆输入Nm",
    "卷筒Nm",
    "结论",
  ],
];
for (const m of [0, 75, 150, 250, 350, 500])
  for (const mu of [0.2, 0.45])
    for (let a = 0; a <= 65; a++)
      for (const s of a ? [0] : [0, 0.218]) {
        const d = transmission(a, s, m, mu);
        arm.push([
          m,
          a,
          s * 1000,
          mu,
          ...Object.values(d).map((n) => n.toFixed(5)),
          d.required <= 0.88 && d.clamp <= 5 && d.screw < 0.04 && d.drum < 0.04
            ? "预算内"
            : "超预算",
        ]);
      }
save("transmission", arm);

const boundaries = [
  [
    "扭矩上限Nm",
    "质量倍率",
    "指令m/s",
    "门槛mm",
    "结果",
    "时间s",
    "峰值m/s",
    "稳定余量mm",
  ],
];
for (const limit of [0.6, 0.75, 0.88])
  for (const factor of [1, 1.05])
    for (const speed of [0.15, 0.24, 0.28])
      for (const step of [10, 15, 20, 25, 30, 35, 40]) {
        const q = {
          ...chassis21,
          limit,
          fixed: chassis21.fixed * factor,
          sy: chassis21.sy * factor,
          sz: chassis21.sz * factor,
          arm: chassis21.arm * factor,
        };
        const r = trial("step", { speed, step, grams: 0 }, q);
        boundaries.push([
          limit,
          factor,
          speed,
          step,
          r.pass ? "通过" : r.message,
          r.seconds,
          r.peakSpeed.toFixed(3),
          r.minGap.toFixed(2),
        ]);
      }
save("steps", boundaries);
