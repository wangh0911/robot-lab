// Regenerate portable assemblies and CNC review sketches from the actual SIM 15 model.
import * as T from '../web/vendor/three.module.min.js'
import { makeRobot, poseRobot } from '../web/model.mjs'
import { plates, dxf } from '../web/plates15.mjs'
import { parts, mech } from '../web/spec15.mjs'
import { assess } from '../web/design15.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('../docs/SIM15/', import.meta.url))
mkdirSync(dir, { recursive: true })
const save = (n, s) => writeFileSync(dir + n, s)
for (const p of plates) save(p.id + '.dxf', dxf(p))
save(
  'BOM.csv',
  '\ufeff组件,数量,单件kg,中心高m,前偏m,说明\r\n' + parts.map((a) => a.join(',')).join('\r\n'),
)
const scene = new T.Scene(),
  bot = makeRobot(scene)
const arms = () => [0, 1].map(() => ({ angle: 0, slide: 0, gap: 1 }))
const pose = {
  truth: { x: 0, y: 0, a: -Math.PI / 2 },
  physics: { roll: [0, 0], base: { translation: () => ({ y: mech.hullY }) } },
  arms: arms(),
  time: 0,
  pan: 0,
  tilt: 0,
}
const rows = ['肩角deg,总高mm,宽mm,长mm,夹心高mm,夹心前伸mm']
for (let angle = 0; angle <= 65; angle++) {
  pose.arms.forEach((a) => (a.angle = angle))
  poseRobot(bot, pose)
  const size = new T.Box3().setFromObject(bot.root, true).getSize(new T.Vector3())
  const { grip } = assess(pose)
  rows.push(
    [angle, ...[size.y, size.x, size.z, grip.y, grip.z].map((x) => (x * 1000).toFixed(3))].join(
      ',',
    ),
  )
}
save('envelope.csv', '\ufeff' + rows.join('\r\n'))
const cases = [
  '负载g,上坡deg,加速m_s2,重心高mm,纵向余量mm,侧向余量mm,单边驱动需求Nm,肩峰值Nm,最小附着,检查',
]
for (const payload of [0, 75, 90, 250, 600])
  for (const grade of [0, 5, 10, 25])
    for (const accel of [0.4, 3]) {
      const { y, longitudinal, lateral, drive, peak, traction, warnings } = assess({
        arms: arms(),
        payload,
        grade,
        accel,
      })
      cases.push(
        [
          payload,
          grade,
          accel,
          ...[y * 1000, longitudinal * 1000, lateral * 1000, drive, peak, traction].map((v) =>
            v.toFixed(4),
          ),
          warnings.join(' / ') || '未触发阈值',
        ].join(','),
      )
    }
save('loads.csv', '\ufeff' + cases.join('\r\n'))
pose.arms = arms()
poseRobot(bot, pose)
scene.updateMatrixWorld(true)
const shapes = []
for (const { g } of bot.modules)
  g.traverse((o) => {
    if (!o.isMesh) return
    const geo = o.geometry
    const position = new T.Vector3(),
      quaternion = new T.Quaternion(),
      scale = new T.Vector3()
    o.matrixWorld.decompose(position, quaternion, scale)
    shapes.push({
      group: g.name,
      id: o.name,
      p: position.toArray().map((n) => n * 1000),
      q: quaternion.toArray(),
      dimensions: geo.userData.stock?.map((x, i) => 1000 * x * (scale.toArray()[i] ?? 1)),
      radius: geo.parameters?.radiusTop * 1000,
      h: geo.parameters?.height * 1000,
      color: o.material.color.getHexString(),
    })
  })
save(
  'assembly.json',
  JSON.stringify(
    { units: 'mm, X left, Y up, Z forward, quaternion xyzw', shapes, plates },
    (k, v) => (typeof v === 'number' ? +v.toFixed(8) : v),
    2,
  ),
)
// glTF 2.0, static groups. Reuse accessors and materials for paired parts and tread links.
const gltf = {
  asset: { version: '2.0', generator: 'Xiaoli 650' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [],
  materials: [],
  meshes: [],
  accessors: [],
  bufferViews: [],
  buffers: [],
}
const bin = [],
  cache = new Map()
let offset = 0
function accessor(data, components) {
  if (cache.has(data)) return cache.get(data)
  const { array, count } = data
  const view =
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: array.byteLength }) - 1
  const a = {
    bufferView: view,
    componentType:
      array instanceof Float32Array ? 5126 : array instanceof Uint32Array ? 5125 : 5123,
    type: components === 3 ? 'VEC3' : 'SCALAR',
    count,
  }
  if (components === 3) {
    const b = new T.Box3().setFromBufferAttribute(data)
    a.min = b.min.toArray()
    a.max = b.max.toArray()
  }
  bin.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength))
  offset += array.byteLength
  const pad = -offset & 3
  bin.push(Buffer.alloc(pad))
  offset += pad
  const id = gltf.accessors.push(a) - 1
  cache.set(data, id)
  return id
}
function visit(o) {
  const n = { name: o.name || o.type, matrix: o.matrix.toArray() }
  const id = gltf.nodes.push(n) - 1
  if (o.children.length) n.children = o.children.map(visit)
  if (o.isMesh) {
    const mat = o.material,
      g = o.geometry
    if (!cache.has(mat))
      cache.set(
        mat,
        gltf.materials.push({
          pbrMetallicRoughness: {
            baseColorFactor: [...mat.color.toArray(), 1],
            metallicFactor: mat.metalness ?? 0,
            roughnessFactor: mat.roughness ?? 0.5,
          },
        }) - 1,
      )
    const key = g.id + ':' + mat.id
    if (!cache.has(key)) {
      const primitive = {
        attributes: {
          POSITION: accessor(g.attributes.position, 3),
          NORMAL: accessor(g.attributes.normal, 3),
        },
        material: cache.get(mat),
      }
      if (g.index) primitive.indices = accessor(g.index, 1)
      cache.set(key, gltf.meshes.push({ primitives: [primitive] }) - 1)
    }
    n.mesh = cache.get(key)
  }
  return id
}
visit(bot.root)
gltf.buffers.push({ byteLength: offset })
const json = Buffer.from(JSON.stringify(gltf)),
  padded = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)])
const u = (v) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(v)
  return b
}
save(
  'XL650.glb',
  Buffer.concat([
    Buffer.from('glTF'),
    u(2),
    u(28 + padded.length + offset),
    u(padded.length),
    Buffer.from('JSON'),
    padded,
    u(offset),
    Buffer.from('BIN\0'),
    ...bin,
  ]),
)
console.log(shapes.length, 'parts', gltf.meshes.length, 'mesh types', dir)
