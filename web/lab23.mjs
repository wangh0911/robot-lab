import * as T from "./vendor/three.module.min.js";
import { makeSoftware } from "./software.mjs";
import { make23 } from "./model23.mjs";
import d from "./sim23/data.mjs";
const $ = (s) => document.getElementById(s),
  panel = $("panel");
const fmt = (x, n = 2) => Number(x).toFixed(n);
const tabs = {
  assembly: "装配体",
  orders: "重复抓取",
  track: "履带越障",
  brake: "失电防坠",
  pcb: "主板",
  power: "功率保护板",
  flex: "活动线束",
  fatigue: "疲劳",
  wear: "磨损",
  gate: "冻结清单",
};
const dropdown = (id, title, opts) =>
  "<label>" +
  title +
  '<select id="' +
  id +
  '">' +
  opts.map((k, i) => '<option value="' + i + '">' + k + "</option>").join("") +
  "</select></label>";
const val = (id) => $(id).selectedOptions[0].text;
const data = (k) => d[k].slice(1);
let tab, rows;
const svg = (s, box = "0 0 720 425") =>
  (panel.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    box +
    '">' +
    s +
    "</svg>");
const text = (x, y, v, n = 15, c = "#d9efed") =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" font-size="' +
  n +
  '" fill="' +
  c +
  '">' +
  v +
  "</text>";
const card = (a, msg) => {
  $("facts").innerHTML = a
    .map(
      ([n, v, b]) =>
        "<div>" +
        n +
        '<b class="' +
        (b ? "warn" : "") +
        '">' +
        v +
        "</b></div>",
    )
    .join("");
  $("note").textContent = msg;
};
function table(key, caption, filter = data(key)) {
  rows = [d[key][0], ...filter];
  $("heading").textContent = caption + "　·　" + filter.length;
  $("grid").innerHTML = rows
    .map(
      (r, i) =>
        "<tr>" +
        r
          .map((z, j) =>
            i
              ? "<td>" +
                (key === "weights" && j >= 2 && j <= 5
                  ? fmt(+z, j === 2 ? 5 : 2)
                  : z) +
                "</td>"
              : "<th>" + z + "</th>",
          )
          .join("") +
        "</tr>",
    )
    .join("");
  $("grid").parentElement.scrollTop = 0;
}
$("save").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          rows
            .map((r) =>
              r
                .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
                .join(","),
            )
            .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = "D23-" + tab + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const canvas = document.createElement("canvas"),
  scene = new T.Scene(),
  bot = make23(scene);
const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
scene.background = new T.Color(0xd6e7e8);
scene.add(new T.HemisphereLight(0xffffff, 0xc7d7db, 2.1));
const sun = new T.DirectionalLight(0xfff5df, 2.1);
sun.position.set(3, 6, 4);
scene.add(sun);
let renderer;
try {
  const gl =
    !location.search.includes("cpu") &&
    canvas.getContext("webgl2", {
      antialias: true,
      preserveDrawingBuffer: true,
    });
  if (!gl) throw Error();
  renderer = new T.WebGLRenderer({ canvas, context: gl });
} catch {
  renderer = makeSoftware(canvas);
}
let yaw = 0.62,
  pitch = 0.27,
  zoom = 1,
  drag;
function draw() {
  if (tab !== "assembly") return;
  const w = panel.clientWidth,
    h = panel.clientHeight;
  renderer.setSize(w, h, false);
  const part = +$("part").value;
  bot.isolate(part);
  const y = ([0.45, 0.31, 0.28, 0.21][part] * Math.max(1, h / w)) / zoom,
    x = (y * w) / h;
  Object.assign(cam, { left: -x, right: x, top: y, bottom: -y });
  const at = new T.Vector3(0, [0.32, 0.09, 0.37, 0.22][part], part ? 0 : 0.06);
  cam.position.setFromSphericalCoords(3, Math.PI / 2 - pitch, yaw).add(at);
  cam.lookAt(at);
  cam.updateProjectionMatrix();
  const arm = { gap: 1, angle: +$("arm").value, slide: 0 };
  bot.pose({
    truth: { x: 0, y: 0, a: -Math.PI / 2 },
    physics: { base: { translation: () => ({ y: 0.15 }) }, roll: [0, 0] },
    arms: [arm, arm],
    pan: 0,
    tilt: 0,
  });
  renderer.render(scene, cam);
}
new ResizeObserver(draw).observe(panel);
canvas.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
};
canvas.onlostpointercapture = () => (drag = null);
canvas.onpointermove = (e) => {
  if (!drag) return;
  yaw -= (e.clientX - drag[0]) * 0.01;
  pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - drag[1]) * 0.01));
  drag = [e.clientX, e.clientY];
  draw();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom = Math.max(0.5, Math.min(4, zoom * Math.exp(-e.deltaY / 800)));
  draw();
};
function bars(a, max) {
  let s = "";
  a.forEach(([label, v, color, caption], i) => {
    const y = 72 + (i * 302) / Math.max(1, a.length - 1);
    s +=
      text(32, y + 6, label, 17) +
      '<rect x="168" y="' +
      (y - 12) +
      '" width="394" height="22" fill="#254853" rx="4"/><rect x="168" y="' +
      (y - 12) +
      '" width="' +
      (394 * v) / max +
      '" height="22" fill="' +
      color +
      '" rx="4"/>' +
      text(579, y + 6, caption, 16);
  });
  svg(s);
}
function pcb() {
  const c = d[tab],
    sel = val("plug"),
    nets = new Set(c.pads.filter((p) => p.ref === sel).map((p) => p.net));
  const layer = $("layer") ? +$("layer").value : 0;
  let s =
    '<rect width="94" height="' +
    (tab === "pcb" ? 152 : 46) +
    '" rx="1" fill="#194c52"/>';
  for (const [n, k, x, y, u, v, w] of c.tracks) {
    if (layer && k !== layer - 1) continue;
    const active = nets.has(n) && n !== "GND";
    s +=
      '<path d="M' +
      x +
      " " +
      y +
      " L" +
      u +
      " " +
      v +
      '" stroke="' +
      (active ? "#fff490" : k ? "#24d3bd" : "#fc9554") +
      '" opacity="' +
      (sel === "全部" || active ? 1 : 0.18) +
      '" stroke-width="' +
      (active ? Math.max(w, 0.62) : w) +
      '" stroke-linecap="round"/>';
  }
  for (const [n, x, y] of c.vias)
    s += '<circle cx="' + x + '" cy="' + y + '" r=".27" fill="#b4d0d3"/>';
  for (const [key, part] of Object.entries(c.parts)) {
    const [x, y, u, v] = part.box;
    s +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      (u - x) +
      '" height="' +
      (v - y) +
      '" fill="#123740" fill-opacity=".28" stroke="' +
      (sel === key ? "#ffdf73" : "#7bafb6") +
      '" stroke-width=".19"/>';
  }
  for (const p of c.pads)
    s +=
      '<circle cx="' +
      p.x +
      '" cy="' +
      p.y +
      '" r="' +
      p.dia / 2 +
      '" fill="' +
      (p.ref[0] === "H"
        ? "#102f39"
        : p.ref === sel
          ? "#ffff90"
          : p.pin === 1
            ? "#ff7844"
            : "#e7ccb1") +
      '"><title>' +
      p.ref +
      "." +
      p.pin +
      " " +
      p.net +
      "</title></circle>";
  for (const [
    key,
    {
      box: [x, y, u, v],
    },
  ] of Object.entries(c.parts))
    if (tab === "power" && key[0] !== "H") {
      const [px, py] =
        key === "C1"
          ? [37.8, 29]
          : key[0] === "J"
            ? [u + 0.5, y + 4]
            : [x + 1, y + 11];
      s += text(px, py, key, 2.2, sel === key ? "#ffe152" : "#fff");
    } else if (/^[AJUFD]/.test(key)) {
      const tx = key === "A1" ? 41 : x < 10 ? x - 8 : x > 80 ? u + 1 : x + 1;
      s += text(
        tx,
        key === "A1"
          ? 33
          : (y + v) / 2 + (key[0] === "J" && x > 65 && x < 80 ? -1.4 : 1),
        key,
        key === "A1" ? 5 : 2.5,
        sel === key ? "#ffe152" : "#fff",
      );
    }
  svg(s, tab === "pcb" ? "-32 -9 158 170" : "-6 -7 106 60");
  const q = d[tab + "Check"],
    key = tab + "Pins";
  const pins = data(key).filter((r) => sel === "全部" || r[0] === sel);
  card(
    [
      ["外形", tab === "pcb" ? "94 × 152 mm" : "94 × 46 mm"],
      ["原理图核对", q.pads + " 针"],
      ["有效网络", q.nets],
      ["最小铜距", q.clearance + " mm"],
      ["开路 / 短路", q.opens + " / " + q.shorts],
    ],
    tab === "pcb"
      ? "XL22 控制板已补齐网络标号式原理图。选择位号高亮连接。针脚对照通过，仍需原生 ERC、封装与电平检查。"
      : "XP23 分四路熔断，含反向并联 TVS 和储能电容。外部总保护、反接阻断、泄放、急停 K1 与制动专用驱动不在此板内。",
  );
  if (tab === "power" && +$("pow").value) {
    const k = +$("pow").value === 1 ? "loss" : "faults";
    table(k, val("pow"));
  } else table(key, "原理图与 PCB 逐针对照", pins);
}
const green = "#67e3c3",
  warn = "#f6ad67",
  dim = "#8bb1c8";
const age = dropdown("age", "订单总数", [100000, 10000, 50000, 200000]);
const boardChoice = (k) =>
  dropdown("layer", "铜层", ["双面", "顶层", "底层"]) +
  dropdown("plug", "高亮器件", [
    "全部",
    ...Object.keys(d[k].parts).filter((x) => !x.startsWith("H")),
  ]);
const controls = {
  assembly:
    dropdown("part", "可见组件", [
      "整机",
      "底盘与履带",
      "肩轴与制动",
      "电控板组",
    ]) +
    '<label>双肩抬起<input id="arm" type="range" min="0" max="65" value="0"></label>' +
    dropdown("doc", "数据表", ["质量分解", "梁架载荷", "静态线束", "姿态扫掠"]),
  orders: dropdown("run", "连续订单", [
    "D23 盒子往返",
    "D23 混合与行人",
    "修正前 · 盒子",
    "修正前 · 混合",
    "只改抓取 · 盒子",
    "只改抓取 · 混合",
    "退让修正前 · 混合",
  ]),
  track:
    dropdown("load", "载荷 g", [150, 0]) +
    dropdown("v", "目标速度 m/s", [0.2, 0.15, 0.24]) +
    dropdown("nm", "限矩 N·m", [0.88, 0.6]),
  brake:
    dropdown("assist", "助力状态", ["双路正常", "单路失效", "全部失效"]) +
    dropdown("load", "载荷 g", [150, 0, 250]) +
    dropdown("stroke", "腕伸出 mm", [0, 218]) +
    dropdown("delay", "接合延迟 ms", [25, 20, 35, 50]) +
    dropdown("fac", "动态 / 静态", [0.85, 0.65, 1]),
  pcb: boardChoice("pcb"),
  power:
    boardChoice("power") +
    dropdown("pow", "校核内容", ["引脚对照", "压降与铜损", "电源故障"]),
  flex: age + dropdown("rd", "半径 / 外径", [15, 12, 10, 8, 6, 4]),
  fatigue: age + dropdown("mult", "应力倍率", [1, 1.5, 2]),
  wear:
    age +
    dropdown("mult", "磨耗倍率", [1, 3, 10]) +
    dropdown("detail", "查看表格", ["当前消耗", "十万单维护预算"]),
  gate: "",
};
const max = (a, k) => Math.max(0, ...a.map((q) => +q[k]));
function update() {
  $("badge").textContent = "D23.1　/　" + tabs[tab] + "　·　软件评审";
  if (tab === "assembly") {
    panel.replaceChildren(canvas);
    draw();
    $("badge").textContent =
      (renderer.software ? "软件 3D" : "WebGL 2") + "　·　拖动旋转，滚轮缩放";
    card(
      [
        ["空载估重", fmt(d.mass[0], 3) + " kg"],
        ["距 12.5 kg", fmt((12.5 - d.mass[0]) * 1000, 1) + " g"],
        ["重心高度", fmt(d.mass[2], 1) + " mm"],
        ["静态 / 扫掠交叠", "0 / 0"],
        ["最大截面指标", fmt(max(data("FE"), 3)) + " MPa"],
      ],
      "650 mm 样机 · 空载含电池。制动器与电控采用安装包络。估重偏高 1% 即超目标，载货另计。切换可见组件，单独检查肩部和底盘。",
    );
    table(["weights", "FE", "harness", "sweep"][+$("doc").value], val("doc"));
  } else if (tab === "pcb" || tab === "power") pcb();
  else if (tab === "orders") {
    const key = [
      "runfinal2",
      "runfinal0",
      "runbaseline2",
      "runbaseline0",
      "run2",
      "run0",
      "exit-before",
    ][+$("run").value];
    const a = data(key),
      ok = a.filter((r) => r[10].startsWith("配送完成")),
      box = ok.filter((r) => r[1].includes("盒子"));
    bars(
      a.map((r) => [
        "#" + r[0] + "  " + r[1].slice(3, 5),
        +r[3],
        ok.includes(r) ? (r[11] === "Y" ? dim : green) : warn,
        ok.includes(r) ? fmt(r[3], 1) + " s" : "停止",
      ]),
      Math.max(10, max(a, 3)),
    );
    card(
      [
        ["完成 / 已发单", ok.length + " / " + a.length],
        ["盒子成功", box.length + " 单"],
        ["接触计数", a.reduce((n, r) => n + +r[7], 0)],
        ["最大落点偏差", fmt(max(ok, 8)) + " mm"],
      ],
      ok.length < a.length
        ? a.at(-1)[10]
        : "条长为每单用时。蓝色表示测得盒子长边沿 Y，开口依夹取方向选 68 或 104 mm。连续场景不重置物品。",
    );
    table(key, val("run"));
  } else if (tab === "track") {
    const a = data(tab).filter(
      (r) =>
        +r[1] === +val("load") && +r[2] === +val("v") && +r[3] === +val("nm"),
    );
    const target = a.filter((r) => r[0] === "D23" && [25, 30].includes(+r[4]));
    bars(
      ["D22", "D23直边", "D23"].map((n, i) => {
        const m = max(
          a.filter((r) => r[0] === n && r[5] === "通过"),
          4,
        );
        return [n, m, i === 2 ? green : dim, m + " mm"];
      }),
      40,
    );
    card(
      target
        .map((r) => [r[4] + " mm", r[5], r[5] !== "通过"])
        .concat([
          ["峰值电流", fmt(max(target, 8), 3) + " A"],
          ["最小稳定余量", fmt(Math.min(...target.map((r) => +r[7]))) + " mm"],
        ]),
      "柱长为当前组合的最高通过台阶。前导轮提高 10 mm，侧板前缘上切 23 mm。35 mm 仅作边界探测。刚性履带接触未覆盖湿滑、松带与斜向冲击。",
    );
    table(tab, "相同工况对照", a);
  } else if (tab === "brake") {
    const state = +$("assist").value;
    const a = data("brake").filter(
      (r) =>
        +r[0] === +val("load") &&
        (+r[2] >= 0.9 ? 0 : +r[2] ? 1 : 2) === state &&
        +r[3] === +val("delay") &&
        +r[4] === 5 &&
        +r[5] === +val("fac") &&
        +r[6] === +val("stroke"),
    );
    const bar = [0, 15, 30, 45, 65].map((t) => {
      const z = a.filter((r) => +r[1] === t),
        v = max(z, 10),
        bad = z.some((r) => !r[10]);
      return [
        t + "°",
        bad ? Math.max(10, max(a, 10)) : v,
        z.some((r) => r[13] !== "预算内") ? warn : green,
        bad ? "无法停稳" : fmt(v) + " mm",
      ];
    });
    bars(bar, Math.max(10, max(a, 10)));
    const ok = a.filter((r) => r[13] === "预算内").length;
    card(
      [
        ["候选", "BXR-040-10LE"],
        ["静态折算", "4.18 N·m"],
        ["通过", ok + " / " + a.length, ok !== a.length],
        ["峰值负载矩", fmt(max(a, 7)) + " N·m"],
      ],
      "64∶18 独立制动支路。柱长为各角度的最差指端位移。初速 5°/s。目标 ≤10 mm、单指 ≤5 N。接合延迟和动态摩擦系数均待实测。",
    );
    table(tab, "失电瞬态 · 非实测", a);
  } else if (tab === "gate") {
    const a = data("gate"),
      hold = a.filter((r) => r[1] === "待验证");
    bars(
      [
        [
          "软件通过",
          a.length - hold.length,
          green,
          a.length - hold.length + " 项",
        ],
        ["制造待验证", hold.length, warn, hold.length + " 项"],
      ],
      a.length,
    );
    card(
      [
        ["版本", "D23.1"],
        ["软件基线", "已冻结"],
        ["制造放行", "暂缓", true],
        ["采购 / 烧录", "未执行"],
      ],
      "门槛、抓取与寿命按本次输入判定。工艺、保护动作与实物验证未闭合，不能据此生产。",
    );
    table("gate", "冻结边界与放行条件");
  } else {
    const flex = tab === "flex",
      wear = tab === "wear",
      k = flex ? 9 : wear ? 10 : 6,
      lim = wear ? 100 : 0.5;
    const a = data(tab).filter(
      (r) =>
        +r[1] === +val("age") &&
        +r[flex ? 4 : 2] === +val(flex ? "rd" : "mult"),
    );
    bars(
      a.map((r) => [
        r[0],
        +r[k],
        +r[k] < lim ? green : warn,
        (+r[k] < 0.001 ? (+r[k]).toExponential(1) : fmt(r[k], 3)) +
          (wear ? " %" : ""),
      ]),
      Math.max(lim, max(a, k)),
    );
    const worst = a.reduce((p, r) => (+p[k] > +r[k] ? p : r));
    card(
      [
        ["最敏感项", worst[0]],
        [
          wear ? "最高消耗" : "最大损伤 D",
          fmt(worst[k], 4) + (wear ? " %" : ""),
          +worst[k] >= lim,
        ],
        ["筛查线", wear ? "100 %" : "D < 0.50"],
        ["待复核", a.filter((r) => r.at(-1) !== "预算内").length + " 项"],
      ],
      flex
        ? "单丝弯曲应变与假设寿命曲线。表中为活动段最短预留长度，仍需复核活动空间、端部应变与扭绞。"
        : wear
          ? "按配送轨迹平均行程外推。摩擦副用 Archard 估计，制动器按累计摩擦功，均非寿命承诺。"
          : "梁架截面应力结合假设载荷谱，按 Miner 法累计。最大损伤随应力倍率显著变化，尚无实测 S–N 曲线。",
    );
    if (wear && +$("detail").value)
      table(
        "maintenance",
        "十万单维护预算 · 仅假设",
        data("maintenance").filter((r) => +r[1] === +val("mult")),
      );
    else table(tab, "累计负荷外推", a);
  }
}
function open(k) {
  tab = k;
  $("title").textContent = tabs[k] + "评审";
  $("control").innerHTML = controls[k];
  for (const el of $("tabs").children)
    el.classList.toggle("on", el.dataset.tab === k);
  update();
}
$("tabs").innerHTML = Object.entries(tabs)
  .map(([k, v]) => '<button data-tab="' + k + '">' + v + "</button>")
  .join("");
$("tabs").onclick = (e) => e.target.dataset.tab && open(e.target.dataset.tab);
$("control").oninput = update;
open("assembly");
