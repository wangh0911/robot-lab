import { Courier } from "../../web/courier14.mjs";
import { auditPose } from "../../web/design15.mjs";
import sample from "../../web/example13.mjs";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { point } from "../../web/delivery.mjs";
import { dist } from "../../web/sim.mjs";
import { profile21 as profile } from "../../web/profile21.mjs";
import { House, rooms } from "../../web/house13.mjs";
import { mkdirSync } from "node:fs";
mkdirSync(new URL("../../docs/SIM21/", import.meta.url), { recursive: true });

const batch = process.argv.find((x) => x.startsWith("--batch="))?.slice(8);
const audit = true;
const rows = [
  [
    "布局",
    "口令",
    "扫描房间顺序",
    "识别房间",
    "图像帧",
    "近距置信度_pct",
    "夹持侧",
    "提升中心高度_mm",
    "用时_s",
    "礼让次数",
    "绕行次数",
    "最小人车中心距_m",
    "碰撞",
    "落点偏差_mm",
    "结果",
    ...(audit ? ["水平分离下界_mm"] : []),
  ],
];
const save = (name, s) =>
  writeFileSync(
    new URL("../../docs/SIM21/" + profile.id + name + ".csv", import.meta.url),
    "\ufeff" + s,
  );
const trials = [
  ["日常", "杯子送到书房", "盒子送到客厅", "杯子送到厨房"],
  ["日常", "盒子送到客厅"],
  ["日常", "杯子送到卧室"],
  ["日常", "盒子送到厨房"],
  ["换位", "盒子送到卧室"],
  ["换位", "杯子送到厨房"],
  ["卧室", "杯子送到客厅"],
  ["卧室", "盒子送到书房"],
  ["缺货", "杯子送到客厅"],
];
if (!process.argv.includes("--nav"))
  for (const [layout, ...orders] of batch
    ? trials.slice(+batch * 3, +batch * 3 + 3)
    : trials) {
    const h = new Courier(sample, layout, undefined, profile),
      j = h.job,
      r = h.r;
    try {
      for (const order of orders) {
        const q = "小砾，授权把" + order;
        h.command(q, true);
        assert.ok(h.busy, h.messages[0].msg);
        let i = 0,
          gap = Infinity;
        while (h.busy && i++ < 14000) {
          h.step();
          if (audit) gap = Math.min(gap, auditPose(r, h.actor));
        }
        console.log(j.phase, h.messages[0].msg);
        const row = [
          layout + (orders.length > 1 ? "连续" : ""),
          q,
          j.history
            .filter((v) => v.step === "scan")
            .map((v) => v.room)
            .join("→"),
          j.found?.room || "",
          j.frames,
          j.confirmed ? (100 * j.confirmed.score).toFixed(2) : "",
          j.lifted ? (j.arm ? "右" : "左") : "",
          (j.height * 1000).toFixed(2),
          (i * 0.02).toFixed(2),
          h.tracker.count,
          h.tracker.detours,
          isFinite(h.min) ? h.min.toFixed(3) : "",
          r.physics.collisions + h.contacts,
          j.success ? j.error.toFixed(3) : "",
          j.phase,
          ...(audit ? [(gap * 1000).toFixed(2)] : []),
        ];
        rows.push(row);
        console.log(row.join(","));
        if (audit) assert.ok(gap > 0, "样机外廓重叠");
        assert.ok(
          !h.busy &&
            !j.busy &&
            !j.paused &&
            r.physics.collisions + h.contacts === 0,
        );
        if (layout === "缺货") {
          assert.ok(
            !j.success && !j.target && !j.lifted && j.checked.length === 4,
          );
          continue;
        }
        assert.ok(
          j.success &&
            j.lifted &&
            j.height > 0.19 &&
            j.target.key === order[0] &&
            j.confirmed.score >= 0.92,
        );
        assert.ok(
          j.target.supported &&
            !j.target.held &&
            dist(point(j.target), j.zone) < 0.02,
        );
        assert.ok(
          j.trace.some((v) => v[6] === 2 && v[7] === 1) &&
            j.trace.some((v) => v[7] && v[9]),
        );
        if (rows.length === 2 && (!batch || batch === "0"))
          save("杯子配送逐帧", h.csv());
      }
    } finally {
      h.dispose();
    }
  }
if (!process.argv.includes("--nav"))
  save(
    "配送汇总" + (batch ?? ""),
    rows.map((row) => row.join(",")).join("\r\n"),
  );

if (batch) process.exit(0);
const navi = ["目的地,用时s,停车误差mm,最小外廓间隙mm,接触次数"];
const h = new House(null, profile);
try {
  h.command("授权全屋建图");
  for (let i = 0; i < 9000 && h.busy; i++) h.step();
  console.log(h.visited, h.messages[0].msg, h.minEnvelope);
  assert.equal(h.visited.length, 4);
  const data = h.save();
  const n = new House(data, profile);
  try {
    for (const name of ["书房", "厨房", "卧室", "客厅"]) {
      n.command("去" + name);
      assert.ok(!n.busy);
      n.minEnvelope = Infinity;
      n.command("授权去" + name, true);
      assert.ok(n.busy);
      let i = 0;
      while (n.busy && i++ < 9000) n.step();
      const error = dist(n.r.truth, rooms[name]) * 1000;
      console.log(
        name,
        error,
        n.minEnvelope,
        n.messages[0].msg,
        n.r.truth,
        n.actor?.x,
        n.actor?.y,
        n.tracker.count,
        n.tracker.detours,
        n.tracker.hold,
        auditPose(n.r),
      );
      assert.ok(
        !n.busy &&
          error < 60 &&
          n.contacts + n.r.physics.collisions === 0 &&
          n.minEnvelope > 0,
      );
      navi.push(
        [
          name,
          (i * 0.02).toFixed(2),
          error.toFixed(2),
          (n.minEnvelope * 1000).toFixed(2),
          n.contacts + n.r.physics.collisions,
        ].join(","),
      );
    }
  } finally {
    n.dispose();
  }
} finally {
  h.dispose();
}
save("导航", navi.join("\r\n"));
