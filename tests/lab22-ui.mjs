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
      "lab22.html",
      process.env.LAB_URL || "http://127.0.0.1:8765/",
    );
    await p.goto(url.href);
    const shot = async (n) => {
      if (cpu && process.env.SIM22_SHOTS)
        await p.screenshot({ path: "docs/SIM22/" + n + ".png" });
    };
    await p.locator("canvas").waitFor();
    const get = (s) => p.locator(s).textContent();
    console.log(await get("#badge"));
    assert.match(await get("#badge"), cpu ? /软件/ : /WebGL/);
    await p.fill("#arm", "25");
    await shot("desk");
    for (const k of [
      "pcb",
      "plug",
      "track",
      "brake",
      "heat",
      "energy",
      "orders",
      "cost",
    ]) {
      await p.click("[data-tab=" + k + "]");
      if (k === "pcb") {
        await shot(k);
        await p.selectOption("#plug", "3");
        assert.equal(await p.locator("#grid tr").count(), 9);
      }
      if (k === "plug") await p.selectOption("#wire", "1");
      if (k === "energy") await p.selectOption("#case", "6");
      if (k === "brake") await p.selectOption("#br", "1");
      if (k === "orders") assert.match(await get("#facts"), /39 \/ 41/);
      if (k === "cost") assert.match(await get("#facts"), /4571/);
      if (["orders", "energy", "heat"].includes(k)) await shot(k);
      assert.ok((await p.locator("#grid tr").count()) > 1);
    }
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
        document.getElementById("mechanical")?.textContent.includes("D22") &&
        document.getElementById("state")?.textContent.includes("等待授权"),
    );
    await p.click("#mechanical");
    await p.locator("#arm").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
