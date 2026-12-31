import { trial } from "../../web/rig16.mjs";
import { chassis23 } from "../../web/profile23.mjs";
import { chassis24 as d } from "../../web/profile24.mjs";
import { writeFileSync } from "node:fs";
const rows = [
  [
    "设计",
    "载荷g",
    "速度m/s",
    "扭矩Nm",
    "门槛mm",
    "结果",
    "用时s",
    "余量mm",
    "峰值A",
  ],
];
for (const [name, m] of Object.entries({
  D23: chassis23,
  D24直边: { ...d, plateHull: null },
  D24: d,
})) {
  for (const grams of [0, 150])
    for (const speed of [0.15, 0.2, 0.24])
      for (const limit of [0.6, 0.88])
        for (const step of [15, 20, 25, 30, 35, 40]) {
          const a = trial("step", { step, speed, grams }, { ...m, limit });
          rows.push([
            name,
            grams,
            speed,
            limit,
            step,
            a.pass ? "通过" : a.message,
            a.seconds.toFixed(2),
            a.minGap.toFixed(2),
            a.maxCurrent.toFixed(3),
          ]);
        }
}
writeFileSync(
  "docs/SIM24/track.csv",
  "\ufeff" + rows.map((r) => r.join(",")).join("\n") + "\n",
);
for (const step of [25, 30, 35, 40])
  console.log(
    step,
    rows.filter((r) => r[0] === "D24" && r[4] === step && r[5] === "通过")
      .length,
  );
