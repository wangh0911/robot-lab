// Flat parts seen from tool side. Units mm, origin at centre. Slots specified by centre travel.
const pattern = (x, z, d) => [-x, x].flatMap((a) => [-z, z].map((b) => [a, b, d]))
export const plates = [
  {
    id: 'P01',
    name: '主承板',
    w: 320,
    h: 330,
    t: 4,
    holes: [...pattern(125, 109, 5.5), ...pattern(144, 135, 5.5), ...pattern(84, 60, 4.5)],
  },
  {
    id: 'P02',
    name: '电池托板',
    w: 270,
    h: 330,
    t: 3,
    holes: [...pattern(125, 109, 5.5), ...pattern(94, 45, 4.5)],
  },
  {
    id: 'P03',
    name: '履带侧板',
    w: 356,
    h: 82,
    t: 4,
    holes: [
      [-140, 0, 10],
      [140, 0, 10, 8],
      [-45, -35, 6.5],
      [45, -35, 6.5],
      ...pattern(90, 18, 5.5),
    ],
  },
  {
    id: 'P04',
    name: '肩部横梁盖板',
    w: 320,
    h: 110,
    t: 4,
    holes: [...pattern(142, 38, 5.5), ...pattern(62, 38, 4.5)],
  },
]
export function dxf(p) {
  const out = []
  const put = (...args) => out.push(...args)
  put(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')
  const line = (x, y, a, b) => put(0, 'LINE', 8, 'CUT', 10, x, 20, y, 11, a, 21, b)
  const x = p.w / 2,
    y = p.h / 2
  line(-x, -y, x, -y)
  line(x, -y, x, y)
  line(x, y, -x, y)
  line(-x, y, -x, -y)
  for (const [a, b, d, s] of p.holes) {
    const r = d / 2
    if (!s) put(0, 'CIRCLE', 8, 'CUT', 10, a, 20, b, 40, r)
    else {
      for (const side of [-1, 1]) {
        line(a - s / 2, b + side * r, a + s / 2, b + side * r)
        put(
          0,
          'ARC',
          8,
          'CUT',
          10,
          a + (side * s) / 2,
          20,
          b,
          40,
          r,
          50,
          side === 1 ? 270 : 90,
          51,
          side === 1 ? 90 : 270,
        )
      }
    }
  }
  put(0, 'ENDSEC', 0, 'EOF')
  return out.join('\r\n') + '\r\n'
}
