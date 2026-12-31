import { cargo } from './loads.mjs'
import * as T from './vendor/three.module.min.js'
import { group, add, cyl, box } from './model.mjs'
export function loadMesh(g, t) {
  const { w, h, d, round } = cargo[t.key],
    m = group(g)
  if (round) {
    // Open rim, recessed interior, base and a pair of raised bands.
    const profile = [
      [0, -h / 2],
      [w / 2 - 0.004, -h / 2],
      [w / 2, -h / 2 + 0.004],
      [w / 2, h / 2 - 0.002],
      [w / 2 - 0.001, h / 2],
      [w / 2 - 0.004, h / 2],
      [w / 2 - 0.004, -h / 2 + 0.008],
      [0, -h / 2 + 0.008],
    ]
    add(
      m,
      new T.Mesh(
        new T.LatheGeometry(
          profile.map(([x, y]) => new T.Vector2(x, y)),
          48,
        ),
        new T.MeshStandardMaterial({ color: t.hex, side: T.DoubleSide }),
      ),
    )
    cyl(m, 0x5d191e, w / 2 - 0.004, 0.002, 0, -0.039, 0)
    for (const y of [0.05, -0.043]) cyl(m, t.hex, w / 2 + 0.0007, 0.003, 0, y, 0)
    const rim = add(
      m,
      new T.Mesh(
        new T.TorusGeometry(w / 2 - 0.002, 0.002, 8, 48),
        new T.MeshStandardMaterial({ color: 0xffdfc5 }),
      ),
      0,
      h / 2 - 0.002,
      0,
    )
    rim.rotation.x = Math.PI / 2
  } else {
    box(m, t.hex, w, h, d, 0, 0, 0, 0.002)
    if (t.key === '盒') {
      box(m, 0x113d97, w + 0.0005, 0.002, d + 0.0005, 0, 0.013, 0, 0.0005)
      box(m, 0x5da9ff, w + 0.001, 0.009, d + 0.001, 0, 0.019, 0, 0.001)
      box(m, 0xe7f6ff, 0.038, 0.0006, 0.021, 0, h / 2, 0)
      for (const x of [-0.012, -0.009, -0.006, -0.001, 0.002, 0.008, 0.011])
        box(m, 0x284e7b, 0.001, 0.0004, 0.014, x, h / 2 + 0.0004, 0)
    }
  }
  return m
}
