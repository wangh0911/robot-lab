// All loads and thermal properties are design hypotheses. Dimensions in mm.
export const fits = [
  ['S03 / S04', '轴承内孔与轴', 10, 10.01, 9.98, 9.99],
  ['S01 / S03', '支承孔与轴承', 22, 22.015, 21.99, 22],
  ['A02 / S04', '夹紧毂装入前', 10.02, 10.04, 9.98, 9.99],
  ['G03 / G06', '双导杆与滑块', 5.1, 5.13, 4.98, 5],
  ['T03 / T06', '轮孔与轮轴', 7.1, 7.15, 6.98, 7],
  ...[0, 1, 2].map((i) => {
    let w = 30 - i * 3.4
    return [
      'W0' + (1 + i) + ' / W0' + (2 + i),
      '腕管宽度方向',
      w - 0.1 - 2 * 1.35,
      w + 0.1 - 2 * 1.25,
      w - 3.5,
      w - 3.3,
    ]
  }),
].map(([id, name, h0, h1, s0, s1]) => [id, name, h0, h1, s0, s1, h0 - s1, h1 - s0])
export function thermal(power = 18, flow = 4, ambient = 35) {
  const conductance = 0.45 + 1.18 * 1006 * flow * 0.000471947
  const tau = 1250 / conductance,
    rise = power / conductance
  const chip = power * 0.4 * 3.5
  return {
    tau,
    air: ambient + rise,
    hot: ambient + rise + chip,
    curve: Array.from(
      { length: 61 },
      (_, i) =>
        ambient + rise * (1 - Math.exp((-60 * i) / tau)) + chip * (1 - Math.exp((-60 * i) / 45)),
    ),
  }
}
export function drive(assembly, grams = 150, mu = 0.45) {
  const kg = grams / 1000,
    g = 9.81,
    factor = 1.5
  const masses = assembly.instances
    .filter((e) => e.side === 1)
    .map((e) => {
      const p = assembly.parts[e.id]
      const m =
        { W05: 0.05, G07: 0.085 }[e.id] ??
        p.vol *
          1e-6 *
          { 钢: 7.85, 铝合金: 2.7, 自润滑料: 1.42, 弹性体: 1.1, 紧固件光杆包络: 7.85 }[p.material]
      return { m, z: e.mat[11], y: 382 - e.mat[7], j: e.joint }
    })
  const sum = (fn) => masses.reduce((acc, e) => acc + fn(e), 0),
    mass = sum((e) => e.m)
  const moment = Array.from({ length: 66 }, (_, a) => {
    const cos = Math.cos((a * Math.PI) / 180),
      sin = Math.sin((a * Math.PI) / 180)
    return (
      ((g * factor) / 1000) *
      (sum((e) => e.m * (cos * e.z + sin * e.y)) + kg * (350 * cos + 135 * sin))
    )
  })
  const peak = Math.max(...moment),
    force = (kg * g * factor) / (2 * mu)
  const lift =
    (kg +
      sum(
        (e) =>
          e.m *
          (e.j === 'hand' || e.j.startsWith('finger')
            ? 1
            : e.j.startsWith('stage')
              ? Number(e.j.at(-1)) / 3
              : 0),
      )) *
    g *
    factor
  const motor = 2.4,
    eta = 0.86
  const delta = (32 * 3) / (2 * Math.PI),
    a = Math.asin(delta / 75)
  return {
    mass,
    peak,
    angle: moment.indexOf(peak),
    motor,
    old: motor * eta * 2,
    capacity: motor * eta * 3,
    force,
    clampTorque: (2 * force * 0.002) / (2 * Math.PI * 0.35),
    lift,
    drum: (lift * 0.008) / 0.7,
    plate: ((mass + kg) * g * factor) / 2,
    belt: 2 * Math.sqrt(75 ** 2 - delta ** 2) + 96 + 2 * a * delta,
    wrap: 180 - (2 * a * 180) / Math.PI,
    seconds: 31 / 2 / 5,
  }
}
