import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import d from "../web/sim23/data.mjs";
import { chassis23, profile23 } from "../web/profile23.mjs";
import { trial } from "../web/rig16.mjs";
import { fitGrip } from "../web/delivery.mjs";
import cad from "../web/sim23/cad.mjs";
const data = (k) => d[k].slice(1);
test("D23 acceptance rejects bad geometry, accepts both orthogonal axes", () => {
  const p = { w: 0.104, d: 0.068, h: 0.048 },
    hit = { key: "盒", dx: 0.06944, dy: 0.10534, peak: 0.04812 };
  assert.equal(fitGrip(hit, p, 0), null);
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const front = Math.abs(Math.cos(a)) > 0.9;
    assert.equal(fitGrip(hit, p, a, true).width, front ? p.w : p.d);
    assert.equal(
      fitGrip({ ...hit, dx: 0.105, dy: 0.068 }, p, a, true).width,
      front ? p.d : p.w,
    );
  }
  for (const patch of [
    { key: "杯" },
    { dx: 0.088 },
    { peak: 0.065 },
    { dy: NaN },
    { dy: 0.087 },
  ]) {
    assert.equal(fitGrip({ ...hit, ...patch }, p, 0, true), null);
  }
});
test("D23 recurrence and end-to-end regression", () => {
  for (const mode of [0, 2]) {
    const before = data("runbaseline" + mode),
      after = data("runfinal" + mode);
    assert.match(before.at(-1)[10], /尺寸/);
    assert.equal(before.length, mode ? 3 : 6);
    assert.equal(after.length, 8);
    assert.ok(
      after.every(
        (r) => r[10].includes("配送完成") && !+r[7] && +r[9] > 0 && +r[8] <= 20,
      ),
    );
    assert.ok(after.some((r) => r[11] === "Y"));
  }
  assert.ok(data("runfinal0").some((r) => +r[6] > 0));
  assert.match(data("exit-before").at(-1)[10], /搜索结束/);
});
test("D23 650 mm assembly and mass", () => {
  assert.ok(
    Math.abs(profile23.mass - d.mass[0]) < 1e-8 && profile23.mass < 12.5,
  );
  assert.equal(cad.hits.length, 0);
  assert.equal(cad.instances.length, data("weights").length - 3);
  assert.equal(data("sweep").length, 122);
  assert.ok(data("sweep").every((r) => +r[8] === 0));
  assert.ok(data("harness").every((r) => +r[6] > 0 && !r[8]));
  assert.ok(data("FE").every((r) => +r[4] < 1e-5));
  assert.ok(
    cad.instances.some((e) => e.id === "B02") &&
      cad.instances.some((e) => e.id === "E06"),
  );
});
test("D23 Rapier step and negative controls", () => {
  for (const step of [25, 30])
    for (const limit of [0.6, 0.88]) {
      const a = trial(
        "step",
        { step, speed: 0.2, grams: 150 },
        { ...chassis23, limit },
      );
      assert.equal(a.pass, limit === 0.88);
      assert.ok(a.maxCurrent <= 1.95 + 0.0001);
    }
  assert.equal(
    trial(
      "step",
      { step: 30, speed: 0.2, grams: 150 },
      { ...chassis23, plateHull: null },
    ).pass,
    false,
  );
});
test("D23 brake margin and negative cases", () => {
  const q = data("brake").filter(
    (r) =>
      +r[0] === 150 && +r[3] === 25 && +r[4] === 5 && +r[5] === 0.85 && !+r[6],
  );
  assert.equal(q.length, 35);
  assert.ok(q.filter((r) => +r[2] > 0).every((r) => r.at(-1) === "预算内"));
  assert.ok(q.some((r) => +r[2] === 0 && +r[10] > 10));
  assert.ok(data("gate").some((r) => r[1] === "待验证"));
});
test("D23 fatigue, wear, flex sensitivity", () => {
  for (const [name, col] of [
    ["wear", 8],
    ["fatigue", 6],
    ["flex", 9],
  ]) {
    const a = data(name),
      b = a.find((r) => +r[1] === 10000);
    assert.ok(
      a.some(
        (q) =>
          q[0] === b[0] &&
          q[2] === b[2] &&
          +q[1] === 200000 &&
          +q[col] > +b[col],
      ),
    );
  }
  const z = data("flex").filter((q) => +q[1] === 100000);
  assert.ok(z.filter((q) => +q[4] === 15).every((q) => +q[9] < 0.5));
  assert.ok(z.some((q) => +q[4] === 4 && +q[9] > 1));
});
test("D23 cross-probe two boards, preserve electrical red flags", () => {
  for (const k of ["pcb", "power"]) {
    const q = d[k + "Check"],
      pins = data(k + "Pins");
    assert.equal(q.shorts + q.opens, 0);
    assert.equal(q.pads, pins.length);
    for (const [ref, n, func, net] of pins)
      assert.equal(
        d[k].pads.find((p) => p.ref === ref && p.pin === +n)?.net,
        net,
      );
  }
  assert.ok(data("faults").some((r) => r.at(-1) === "越界"));
});
test("D23 frozen manifest hashes", () => {
  const list = readFileSync("docs/SIM23/manifest.csv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1);
  assert.ok(list.length > 140);
  for (const row of list) {
    const [file, size, hash] = row.split(","),
      buf = readFileSync(file);
    assert.equal(+size, buf.length, file);
    assert.equal(createHash("sha256").update(buf).digest("hex"), hash, file);
  }
});
