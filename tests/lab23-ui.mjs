import { chromium } from "playwright-core";
import assert from "node:assert/strict";
for (const cpu of [true, false]) {
  const browser = await chromium.launch({
    channel: "chrome",
    args: cpu ? ["--disable-webgl"] : ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1366, height: 945 } });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.stack);
    });
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const url = new URL(
      "lab23.html",
      process.env.LAB_URL || "http://127.0.0.1:8765/",
    );
    await p.goto(url.href);
    const shot = async (n) => {
      if (cpu && process.env.SIM23_SHOTS)
        await p.screenshot({ path: "docs/SIM23/" + n + ".png" });
    };
    await p.locator("canvas").waitFor();
    const get = (s) => p.locator(s).textContent();
    console.log(await get("#badge"));
    assert.match(await get("#badge"), cpu ? /软件/ : /WebGL/);
    await p.fill("#arm", "25");
    await shot("desk");
    for (const opt of ["1", "2", "3", "0"]) {
      await p.selectOption("#part", opt);
      await shot("component" + opt);
    }
    for (const k of [
      "orders",
      "track",
      "pcb",
      "power",
      "brake",
      "fatigue",
      "flex",
      "wear",
      "gate",
    ]) {
      await p.click("[data-tab=" + k + "]");
      await shot(k);
      if (k === "orders") {
        assert.match(await get("#facts"), /8 \/ 8/);
        await p.selectOption("#run", "1");
        assert.match(await get("#facts"), /8 \/ 8/);
        await p.selectOption("#run", "2");
        assert.match(await get("#note"), /尺寸/);
      }
      if (k === "pcb") {
        await p.selectOption("#plug", { label: "A1" });
        assert.equal(await p.locator("#grid tr").count(), 45);
      }
      if (k === "brake") {
        await p.selectOption("#assist", "2");
        assert.match(await get("#facts"), /1 \/ 5/);
      }
      if (k === "track") {
        await p.selectOption("#nm", "1");
        assert.match(await get("#facts"), /受阻/);
      }
      if (k === "power") await p.selectOption("#pow", "2");
      if (k === "flex") await p.selectOption("#rd", "5");
      if (k === "wear") {
        await p.selectOption("#mult", "2");
        await p.selectOption("#detail", "1");
        assert.equal(await p.locator("#grid tr").count(), 4);
      }
      assert.ok((await p.locator("#grid tr").count()) > 1);
      assert.doesNotMatch(await get("#panel"), /NaN|undefined/);
    }
    await p.goto(new URL("home13.html?design=D23", url).href);
    await p.waitForFunction(() =>
      document.getElementById("mechanical")?.href.includes("lab23.html"),
    );
    await p.goto(url.href);
    await p.locator("canvas").waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.click("[data-tab=assembly]");
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.setViewportSize({ width: 1366, height: 945 });
    await p.click("#delivery");
    await p.waitForFunction(
      () =>
        document.getElementById("mechanical")?.textContent.includes("D23") &&
        document.getElementById("state")?.textContent.includes("等待授权"),
    );
    await p.click("#mechanical");
    await p.locator("#arm").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
