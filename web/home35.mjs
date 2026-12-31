import R from './vendor/rapier.mjs'
import { homePlan } from './house13.mjs'
import { dock } from './world34.mjs'
import { palette } from './sight33.mjs'
import { mesh } from './sense34.mjs'
import { dist, clearance } from './sim.mjs'
import { random, guard, rect } from './drive35.mjs'
export const rooms = ['客厅', '厨房', '卧室', '书房']
export const room = (p) => rooms[+(p.x >= 4) + 2 * (p.y >= 2.7)]
export const names = {
  蓝: '蓝色方盒',
  绿: '绿色圆罐',
  橙: '橙色软包',
  紫: '紫色方盒',
  红: '红色方盒',
  青: '青色方盒',
}
export const points = [
  { x: 1.42, y: 1.61 },
  { x: 5.55, y: 1.53 },
  { x: 1.61, y: 4.02 },
  { x: 5.62, y: 4.01 },
]
export const sites = [
  { x: 2.61, y: 1.78 },
  { x: 6.69, y: 1.77 },
  { x: 2.65, y: 4.07 },
  { x: 6.72, y: 3.99 },
]
export const cargo = (color, p, extra = {}) => ({
  color,
  x: p.x,
  y: p.y,
  w: color === '蓝' ? 0.098 : 0.084,
  h: color === '绿' ? 0.094 : 0.08,
  g: color === '绿' ? 58 : 68,
  round: color === '绿',
  mat: color === '绿' ? 'fragile' : 'paper',
  base: 0,
  ...extra,
})
export const presets = {
  search: '跨房寻物',
  restore: '搬开与归位',
  two: '双臂同步取送',
  tray: '双臂共抬托盘',
  chain: '全屋三件',
  memory: '记忆失效',
  replan: '临时封路',
  random: '随机家庭',
  clutter: '多物品 · 右臂寻物',
  soak: '连续往返',
  ambiguous: '相似物拒取',
  loss: '定位中断',
}
export function scenario(id = 'search', seed = 35, n = 8) {
  const r = random(seed),
    cfg = {
      id,
      seed,
      slip: 1,
      terrain: '混合',
      fault: '',
      furniture: structuredClone(homePlan),
      actors: [],
      items: [],
      goals: sites.map((p, i) => ({ ...p, name: rooms[i] + '交付点', h: 0 })),
      temp: { x: 2.92, y: 1.2, h: 0, name: '临时区' },
      memory: {},
      orders: [],
      points: structuredClone(points),
    }
  const add = (color, i, extra = {}, p = sites[i]) => cfg.items.push(cargo(color, p, extra))
  const order = (color, to, arm = '自动') => cfg.orders.push({ query: names[color], to, arm })
  if (id === 'two' || id === 'tray') {
    add('蓝', 0)
    add('青', 0, { w: 0.098 }, { x: sites[0].x, y: sites[0].y - 0.436 })
    order('蓝', 3, '双臂')
    cfg.orders[0].peer = '青色方盒'
    cfg.tray = id === 'tray'
  } else if (id === 'chain') {
    add('蓝', 0)
    add('绿', 1, { base: 0.32 }, { x: 6.71, y: 1.99 })
    add('红', 2, { base: 0.135 })
    order('蓝', 3)
    order('绿', 0)
    order('红', 1)
    cfg.goals[1].y = 1.22
    cfg.goals[0].y = 1.28
  } else if (id === 'restore') {
    add('蓝', 0)
    add('紫', 0, { h: 0.124, w: 0.096 }, { x: sites[0].x - 0.27, y: sites[0].y })
    order('蓝', 3)
  } else if (id === 'random' || id === 'clutter') {
    r()
    r()
    const i = Math.floor(4 * r()),
      j = (i + 1 + Math.floor(3 * r())) % 4
    const color = ['蓝', '红', '绿', '橙'][seed % 4]
    const p = { x: sites[i].x + (r() - 0.5) * 0.32, y: sites[i].y + (r() - 0.5) * 0.37 }
    add(
      color,
      i,
      {
        base: seed % 7 === 0 ? 0.135 : 0,
        w: 0.082 + 0.016 * r(),
        g: 52 + Math.round(r() * 16),
        mat: color === '橙' ? 'soft' : color === '绿' ? 'fragile' : 'paper',
      },
      p,
    )
    order(color, j, '自动')
    cfg.slip = 0.55 + r() * 1.2
    cfg.terrain = ['混合', '木地板', '瓷砖', '地毯'][seed % 4]
    for (const b of cfg.furniture.slice(6)) {
      b.x += (r() - 0.5) * 0.046
      b.y += (r() - 0.5) * 0.046
    }
    cfg.furniture.push({
      name: '边几',
      x: 3.25 + r() * 0.3,
      y: 0.54 + r() * 0.12,
      w: 0.19 + r() * 0.12,
      h: 0.25,
      z: 0.46,
    })
    if (id === 'clutter') {
      cfg.orders[0].arm = '右臂'
      for (const k of [0, 1, 2, 3])
        if (k !== i && k !== j) {
          add(k % 2 ? '青' : '紫', k, {}, { x: sites[k].x + 0.18 * r(), y: sites[k].y + 0.16 * (r() - 0.5) })
        }
    }
  } else if (id === 'soak') {
    add('蓝', 0)
    for (let i = 0; i < n; i++) order('蓝', i % 2 ? 0 : 3, i % 2 ? '右臂' : '左臂')
  } else if (id === 'ambiguous') {
    add('蓝', 0)
    add('蓝', 0, {}, { x: 2.59, y: 1.4 })
    order('蓝', 3)
  } else if (id === 'replan') {
    add('蓝', 1)
    order('蓝', 3)
    cfg.furniture = cfg.furniture.filter((f) => f.name !== '矮柜')
    cfg.surprise = { x: 3.94, y: 0.76, w: 0.12, h: 1.6, z: 0.8, name: '临时门', at: 23.6 }
  } else {
    add('蓝', 1)
    add('红', 2)
    order('蓝', 3)
    if (id === 'loss') cfg.fault = '定位失效'
    if (id === 'memory') cfg.memory['蓝色方盒'] = { ...sites[0], confidence: 0.94, seen: 1 }
  }
  if (['search', 'memory', 'loss', 'random', 'clutter', 'soak'].includes(id)) {
    cfg.actors.push({
      type: '行人',
      x: 3.78,
      y: 0.56,
      ex: 3.78,
      ey: 2.44,
      start: id === 'search' ? 27.2 : 3.25,
      duration: 4.2,
    })
    cfg.actors.push({
      type: '宠物',
      x: 4.78,
      y: 2.5,
      ex: 6.25,
      ey: 2.5,
      start: id === 'search' ? 60 : 32,
      duration: 2.4,
    })
  }
  return cfg
}
export function validate(c) {
  const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max,
    ok = (p) => num(p.x, 0, 8) && num(p.y, 0, 5.4)
  guard(
    c &&
      Number.isInteger(c.seed) &&
      num(c.slip, 0.2, 2) &&
      ['混合', '木地板', '地毯', '瓷砖'].includes(c.terrain),
    '场景参数无效',
  )
  for (const [k, max] of Object.entries({
    orders: 240,
    items: 24,
    furniture: 80,
    points: 32,
    goals: 4,
    actors: 18,
  }))
    guard(Array.isArray(c[k]) && c[k].length <= max, '无效列表 ' + k)
  guard(
    c.goals.length === 4 &&
      c.orders.length &&
      c.points.length &&
      [...c.goals, ...c.points, c.temp].every(ok) &&
      [...c.goals, c.temp].every((p) => p.h === 0),
    '交付点或搜索点缺失',
  )
  for (const o of c.orders)
    guard(
      typeof o.query === 'string' &&
        o.query.trim() &&
        o.query.length <= 80 &&
        Number.isInteger(o.to) &&
        num(o.to, 0, 3) &&
        ['自动', '左臂', '右臂', '双臂'].includes(o.arm),
      '任务格式错误',
    )
  for (const b of [...c.furniture, ...(c.surprise ? [c.surprise] : [])])
    guard(
      ok(b) &&
        num(b.w, 0.04, 8 - b.x + 0.00001) &&
        num(b.h, 0.04, 5.4 - b.y + 0.00001) &&
        num(b.z, 0.02, 2.6) &&
        typeof b.name === 'string',
      '家具越界',
    )
  guard(clearance(dock, c.furniture) > 0.51, '起点被占用')
  for (const [i, t] of c.items.entries()) {
    guard(
      Object.hasOwn(palette, t.color) &&
        ok(t) &&
        num(t.base, 0, 0.35) &&
        num(t.w, 0.072, 0.12) &&
        num(t.h, 0.065, 0.136) &&
        num(t.g, 20, 180) &&
        ['soft', 'paper', 'fragile', 'slick'].includes(t.mat),
      '物品尺寸、材质或质量无效',
    )
    guard(
      clearance(t, c.furniture) > (t.base ? 0.125 : t.w * 0.72) &&
        dist(dock, t) > 0.49 &&
        !c.items.slice(0, i).some((k) => dist(t, k) < (t.w + k.w) * 0.72),
      '物品重叠或侵入起点',
    )
  }
  for (const a of c.actors)
    guard(
      ok(a) &&
        ok({ x: a.ex, y: a.ey }) &&
        num(a.start, 0, 99999) &&
        num(a.duration, 0.4, 90) &&
        ['宠物', '行人'].includes(a.type),
      '移动路径有误',
    )
  if (c.tray) {
    const [a, b] = c.items
    guard(
      c.items.length === 2 &&
        c.orders.length === 1 &&
        c.orders[0].arm === '双臂' &&
        Math.abs(a.x - b.x) < 0.0001 &&
        Math.abs(a.y - b.y - 0.436) < 0.0001 &&
        c.items.every(
          (t) => t.h === 0.08 && t.w === 0.098 && !t.round && t.base === 0 && t.g === 68 && t.mat === 'paper',
        ),
      '托盘需要两个对齐的标准把手，请同时调整',
    )
  }
  return c
}
export function install(h, c) {
  const ph = h.physics
  for (const t of h.items) ph.world.removeRigidBody(t.body)
  for (const b of h.blocks) ph.world.removeCollider(b, true)
  h.items = []
  h.blocks = []
  h.props = []
  h.world = c.furniture
  h.newWalls = []
  h.scene.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
  h.scene.clear()
  mesh(h.scene, 4, -0.02, -2.7, 8, 0.04, 5.4, 0xe7ceae)
  h.addBlock = (b) => {
    const x = b.x + b.w / 2,
      y = b.y + b.h / 2
    const col = ph.fixed(b.w, b.z, b.h, x, b.z / 2, -y)
    col.setActiveCollisionTypes(R.ActiveCollisionTypes.ALL)
    h.blocks.push(col)
    mesh(h.scene, x, b.z / 2, -y, b.w, b.z, b.h, b.name === '墙' ? 0xbfcfd4 : 0xa58266)
  }
  c.furniture.forEach(h.addBlock)
  for (const o of c.items) {
    if (o.base) {
      const support = { ...rect(o, 0.088), z: o.base, name: '托台' }
      h.props.push(support)
      h.addBlock(support)
    }
    const t = ph.cargo(o, { w: o.w, d: o.w, h: o.h, mass: o.g / 1000, round: o.round })
    const m = mesh(h.scene, o.x, 0, -o.y, o.w, o.h, o.w, palette[o.color], o.round)
    Object.assign(t, { ...o, m, uid: h.items.length + 1 })
    t.body.setTranslation({ x: o.x, y: o.base + o.h / 2 + 0.00015, z: -o.y }, true)
    t.cube.setFriction({ soft: 0.73, paper: 0.63, slick: 0.22, fragile: 0.49 }[o.mat])
    h.items.push(t)
  }
  if (c.tray) {
    const [left, right] = h.items
    const middle = { x: left.x, y: (left.y + right.y) / 2 }
    const deck = ph.cargo(middle, { w: 0.136, d: 0.34, h: 0.012, mass: 0.012 })
    deck.body.setTranslation({ x: middle.x, y: 0.00915, z: -middle.y }, true)
    const rot = { x: 0, y: 0, z: 0, w: 1 }
    for (const [t, k] of [
      [left, -1],
      [right, 1],
    ]) {
      const joint = R.JointData.fixed({ x: 0, y: 0, z: 0.218 * k }, rot, { x: 0, y: -0.031, z: 0 }, rot)
      ph.world.createImpulseJoint(joint, deck.body, t.body, true).setContactsEnabled(false)
    }
    h.deck = { ...deck, m: mesh(h.scene, middle.x, 0.009, -middle.y, 0.136, 0.012, 0.34, 0xa87344) }
  }
  for (let k = 0; k < 70; k++) h.advance()
  h.time = 0
  h.aim({ x: 2.57, y: 1.72, top: 0.12 })
  h.snap()
}
