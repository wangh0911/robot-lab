import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import d from "../web/sim22/data.mjs";
import {
  chassis22 as design,
  profile22 as profile,
} from "../web/profile22.mjs";
import { trial } from "../web/rig16.mjs";
import cad from "../web/sim22/cad.mjs";
const rows = (k) => d[k].slice(1);
test("D22 weight and STEP angular sweep", () => {
  assert.ok(
    Math.abs(profile.mass - d.mass[0]) < 1e-6 && profile.mass + 0.3 < 14,
  );
  assert.ok(cad.hits.length === 0 && cad.instances.length === 234);
  assert.ok(rows("FE").every((r) => +r[4] < 1e-5));
  assert.ok(rows("harness").every((r) => +r[6] > 0));
  assert.ok(cad.parts.P03.holes[4][0] === 80);
});
test("D22 rerun Rapier with payload at 0.15 m/s", () => {
  for (const step of [15, 20, 25])
    assert.equal(
      trial("step", { step, speed: 0.15, grams: 150 }, design).pass,
      step <= 20,
    );
  assert.equal(rows("track").length, 216);
  assert.equal(
    rows("track").filter(
      (r) => r[0] === "D22" && r[4] === "20" && r[5] === "通过",
    ).length,
    11,
  );
});
test("D22 fail-closed brake sensitivity and thermal faults", () => {
  const base = rows("brake").filter(
    (r) => r[0] === "150" && r[3] === "12" && r[4] === "4",
  );
  assert.equal(base.length, 15);
  assert.ok(base.every((r) => r[10] === "预算内"));
  assert.ok(rows("brake").some((r) => r[10] === "夹持不足"));
  assert.ok(rows("thermal").every((r) => Math.abs(+r[10]) < 1e-5));
  assert.ok(rows("faults").some((r) => r[0] === "风量误报" && r[5] === "锁停"));
});
test("D22 plug pin map and CAM counts", () => {
  const file = (k) =>
    readFileSync(new URL("../docs/SIM22/pcb/" + k, import.meta.url), "utf8");
  assert.ok(
    d.check.clearance >= 0.18 &&
      d.check.opens + d.check.shorts + d.check.overlap === 0,
  );
  assert.equal(rows("plug").length, 81);
  for (const [id, , pin, net] of rows("plug"))
    assert.equal(
      d.pcb.pads.find((p) => p.ref === id && p.pin === +pin).net,
      net,
    );
  const brd = file("XL22.kicad_pcb");
  assert.equal(brd.match(/\(segment\(/g).length, d.pcb.tracks.length);
  assert.equal(brd.match(/\(via\(/g).length, d.pcb.vias.length);
  for (const layer of ["GTL", "GBL"])
    assert.equal(
      file("XL22." + layer).match(/D03\*/g).length,
      d.check.pads + d.check.vias,
    );
  assert.equal(
    file("XL22-PTH.drl").match(/^X/gm).length,
    d.check.pads + d.check.vias,
  );
});
test("D22 full runs retain failed size gates, no synthetic successes", () => {
  assert.equal(rows("orders").length, 41);
  assert.equal(
    rows("orders").filter((r) => r[10].startsWith("配送完成")).length,
    39,
  );
  assert.ok(rows("orders").every((r) => +r[7] === 0));
  assert.equal(rows("usage").length, 41);
  assert.equal(rows("review").length, 3);
  assert.ok(rows("review").at(-1)[10].includes("不可达"));
});
test("D22 reserve, ageing and costs", () => {
  const r = rows("energy");
  assert.ok(+r[0][5] > +r[1][5] && +r[0][8] < 48.05);
  assert.equal(+r.at(-1)[7], 4);
  assert.equal(
    rows("budget").reduce((a, r) => a + Number(r[5]), 0),
    4571,
  );
});
