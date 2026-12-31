// Local, untextured display meshes. No network, script, extension or external buffer loading.
import * as T from './vendor/three.module.min.js'
export function surface(buffer) {
  const v = new DataView(buffer),
    out = []
  if (buffer.byteLength < 20 || buffer.byteLength > 8e6) throw Error('仅支持 8 MB 内的模型')
  const u = (i) => v.getUint32(i, true),
    f = (i) => v.getFloat32(i, true)
  if (u(0) === 0x46546c67) {
    if (u(4) !== 2 || u(8) !== buffer.byteLength || u(16) !== 0x4e4f534a) throw Error('需要 GLB 2.0')
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, u(12))))
    const base = 28 + u(12)
    if (u(base - 4) !== 0x004e4942 || doc.buffers?.length !== 1 || doc.buffers[0].uri)
      throw Error('仅支持单个内嵌二进制缓冲区')
    function read(i, n) {
      const a = doc.accessors[i],
        b = doc.bufferViews[a.bufferView],
        size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]
      if (
        !size ||
        b.buffer !== 0 ||
        a.sparse ||
        !Number.isInteger(a.count) ||
        a.count < 1 ||
        a.count > 120000 ||
        (n === 3
          ? a.type !== 'VEC3' || a.componentType !== 5126
          : a.type !== 'SCALAR' || a.componentType === 5126)
      )
        throw Error('模型格式或面数超限')
      const offset = base + (b.byteOffset || 0) + (a.byteOffset || 0)
      return Array.from({ length: a.count * n }, (_, k) => {
        const j = offset + Math.floor(k / n) * (b.byteStride || n * size) + (k % n) * size
        return n === 3 ? f(j) : size === 4 ? u(j) : size === 2 ? v.getUint16(j, true) : v.getUint8(j)
      })
    }
    for (const p of doc.meshes[0].primitives) {
      if ((p.mode ?? 4) !== 4 || p.extensions) throw Error('需要未压缩三角面')
      const vertices = read(p.attributes.POSITION, 3),
        ids =
          p.indices == null ? Array.from({ length: vertices.length / 3 }, (_, i) => i) : read(p.indices, 1)
      if (out.length + ids.length * 3 > 180000) throw Error('请简化至 2 万三角面内')
      for (const i of ids) out.push(vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2])
    }
  } else if (v.byteLength >= 84 && 84 + 50 * u(80) === v.byteLength) {
    for (let i = 0; i < Math.min(u(80), 20001); i++)
      for (let j = 0; j < 9; j++) out.push(f(96 + i * 50 + j * 4))
  } else {
    const s = new TextDecoder().decode(buffer)
    for (const a of s.matchAll(/vertex\s+([-.+e\d]+)\s+([-.+e\d]+)\s+([-.+e\d]+)/gi)) {
      out.push(+a[1], +a[2], +a[3])
      if (out.length > 180000) break
    }
  }
  return normalized(out)
}
export function normalized(data) {
  if (
    !Array.isArray(data) ||
    !data.length ||
    data.length % 9 ||
    data.length > 180000 ||
    !data.every((n) => Number.isFinite(n) && Math.abs(n) < 1e8)
  )
    throw Error('无效模型或超过 2 万三角面')
  const p = new T.BufferGeometry()
  p.setAttribute('position', new T.Float32BufferAttribute(data, 3))
  p.center()
  p.computeBoundingBox()
  const v = p.boundingBox.getSize(new T.Vector3())
  if (Math.min(v.x, v.y, v.z) < 1e-9) throw Error('模型缺少厚度')
  p.scale(1 / v.x, 1 / v.y, 1 / v.z)
  return Array.from(p.attributes.position.array, (x) => +x.toFixed(5))
}
export function modelMesh(data, color) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(normalized(data), 3))
  geo.computeVertexNormals()
  return new T.Mesh(geo, new T.MeshStandardMaterial({ color, side: T.DoubleSide }))
}
