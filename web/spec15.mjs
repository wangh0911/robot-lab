// SI units. Robot axes +X left, +Y up from floor, +Z forward. Design targets, not measured.
export const mech = Object.freeze({
  height: 0.65,
  headY: 0.535,
  lens: 0.07,
  laserY: 0.636,
  laserH: 0.028,
  track: 0.38,
  treadWidth: 0.1,
  trackSpan: 0.28,
  trackR: 0.075,
  pad: 0.01,
  driveRadius: 0.065,
  adjust: 0.008,
  hullX: 0.235,
  hullY: 0.15,
  hullZ: 0.272,
  shoulder: 0.382,
  side: 0.218,
  drop: 0.135,
  reach: 0.35,
  rail: 0.284,
  stroke: 0.218,
  halfClosed: 0.038,
  opening: 0.031,
  finger: 0.005,
  fingerHalfHeight: 0.024,
  fingerHalfLength: 0.033,
  lift: 65,
  pan: 95,
  up: 35,
  down: 45,
  armMass: 0.18,
  armLever: 0.17,
  torque: 1.25,
  wh: 60,
})
const m = mech
export const rest = m.shoulder - m.drop
export const spread = (gap) => m.halfClosed + m.opening * gap
export const armPoint = (angle, slide = 0, reach = m.reach, drop = m.drop) => {
  const a = (angle * Math.PI) / 180
  return {
    y: m.shoulder - (drop + slide) * Math.cos(a) + reach * Math.sin(a),
    z: (drop + slide) * Math.sin(a) + reach * Math.cos(a),
  }
}
export const armTorque = (angle, kg) =>
  9.81 * (kg * armPoint(angle).z + m.armMass * m.armLever * Math.cos((angle * Math.PI) / 180))
// Part, quantity, kg each, centre height and forward displacement, construction / envelope.
export const parts = [
  ['履带与轮系', 2, 1.48, 0.08, 0, '100 宽带 · 280 轮距 · 8 张紧槽'],
  ['减速电机与支座', 2, 0.64, 0.08, -0.14, '37D 外形占位 · 双侧独驱'],
  ['底板与骨架', 1, 1.6, 0.192, 0, '铝板 320×330×4 · 2020 立柱'],
  ['电池抽屉', 1, 1.8, 0.115, 0.018, '220×76×158 · 60 Wh 预算'],
  ['控制与配电', 1, 0.6, 0.232, -0.018, 'ESP32-S3 / 双路驱动 / 降压'],
  ['机壳及横梁', 1, 1.1, 0.302, 0, '打印分片 · 前后可拆盖'],
  ['肩座与驱动', 2, 0.48, m.shoulder, 0, '双支承 · 减速与限位预留'],
  ['摆臂与夹具', 2, m.armMass, 0.274, m.armLever, '轻量化目标 · 伸缩腕与平行夹指'],
  ['云台与头部', 1, 0.84, m.headY, 0, '俯仰框 · 显示窗 · RGB-D'],
  ['传感器和线束', 1, 0.5, 0.42, -0.035, '顶部雷达 · 近距补盲 · 音频'],
]
export const dryMass = parts.reduce((v, [, n, kg]) => v + n * kg, 0)
