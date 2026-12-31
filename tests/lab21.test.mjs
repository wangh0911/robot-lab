import { test } from "node:test";
import assert from "node:assert/strict";
import { chassis21, profile21, transmission } from "../web/profile21.mjs";
import d from "../web/sim21/data.mjs";
import b from "../web/sim21/balance.mjs";
import cad from "../web/sim21/cad.mjs";
import f from "../web/sim21/frame.mjs";
import air from "../web/sim21/air.mjs";
import { trial } from "../web/rig16.mjs";
test("D21 零件重心与几何复核", () => {
  assert.ok(b.made < 8 && b.total[0] > 12 && b.total[0] * 1.05 + 0.3 < 14);
  assert.equal(cad.instances.length, 234);
  assert.ok(
    !cad.hits.length &&
      d.sweep.length === 123 &&
      d.sweep.slice(1).every((r) => +r[8] === 0),
  );
  assert.ok(
    d.harness.slice(1).every((r) => +r[6] > 0) &&
      d.ligament.slice(1).every((r) => +r[3] > 0),
  );
  assert.equal(cad.parts.G08.holes.at(-1)[3], 30);
  assert.ok(Math.abs(b.fixed[0] + 2 * b.arm[0] - profile21.mass) < 1e-6);
});
test("D21 扭矩约束和负载边界", () => {
  const worst = (g) =>
    Math.max(
      ...Array.from({ length: 66 }, (_, i) => transmission(i, 0, g).required),
    );
  assert.ok(
    worst(250) < 0.88 &&
      worst(350) > 0.88 &&
      transmission(0, 0.218, 250, 0.2).clamp > 5,
  );
  assert.ok(trial("slope", { grade: 5 }, chassis21).pass);
  assert.equal(trial("slope", { grade: -20 }, chassis21).trip, "超速中止");
  assert.equal(d.road.length, 100);
});
test("D21 整机有限元与三维热网络守恒", () => {
  assert.equal(f.cases.length, 6);
  assert.ok(
    f.cases.every(
      (q) => q.residual < 1e-5 && q.minRy > 0 && q.peak > 0 && q.maxu > 0,
    ),
  );
  assert.equal(air.length, 20);
  assert.ok(d.thermal.slice(1).every((r) => Math.abs(+r[10]) < 1e-5));
  assert.ok(
    air.find((q) => q.row[3] === 6 && q.row[1] === 35 && q.row[11]).row[9] < 80,
  );
});
test("D21 授权导航、配送记录及预算加总", () => {
  assert.equal(d.D21导航.length, 5);
  assert.ok(d.D21导航.slice(1).every((q) => +q[4] === 0 && +q[2] < 10));
  const rows = d.D21配送汇总.slice(1);
  assert.equal(
    rows.filter(
      (r) => r[14].startsWith("配送完成") && +r[13] < 5 && +r[12] === 0,
    ).length,
    10,
  );
  assert.match(rows.at(-1)[14], /未找到/);
  for (const i of [1, 2])
    assert.equal(
      d.sums.reduce((s, r) => s + r[i], 0),
      d.budget.slice(1).reduce((s, r) => s + +r[3] * r[3 + i], 0),
    );
});
test("D21 速度敏感性与预算边界", () => {
  assert.equal(d.steps.length, 127);
  for (const v of [0.15, 0.24]) {
    const rows = d.steps.slice(1).filter((r) => +r[2] === v && +r[3] === 20);
    assert.equal(rows.length, 6);
    assert.ok(rows.every((r) => (r[4] === "通过") === (v === 0.24)));
  }
  assert.equal(d.road.filter((r) => r[2] === "触发保护").length, 6);
  const total = d.sums.reduce((s, r) => s + r[1], 0);
  assert.ok(total * 1.08 <= 5000 && total * 1.1 > 5000);
});
test("D21 GPIO 通道唯一、固件保护及压降风险可见", () => {
  const pins = d.pins.slice(1).flatMap((r) => r[0].split("/").map(Number));
  assert.equal(pins.length, new Set(pins).size);
  assert.ok(
    !pins.some((k) => [0, 3, 19, 20, 35, 36, 37, 38, 45, 46].includes(k)),
  );
  assert.deepEqual(
    d.channels.slice(1).map((r) => +r[4]),
    [4, 5, 6, 7, 15, 16, 17, 18],
  );
  assert.equal(d.loom.length, 19);
  assert.ok(
    d.firmware.length === 29 &&
      d.firmware.slice(1).every((r) => r[1] === "PASS"),
  );
  assert.ok(
    d.drop.length === 28 && d.drop.some((r) => r.at(-1) === "欠压停机"),
  );
});
test("D21 驱动端子和闭环搬运循环", () => {
  for (let n = 1; n <= 4; n++) {
    const a = d.netlist
      .slice(1)
      .flatMap((r) => r.slice(1, 3))
      .filter((x) => x.startsWith("D" + n + ".p"));
    assert.equal(new Set(a).size, 13);
    assert.equal(a.length, 13);
  }
  assert.equal(new Set(d.cycle.slice(1).map((r) => r[0])).size, 10);
  assert.ok(d.cycle.slice(1).every((r) => r[8] === "0"));
  assert.ok(
    d.cycle.some(
      (r) => r[0] === "carry" && +r[2] === 32 && +r[3] === 32 && +r[7] === 50,
    ),
  );
  assert.ok(+d.cycle.at(-1)[5] <= 1 && +d.cycle.at(-1)[6] >= 127);
});
