import { trial } from "../../web/rig16.mjs";
import { chassis22 as d } from "../../web/profile22.mjs";
import { chassis21 } from "../../web/profile21.mjs";
import { writeFileSync } from "node:fs";
const save = (n, rows) =>
  writeFileSync(
    "docs/SIM23/" + n + ".csv",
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
  const plateHull = new Float32Array(
    [
      [-210, -54],
      [93, -54],
      [210, -31],
      [210, 54],
      [-210, 54],
    ].flatMap(([z, y]) =>
      [-1, 1].flatMap((i) => [i * 0.0015, y * 0.001, z * 0.001]),
    ),
  );
  return { ...d, plateHull, crawl: true, hull, front: end / 1000 };
}
const rows = [
  ["末轮Z", "导轮Z", "导轮Y", "外半径", "速度", "门槛", "结果", "余量mm"],
];
if (process.argv.includes("--scan")) {
  const ranks = [];
  for (const end of [85, 95, 105])
    for (const z of [209, 217])
      for (const y of [61, 65, 68, 71, 74, 77])
        for (const r of [42]) {
          if (Math.hypot(z - end, y - 30) < r + 30 + 3) continue;
          let score = 0;
          for (const speed of [0.15, 0.24])
            for (const step of [20, 25, 30, 35]) {
              const a = trial(
                "step",
                { step, speed, grams: 150 },
                geometry(end, z, y, r),
              );
              if (a.pass) score += step <= 20 ? 1 : 2;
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
  save("ramp", rows);
  console.log(ranks.sort((a, b) => b[0] - a[0]).slice(0, 14));
  process.exit(0);
}
