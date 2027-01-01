import { mesh } from './sense34.mjs'
import { badge } from './follow38.mjs'
// Cosmetic millwork and textiles stay within existing furniture or on the floor.
export function furnish(g, c, people) {
  const box = (x, y, z, w, d, h, col, round = false) => mesh(g, x, z, -y, w, h, d, col, round)
  const oak = 0xb77c47,
    walnut = 0x805a40,
    ivory = 0xfff4d7,
    sage = 0x4b8c83,
    ink = 0x27464d
  function plant(x, y, z, s) {
    box(x, y, z + 0.105 * s, 0.22 * s, 0.22 * s, 0.21 * s, ivory, true)
    box(x, y, z + 0.212 * s, 0.18 * s, 0.18 * s, 0.014 * s, walnut, true)
    for (let j = 0; j < 7; j++) {
      const a = (j * Math.PI * 2) / 7
      const leaf = box(
        x + Math.sin(a) * 0.083 * s,
        y + Math.cos(a) * 0.083 * s,
        z + s * (0.32 + 0.04 * (j % 2)),
        0.093 * s,
        0.093 * s,
        0.29 * s,
        [0x3c8261, 0x68a064, 0x285e50][j % 3],
        true,
      )
      leaf.rotation.z = -Math.sin(a) * 0.62
      leaf.rotation.x = -Math.cos(a) * 0.62
    }
  }
  // Sectioned outer walls with tall glazed sections along the north side.
  for (const x of [0, 8]) {
    box(x, 2.7, 0.135, 0.045, 5.4, 0.27, 0xe7ede6)
    box(x, 2.7, 0.279, 0.05, 5.4, 0.016, oak)
  }
  for (const y of [0, 5.4]) {
    box(4, y, 0.105, 8, 0.045, 0.21, 0xede9df)
    box(4, y, 0.217, 8, 0.055, 0.017, oak)
  }
  for (const x of [1.97, 5.95]) {
    box(x, 5.39, 0.88, 3.75, 0.022, 1.33, 0xc0dde0)
    for (const k of [0, 1, 2, 3, 4]) box(x - 1.86 + k * 0.93, 5.365, 0.89, 0.046, 0.054, 1.4, ivory)
    for (const z of [0.48, 1.4, 1.59]) box(x, 5.365, z, 3.78, 0.07, 0.055, ivory)
    for (const side of [-1, 1])
      for (let j = 0; j < 4; j++)
        box(x + side * (1.78 - 0.073 * j), 5.28, 0.94, 0.1, 0.1, 1.32, j % 2 ? 0x82a9a5 : 0xa6c7bc, true)
  }
  const rug = (x, y, w, d, col, edge) => {
    box(x, y, 0.002, w, d, 0.002, col)
    for (const sign of [-1, 1]) {
      box(x + sign * (w / 2 - 0.08), y, 0.004, 0.019, d - 0.14, 0.001, edge)
      box(x, y + sign * (d / 2 - 0.08), 0.004, w - 0.14, 0.019, 0.001, edge)
      for (let j = 0; j < 9; j++)
        box(x + sign * (w / 2 + 0.02), y + ((j - 4) * d) / 10, 0.002, 0.055, 0.026, 0.001, edge)
    }
  }
  rug(1.77, 1.5, 1.96, 1.44, 0xc5dad1, ivory)
  rug(2.3, 3.97, 1.72, 1.72, 0xd7ad87, ivory)
  rug(5.95, 4.01, 1.84, 1.43, 0x8daba9, 0xc3e0dc)
  for (let j = 0; j < 8; j++) box(4.2 + j * 0.49, 1.35, 0.002, 0.009, 2.6, 0.001, 0xc9c8b7)
  for (let j = 0; j < 9; j++) box(2 - (j % 3) * 0.5, 0.16 + j * 0.3, 0.001, 0.007, 0.293, 0.002, 0xc7a786)
  // Counter doors, sink and stovetop
  box(5.63, 0.3, 0.665, 1.81, 0.5, 0.044, ivory)
  for (let j = 0; j < 4; j++) {
    box(4.99 + 0.43 * j, 0.562, 0.349, 0.41, 0.019, 0.51, sage)
    box(4.99 + 0.43 * j, 0.586, 0.514, 0.19, 0.023, 0.019, 0xf3c277)
  }
  box(5.16, 0.3, 0.694, 0.46, 0.32, 0.016, 0x79949b)
  box(5.16, 0.3, 0.706, 0.39, 0.25, 0.015, 0x486270)
  box(5.17, 0.135, 0.805, 0.04, 0.04, 0.24, ink, true)
  box(5.17, 0.21, 0.92, 0.034, 0.17, 0.038, ink)
  box(5.98, 0.3, 0.697, 0.52, 0.36, 0.019, ink)
  for (const x of [5.84, 6.12]) box(x, 0.3, 0.715, 0.19, 0.19, 0.02, 0x758581, true)
  plant(6.37, 0.32, 0.69, 0.63)
  // Bedroom, desk and books
  box(0.51, 3.76, 0.439, 0.862, 0.53, 0.048, 0x518783)
  for (const x of [0.29, 0.71]) box(x, 4.81, 0.494, 0.36, 0.34, 0.118, ivory)
  plant(1.66, 5.03, 0.64, 0.73)
  plant(6.82, 5.08, 0.43, 0.78)
  box(6.36, 4.92, 0.449, 0.32, 0.126, 0.021, ink)
  for (let j = 0; j < 6; j++) box(7.615, 3.26 + j * 0.203, 0.85, 0.22, 0.16, 0.025, [ivory, sage, oak][j % 3])
  if (c.table) {
    box(2.6, 1.095, 0.212, 0.19, 0.65, 0.035, 0xe4ae70)
    for (const y of [0.81, 1.38]) for (const x of [2.54, 2.66]) box(x, y, 0.105, 0.026, 0.029, 0.21, walnut)
    for (const k of [1, 3]) {
      const p = c.goals[k]
      box(p.x, p.y, 0.006, 0.38, 0.38, 0.008, k === 1 ? 0x80be9d : 0x83b1db)
      box(p.x + 0.18, p.y, 0.031, 0.017, 0.38, 0.05, ivory)
    }
  }
  if (c.badges)
    people.forEach(([person], i) => {
      badge(person.g, c.badges[i], -0.181, 0.78)
    })
}
