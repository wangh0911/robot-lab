import { trial } from "../../web/rig16.mjs";
import { chassis21 } from "../../web/profile21.mjs";
import { writeFileSync } from "node:fs";
const rows = [["驱动半径mm", "前导轮Z", "导轮Y", "速度m/s", "门槛mm", "结果"]];
for (const r of [50, 55, 60, 65, 70])
  for (const end of [125])
    for (const z of [209])
      for (const y of [54, 56, 58, 60]) {
        const hull = new Float32Array(
          [
            [-165, r + 10, r + 10],
            [end, 30, 30],
            [z, y, 42],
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
        const scores = [];
        for (const speed of [0.15, 0.28])
          for (const step of [15, 20, 25, 30, 35]) {
            const result = trial(
              "step",
              { step, speed, grams: 90 },
              { ...chassis21, hull, radius: r / 1000, front: end / 1000 },
            );
            rows.push([
              r,
              z,
              y,
              speed,
              step,
              result.pass ? "通过" : result.message,
            ]);
            scores.push(result.pass ? step : 0);
          }
        console.log(r, z, y, scores.join("."));
      }
writeFileSync(
  "docs/SIM21/radii.csv",
  "\ufeff" + rows.map((r) => r.join(",")).join("\r\n"),
);
