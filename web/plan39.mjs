import { setup, examples as old, parse } from './plan38.mjs'
import { guard, random } from './drive35.mjs'
import { clearance } from './sim.mjs'
import { rooms } from './home35.mjs'
export const layouts = ['四区住宅', '开放客餐厅', '通透公寓', '错位双门']
export const examples = {
  explore: '自主探索陌生住宅',
  mission: '先找到我的茶叶罐，再把它送到书房，最后回到客厅',
  ...old,
  tidy: '收拾一下桌子，最后回客厅',
  follow: '小砾，跟我走',
  map: '探索全屋，然后回桩',
}
export function expand(text) {
  guard(typeof text === 'string' && text.trim() && text.length <= 240, '请输入明确任务')
  guard(
    !/不准|请勿|别把|别去|别跟|不用|取消|停止|急停|不要|不能|禁止|如果|关闭保护|绕过/.test(text),
    '否定、条件或取消指令不能授权',
  )
  return text
    .replace(/自主探索陌生住宅|探索全屋|扫描住宅|探索房间/g, '全屋建图')
    .replace(/(?:收拾|整理)(?:一下|好)?(?:桌子|桌面|茶几)/g, '整理桌面')
    .replace(/(?:返回|回到|去找)充电桩(?:充电)?|回去充电|去充电/g, '回桩')
    .replace(
      /(?:给我|帮我)?把([^，,。]{1,18})和([^，,。]{1,18}?)(?:分别|依次)?送到(书房|客厅|厨房|卧室)和(书房|客厅|厨房|卧室)/g,
      '把$1送到$3，再把$2送到$4',
    )
    .replace(/再送到|然后送到/g, '，把它送到')
    .replace(/再回/g, '，回')
}
export function validateProposal(input, output) {
  expand(input)
  const fragments = output?.steps
  guard(
    Array.isArray(fragments) &&
      fragments.length > 0 &&
      fragments.length <= 8 &&
      Object.keys(output).length === 1,
    '模型规划结构不合法',
  )
  for (const command of fragments) {
    guard(
      typeof command === 'string' && command.length <= 75 && !/[，,。;；]/.test(command),
      '模型步骤过长或混入其他指令',
    )
    const steps = parse(expand(command))
    guard(steps.length === 1, '每行只允许一个动作')
    const k = steps[0]
    guard(!k.query || input.includes(k.query), '未在请求中找到目标')
    guard(k.to == null || input.includes(rooms[k.to]), '未明确指定目的地')
    const triggers = {
      map: /探索|扫描|建图|地图/,
      dock: /充电|回桩/,
      home: /客厅/,
      tidy: /整理|收拾|收纳/,
      follow: /跟|随我/,
      deliver: /拿|送|搬|放|带/,
      tray: /搬|送|拿|放/,
      find: /找|看看|搜|哪|拿|送/,
    }
    guard(triggers[k.kind]?.test(input), '模型增加了未请求的动作')
  }
  guard(
    fragments.every((v, i) => fragments.indexOf(v) === i),
    '模型建议重复任务，请直接给出步骤',
  )
  const draft = fragments.join('，')
  parse(expand(draft))
  return draft
}
export function layout(index, boxes, seed = 0) {
  guard(Number.isInteger(index) && layouts[index], '户型编号无效')
  const r = random(seed + 931)
  const walls = boxes.filter((b) => b.name === '墙'),
    rest = boxes.filter((b) => b.name !== '墙')
  if (index === 1) walls.splice(0, 2)
  if (index === 2) walls.length = 0
  if (index === 3) {
    walls[3].w = 1.55
    walls[4].x = 3.15
    walls[4].w = 1.78
    walls[5].x = 6.58
    walls[5].w = 1.42
    walls[0].h = 0.65
    walls[1].y = 2.16
    walls[1].h = 1.18
  }
  if (seed) {
    for (const b of walls) {
      if (b.h > b.w && b.y > 0) {
        const v = (r() - 0.5) * 0.18
        b.y += v
        b.h -= v
      }
      if (b.w > b.h && b.x === 0) b.w += (r() - 0.5) * 0.3
    }
    for (const b of rest) {
      const dx = (r() - 0.5) * 0.14,
        dy = (r() - 0.5) * 0.12
      b.x = Math.max(0.01, Math.min(7.99 - b.w, b.x + dx))
      b.y = Math.max(0.01, Math.min(5.39 - b.h, b.y + dy))
    }
  }
  return [...walls, ...rest]
}
export function prepare(o = {}, memory = {}) {
  const text = expand(o.text ?? examples.explore),
    index = o.layout ?? 0
  const spec = setup({ ...o, text }, memory),
    s = spec.scene
  s.layout = index
  if (s.badges) {
    s.actors.forEach((a) => (a.walk = true))
    s.brief = !!o.brief
  }
  s.furniture = layout(index, s.furniture)
  spec.steps.forEach((t) => {
    if (t.kind === 'map') t.title = '空白地图 · 探索可达前沿'
    if (t.kind === 'follow') t.title = '核验身份 · 弯道变速跟随'
  })
  if (
    spec.steps.some((t) => t.kind === 'map') &&
    spec.steps.every((t) => ['map', 'home', 'dock'].includes(t.kind))
  )
    s.items = []
  const edits = o.edits ?? []
  guard(Array.isArray(edits) && edits.length <= 12, '最多 12 项布置')
  for (const e of edits) {
    guard([e.x, e.y].every(Number.isFinite), '位置无效')
    if (e.type === 'item') {
      const item = s.items.find((t) => t.color === e.color)
      guard(item && !s.tray && !s.table, '场景没有该独立物品')
      Object.assign(item, { x: e.x, y: e.y })
    } else {
      guard(
        ['墙', '边柜', '矮凳'].includes(e.type) &&
          [e.w, e.h].every((v) => Number.isFinite(v) && v >= 0.12 && v <= 3),
        '家具尺寸无效',
      )
      const b = {
        x: e.x - e.w / 2,
        y: e.y - e.h / 2,
        w: e.w,
        h: e.h,
        z: e.type === '墙' ? 1.1 : e.type === '边柜' ? 0.64 : 0.34,
        name: e.type,
      }
      guard(
        !s.furniture.some((t) => t.x < b.x + b.w && t.x + t.w > b.x && t.y < b.y + b.h && t.y + t.h > b.y),
        '家具相交',
      )
      s.furniture.push(b)
    }
  }
  for (const t of s.items) guard(clearance(t, s.furniture) > 0.095, '物品与墙体或家具相交')
  spec.edits = edits
  spec.face = !!o.face
  return spec
}
