import R from './vendor/rapier.mjs'
import { Plant } from './plant34.mjs'
import { Flat } from './flat33.mjs'
import { palette, dist } from './sight33.mjs'
import { mesh, buildMask, capture } from './sense34.mjs'
import { homePlan } from './house13.mjs'
export const stations = {
  A: { name: '客厅取物区', x: 2.62, y: 1.98, h: 0 },
  B: { name: '厨房茶几', x: 6.79, y: 1.89, h: 0.32 },
  C: { name: '卧室收货区', x: 2.76, y: 3.73, h: 0 },
  D: { name: '书房收货区', x: 6.77, y: 4.02, h: 0 },
  E: { name: '卧室低台', x: 2.6, y: 4.29, h: 0.135 },
  F: { name: '客厅临时区', x: 2.95, y: 1.26, h: 0 },
  G: { name: '厨房收货区', x: 6.6, y: 1.27, h: 0 },
  H: { name: '书房临时区', x: 6.64, y: 3.31, h: 0 },
  P: { name: '客厅前排', x: 2.35, y: 1.98, h: 0 },
}
export const dock = { x: 1.43, y: 1.57, a: 0 }
export const suites = {
  chain: '连续三件 · 搬开上层',
  block: '前排遮挡 · 先移后取',
  drop: '掉落后拾回',
  transit: '行进中掉落',
  black: '相机持续中断',
  tea: '茶几到卧室',
  low: '低台到厨房',
  stack: '取出下层 · 送书房',
  patrol: '耐久 · 往返搬运',
  soak: '耐久 · 混合故障',
  wrong: '夹后错件 · 拒绝配送',
  blind: '双视角遮挡 · 拒绝配送',
  retry: '相机中断 · 恢复重拍',
  full: '临时区已满',
  route: '通道封闭',
  again: '再次掉落 · 停机',
}
export const work = (k, n = 2) => {
  if (!Object.hasOwn(suites, k) || !Number.isInteger(n) || n < 1 || n > 120) throw Error('工况或数量无效')
  const blue = ['蓝', 'A', 'D'],
    green = ['绿', 'B', 'C'],
    red = ['红', 'E', 'G']
  if (k === 'patrol' || k === 'soak')
    return Array.from({ length: n }, (_, i) => (i % 2 ? ['蓝', 'D', 'A'] : blue))
  if (k === 'chain') return [blue, green, red]
  if (k === 'low') return [red]
  if (k === 'tea') return [green]
  return [blue]
}
export class House extends Plant {
  constructor(kind = 'chain', n = 2) {
    super('basic')
    this.orders = work(kind, n)
    this.mode = kind
    this.places = kind === 'chain' ? { ...stations, A: { ...stations.A, y: 1.64 } } : stations
    const ph = this.physics
    // Remove only the parent lab's fixtures before initializing the home. No scene swap during a mission.
    for (const t of this.items) ph.world.removeRigidBody(t.body)
    for (const c of this.blocks) ph.world.removeCollider(c, true)
    this.scene.traverse((m) => {
      if (m.isMesh) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
    this.scene.clear()
    this.items = []
    this.blocks = []
    this.history = []
    this.primary = null
    this.p = this.truth = { ...dock }
    ph.base.setTranslation({ x: dock.x, y: 0.15, z: -dock.y }, true)
    this.props = []
    this.world = [...homePlan]
    if (kind === 'route') this.world.push({ x: 3.94, y: 0, w: 0.12, h: 5.4, z: 0.7, name: '封闭' })
    const fixed = (x, y, w, d, h, hex) => {
      const c = ph.fixed(w, h, d, x, h / 2, -y)
      c.setActiveCollisionTypes(R.ActiveCollisionTypes.ALL)
      this.blocks.push(c)
      mesh(this.scene, x, h / 2, -y, w, h, d, hex)
    }
    mesh(this.scene, 4, -0.02, -2.7, 8, 0.04, 5.4, 0xe7ceae)
    for (const b of this.world)
      fixed(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, b.z, b.name === '墙' ? 0xc2d5dd : 0xbd9270)
    this.raised = kind === 'chain' ? ['B', 'E'] : kind === 'tea' ? ['B'] : kind === 'low' ? ['E'] : []
    for (const key of this.raised) {
      const s = this.places[key]
      fixed(s.x, s.y, 0.176, 0.176, s.h, 0xb68562)
      this.props.push({ x: s.x - 0.088, y: s.y - 0.088, w: 0.176, h: 0.176 })
    }
    const add = (color, key, w, h, grams, lift = 0, mat = 'paper', round = false) => {
      const s = this.places[key],
        t = ph.cargo(s, { w, d: w, h, mass: grams / 1000, round })
      const m = mesh(this.scene, s.x, 0, -s.y, w, h, w, palette[color], round)
      Object.assign(t, { color, m, h, w, mat, uid: this.items.length + 1 })
      t.cube.setFriction(mat === 'fragile' ? 0.49 : mat === 'soft' ? 0.73 : 0.63)
      t.body.setTranslation({ x: s.x, y: s.h + lift + h / 2 + 0.00015, z: -s.y }, true)
      this.items.push(t)
    }
    if (this.orders.some((o) => o[0] === '蓝')) add('蓝', 'A', 0.098, 0.08, 72)
    if (['chain', 'stack', 'full'].includes(kind)) add('橙', 'A', 0.082, 0.076, 55, 0.08, 'soft')
    if (kind === 'block') add('紫', 'P', 0.096, 0.132, 79)
    if (kind === 'full') add('紫', 'F', 0.096, 0.08, 72)
    if (this.raised.includes('B')) add('绿', 'B', 0.084, 0.094, 62, 0, 'fragile', true)
    if (this.raised.includes('E')) add('红', 'E', 0.084, 0.078, 65)
    this.poseMask = buildMask(this)
    for (let i = 0; i < 70; i++) this.advance()
    this.time = 0
    this.arm = 0
    this.aim({ x: 2.5, y: 1.85, top: 0.13 })
    this.snap()
  }
  snap(aux = false, at = null) {
    if (!this.poseMask) return Flat.prototype.snap.call(this)
    return capture(this, aux, at)
  }
  dispose() {
    this.maskScene.traverse((m) => {
      if (m.isMesh) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
    super.dispose()
  }
}
