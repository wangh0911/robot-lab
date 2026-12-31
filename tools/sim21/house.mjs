import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const trace = fileURLToPath(new URL("trace.mjs", import.meta.url));
const path = (n) =>
  new URL("../../docs/SIM21/D21配送汇总" + n + ".csv", import.meta.url);
await Promise.all(
  ["--batch=0", "--batch=1", "--batch=2", "--nav"].map(
    (arg) =>
      new Promise((resolve, reject) => {
        const p = spawn(process.execPath, [trace, arg], {
          stdio: "inherit",
          windowsHide: true,
        });
        p.on("exit", (code) =>
          code ? reject(new Error(arg + " failed")) : resolve(),
        );
      }),
  ),
);
const data = [0, 1, 2].flatMap((n) =>
  readFileSync(path(n), "utf8")
    .trimEnd()
    .split(/\r?\n/)
    .slice(n ? 1 : 0),
);
if (data.length !== 12) throw Error("incomplete");
writeFileSync(path(""), data.join("\r\n"));
