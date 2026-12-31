import { trial } from "../../web/rig16.mjs";
import { chassis22 as d } from "../../web/profile22.mjs";
import { chassis21 } from "../../web/profile21.mjs";
import { writeFileSync } from "node:fs";
const save = (n, rows) =>
  writeFileSync(
    "docs/SIM22/" + n + ".csv",
    "\ufeff" + rows.map((r) => r.join(",")).join("\n"),
  );
function geometry(end, z, y, r = 42) {
  const hull = new Float32Array(
    [
      [-165, 65, 65],
      [end, 30, 30],
      [z, y, r],
    ].flatMap(([z, y, r]) =>
      [-1, 1].flatMap((sign) =>
        Array.from({ length: 48 }, (_, i) => [
          sign * 0.036,
          (y - r * Math.cos((i * Math.PI) / 24)) / 1000,
          (z + r * Math.sin((i * Math.PI) / 24)) / 1000,
        ]).flat(),
      ),
    ),
  );
  return { ...d, hull, front: end / 1000 };
}
const rows = [
  ["末轮Z", "导轮Z", "导轮Y", "外半径", "速度", "门槛", "结果", "余量mm"],
];
if (process.argv.includes("--scan")) {
  const ranks = [];
  for (const end of [95, 105, 115, 125])
    for (const z of [201, 209, 217])
      for (const y of [53, 57, 61, 65, 69, 73])
        for (const r of [38, 42]) {
          if (Math.hypot(z - end, y - 30) < r + 30 + 3 || end < 96) continue;
          let score = 0;
          for (const speed of [0.15, 0.24])
            for (const step of [15, 20, 25, 30]) {
              const a = trial(
                "step",
                { step, speed, grams: 150 },
                geometry(end, z, y, r),
              );
              if (a.pass) score += step <= 20 ? 5 : 1;
              rows.push([
                end,
                z,
                y,
                r,
                speed,
                step,
                a.pass ? "通过" : a.message,
                a.minGap.toFixed(2),
              ]);
            }
          ranks.push([score, end, z, y, r]);
        }
  save("search", rows);
  console.log(ranks.sort((a, b) => b[0] - a[0]).slice(0, 14));
  process.exit(0);
}
const variant =
  process.argv.length > 2 ? geometry(...process.argv.slice(2).map(Number)) : d;
const detail = [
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
for (const [key, m] of [
  ["D21", chassis21],
  ["D22原轮位", geometry(125, 209, 58, 42)],
  ["D22", variant],
])
  for (const grams of [0, 150])
    for (const speed of [0.15, 0.2, 0.24])
      for (const limit of [0.6, 0.88])
        for (const step of [10, 15, 20, 25, 30, 35]) {
          const a = trial("step", { step, speed, grams }, { ...m, limit });
          detail.push([
            key,
            grams,
            speed,
            limit,
            step,
            a.pass ? "通过" : a.message,
            +a.seconds.toFixed(3),
            +a.minGap.toFixed(2),
            +a.maxCurrent.toFixed(2),
          ]);
        }
save("track", detail);
