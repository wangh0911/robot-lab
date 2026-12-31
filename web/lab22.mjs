import * as T from "./vendor/three.module.min.js";
import { makeSoftware } from "./software.mjs";
import { make22 } from "./model22.mjs";
import d from "./sim22/data.mjs";
const $ = (s) => document.getElementById(s),
  panel = $("panel");
const fmt = (x, n = 2) => Number(x).toFixed(n);
const tabs = {
  assembly: "整机",
  pcb: "主板",
  plug: "线束",
  track: "越障",
  brake: "防坠",
  heat: "散热",
  energy: "续航",
  orders: "连续配送",
  cost: "成本",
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
          .map((z) => (i ? "<td>" + z + "</td>" : "<th>" + z + "</th>"))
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
  a.download = "D22-" + tab + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const canvas = document.createElement("canvas"),
  scene = new T.Scene(),
  bot = make22(scene);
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
  const y = (0.45 * Math.max(1, h / w)) / zoom,
    x = (y * w) / h;
  Object.assign(cam, { left: -x, right: x, top: y, bottom: -y });
  const at = new T.Vector3(0, 0.32, 0.06);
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
const scenarios = data("energy").map((r) => r[0]);
const connectors = [
  "全部",
  ...Array.from({ length: 13 }, (_, i) => "J" + (i + 1)),
];
const controls = {
  assembly:
    '<label>双肩抬起<input id="arm" type="range" min="0" max="65" value="0"></label>' +
    dropdown("doc", "检查项", ["安装接口", "结构载荷", "静态线束"]),
  pcb:
    dropdown("layer", "铜层", ["双面", "顶层", "底层"]) +
    dropdown("plug", "信号高亮", connectors),
  plug:
    dropdown("plug", "板端接口", connectors) +
    dropdown("wire", "支路", ["控制线", "驱动板至电机"]),
  track:
    dropdown("load", "载荷 g", [150, 0]) +
    dropdown("v", "速度 m/s", [0.15, 0.2, 0.24]) +
    dropdown("nm", "上限 N·m", [0.88, 0.6]),
  brake:
    dropdown("br", "机构", ["肩轴", "伸缩腕"]) +
    dropdown("load", "载荷 g", [150, 0, 250]) +
    dropdown("delay", "延迟 ms", [12, 25, 50, 100]) +
    dropdown("hold", "轴制动 N·m", [4, 6, 0]),
  heat: dropdown("fault", "散热情景", [
    "全速",
    "半堵",
    "全停",
    "风量误报",
    "无保护对照",
  ]),
  energy: dropdown("case", "负荷回放", scenarios),
  orders: dropdown("batch", "试验组", [
    "全部",
    "0 · 杯盒混合",
    "1 · 卧室厨房",
    "2 · 盒子往返",
    "3 · 带行人",
    "换位复查",
  ]),
  cost: '<label>预备金 %<input type="range" min="0" max="20" value="8" id="rate"></label>',
};
function plot(a, x, y, title, units, threshold = 0) {
  const max = Math.ceil(Math.max(...a.map((r) => +r[y]), threshold, 1) * 1.1);
  const duration = +a.at(-1)[x];
  const left = 68,
    width = 608,
    H = 272,
    top = 82;
  let s = text(left, 56, title, 19) + text(567, 56, units);
  for (let j = 0; j < 5; j++) {
    const v = (j / 4) * max,
      k = top + H * (1 - j / 4);
    s +=
      text(14, k + 4, +fmt(v, 1), 13) +
      '<path d="M68 ' +
      k +
      'h608" stroke="#34535c"/>';
    s += text(60 + (width * j) / 4, 382, fmt(((duration / 60) * j) / 4, 1), 13);
  }
  const path = a
    .map(
      (r) =>
        left + (width * r[x]) / duration + "," + (top + H - (H * r[y]) / max),
    )
    .join(" ");
  s +=
    '<polyline points="' +
    path +
    '" stroke="#63e7bf" fill="none" stroke-width="3"/>' +
    text(630, 409, "分钟", 13);
  if (threshold)
    s +=
      '<path d="M68 ' +
      (top + H - (H * threshold) / max) +
      'h608" stroke-dasharray="5 4" stroke="#ffad64" stroke-width="2"/>';
  svg(s);
}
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
  const c = d.pcb,
    sel = val("plug"),
    nets = new Set(c.pads.filter((p) => p.ref === sel).map((p) => p.net));
  const layer = $("layer") ? +$("layer").value : 0;
  let s = '<rect width="94" height="152" rx="1" fill="#194c52"/>';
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
      (active ? 0.62 : w) +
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
    if (/^[AJU]/.test(key)) {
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
  svg(s, "-32 -9 158 170");
  const rows = data("plug").filter((r) => sel === "全部" || r[0] === sel);
  const q = d.check;
  if (tab === "pcb")
    card(
      [
        ["外形", "94 × 152 mm"],
        ["信号与电源网络", q.nets],
        ["线段 / 过孔", q.tracks + " / " + q.vias],
        ["最小异网间距", q.clearance + " mm"],
        ["开路 / 短接", "0 / 0"],
      ],
      "橙色为顶层，绿色为底层。选择接口高亮相关信号。主板承载低压控制，电机功率、调理和硬联锁在外部。仅通过项目几何与连通检查。",
    );
  else
    card(
      [
        ["主板接口", "13 组 XH"],
        ["当前针芯数", rows.length],
        [
          "预留总芯长",
          fmt(rows.reduce((s, r) => s + r[7], 0) / 1000, 3) + " m",
        ],
        ["电机支路", "8 对 VH"],
      ],
      "图中标出板端位置。J1 至 J4 送往外部驱动缓冲。M0 至 M7 由驱动器独立供电，不经过控制板。",
    );
  if ($("wire") && +$("wire").value) table("power", "电机动力支路");
  else table("plug", "线束针脚", rows);
}
function update() {
  $("badge").textContent = tabs[tab] + "　/　D22.1";
  if (tab === "assembly") {
    panel.replaceChildren(canvas);
    draw();
    $("badge").textContent =
      (renderer.software ? "软件 3D" : "WebGL 2") + "　·　拖动旋转，滚轮缩放";
    card(
      [
        ["空载估重", fmt(d.mass[0]) + " kg"],
        ["单臂 150 g 后", fmt(d.mass[0] + 0.15) + " kg"],
        ["重心高度", fmt(d.mass[2], 1) + " mm"],
        ["干涉扫掠", "122 组"],
        ["最大截面指标", "63.69 MPa"],
      ],
      "修改 P03 轮轴孔位与 P05 主板安装孔。外购模块采用接口包络。整机增重 5% 再加 150 g 将超过 14 kg，仍须称重。",
    );
    table(["fit", "FE", "harness"][+$("doc").value], val("doc"));
  } else if (tab === "pcb" || tab === "plug") pcb();
  else if (tab === "track") {
    const a = data("track").filter(
      (r) =>
        r[1] === val("load") && +r[2] === +val("v") && +r[3] === +val("nm"),
    );
    const list = ["D21", "D22原轮位", "D22"];
    const max = (k) =>
      Math.max(
        0,
        ...a.filter((r) => r[0] === k && r[5] === "通过").map((r) => +r[4]),
      );
    bars(
      list.map((k, i) => [
        k,
        max(k),
        i === 2 ? "#59dbbb" : "#839fae",
        max(k) + " mm",
      ]),
      35,
    );
    card(
      list.map((k) => [k + " · 最高通过", max(k) + " mm"]),
      "同一速度、载荷和转矩下比较。D22 末轮 Z 从 125 改为 105，导轮 Y 从 58 改为 61 mm。刚性履带凸包未包含跳齿和橡胶变形。",
    );
    table("track", "门槛试验", a);
  } else if (tab === "brake") {
    const wrist = +$("br").value === 1;
    $("hold").disabled = wrist;
    const k = wrist ? "wrist" : "brake";
    const a = data(k).filter(
      (r) =>
        r[0] === val("load") &&
        r[wrist ? 1 : 3] === val("delay") &&
        (wrist || r[4] === val("hold")),
    );
    const high = (j) => Math.max(...a.map((r) => +r[j]));
    const keys = wrist ? [2, 4] : [0, 15, 30, 45, 65];
    bars(
      keys.map((v) => {
        const p = a.filter((r) => +r[wrist ? 2 : 1] === v),
          m = Math.max(...p.map((r) => +r[wrist ? 4 : 7]));
        return [
          v + (wrist ? " mm 齿距" : "°"),
          m,
          m > 10 ? "#ffa56b" : "#64e9c8",
          m ? fmt(m) + " mm" : "无保持",
        ];
      }),
      Math.max(10, high(wrist ? 4 : 7)),
    );
    card(
      [
        [
          "预算内",
          a.filter((r) => r.at(-1) === "预算内").length + " / " + a.length,
        ],
        ["位移筛查线", "10 mm"],
        [
          wrist ? "平均止挡力峰值" : "单指需求峰值",
          high(wrist ? 5 : 9) ? fmt(high(wrist ? 5 : 9)) + " N" : "不可保持",
        ],
      ],
      wrist
        ? "考虑间隙、下落与 2 mm 缓冲行程。平均止挡力不代表峰值。"
        : "比较不同助力残余下的指端位移上界。4 N·m 需快速接合，6 N·m 的骤停会增加夹持负担。",
    );
    table(k, "失电制动", a);
  } else if (tab === "heat") {
    const a = data("faults").filter((r) => r[0] === val("fault")),
      last = a.at(-1);
    plot(a, 1, 4, "驱动热点随时间变化", "°C", 78);
    card(
      [
        ["环境温度", "40 °C"],
        ["有效风量", last[2] + " CFM"],
        ["最终耗散", last[3] + " W"],
        ["末温", last[4] + " °C", +last[4] >= 78],
        ["结束状态", last[5]],
      ],
      "第 15 分钟注入故障。温升使用三维热网络等效参数和 90 J/K 热容。无保护极端数值只用于失效趋势判断。策略尚未部署到实板。",
    );
    table(
      "thermal",
      "稳态热网络 · 1 原导热 / 2 优化",
      data("thermal").filter((r) => r[0] === "24"),
    );
  } else if (tab === "energy") {
    const r = data("energy")[+$("case").value];
    plot(
      data("history").filter((q) => q[0] === r[0]),
      1,
      3,
      "电池剩余量",
      "%",
      20,
    );
    card(
      [
        ["运行时间", r[5] + " min"],
        ["整段负荷", r[6]],
        ["使用电池组", r[7]],
        ["最低电压", r[9] + " V"],
        ["结束条件", r[11]],
      ],
      "重复回放已完成订单的逐秒负荷，连续积分温度与电量。负荷段数不能当作新完成的配送次数。换包假设瞬时完成。",
    );
    table("energy", "续航情景");
  } else if (tab === "orders") {
    const b = +$("batch").value,
      k = b === 5 ? "review" : "orders";
    const a = data(k).filter((r) => !b || b === 5 || +r[11] === b - 1);
    const ok = a.filter((r) => r[10].startsWith("配送完成"));
    bars(
      (b ? [b - 1] : [0, 1, 2, 3]).map((i) => {
        const list = a.filter((r) => b || +r[11] === i),
          n = list.filter((r) => r[10].startsWith("配送完成")).length;
        return [
          b === 5 ? "换位复查" : "组 " + i,
          n,
          n === list.length ? "#62daba" : "#ffb175",
          n + " / " + list.length,
        ];
      }),
      16,
    );
    card(
      [
        ["完成 / 尝试", ok.length + " / " + a.length],
        ["累计仿真", fmt(a.reduce((x, r) => x + +r[3], 0) / 60) + " min"],
        ["接触次数", a.reduce((x, r) => x + +r[7], 0)],
        ["最大落点偏差", Math.max(...ok.map((r) => +r[8])) + " mm"],
      ],
      "每组独立开局，组内连续运行。杯盒混合与盒子往返均有一次尺寸不符停机。换位复查是独立试验，未计入总数。",
    );
    table(k, "逐单结果", a);
  } else {
    const a = data("budget"),
      sum = (i) => a.reduce((s, r) => s + Number(r[i]), 0),
      base = sum(5),
      p = +$("rate").value;
    const price = Math.ceil((base * (100 + p)) / 100);
    bars(
      [...new Set(a.map((r) => r[0]))].map((stage) => {
        const v = a
          .filter((r) => r[0] === stage)
          .reduce((s, r) => s + Number(r[5]), 0);
        return [stage, v, "#62daba", v + " 元"];
      }),
      1500,
    );
    card(
      [
        ["目标合计", base + " 元"],
        ["较 D21 节省", sum(4) - base + " 元"],
        ["含 " + p + "% 预备金", price + " 元", price > 5000],
        ["偏高情景", sum(7) + " 元"],
      ],
      "成本按同批加工、自有设备、自行装配估算，未询价。风扇、制动和线束增加的成本已计入。",
    );
    table("budget", "逐项成本与依据");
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
