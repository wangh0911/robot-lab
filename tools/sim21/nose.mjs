import { trial } from "../../web/rig16.mjs";
import { chassis21 } from "../../web/profile21.mjs";
import { writeFileSync } from "node:fs";
const rows = [["末支重轮Z", "前导轮Z", "导轮Y", "速度m/s", "门槛mm", "结果"]];
for (const end of [150, 125, 110])
  for (const z of [204, 209])
    for (const y of [52, 56, 60, 65, 70, 80]) {
      const hull = new Float32Array(
        [
          [-165, 80, 80],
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
            { ...chassis21, hull, front: end / 1000 },
          );
          rows.push([
            end,
            z,
            y,
            speed,
            step,
            result.pass ? "通过" : result.message,
          ]);
          scores.push(result.pass ? step : 0);
        }
      console.log(end, z, y, scores.join("."));
    }
writeFileSync(
  "docs/SIM21/geometry.csv",
  "\ufeff" + rows.map((r) => r.join(",")).join("\r\n"),
);
