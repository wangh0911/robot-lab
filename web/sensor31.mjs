import {addCandidates} from './objects31.mjs'
import { mech as M } from './spec15.mjs'
import * as T from './vendor/three.module.min.js'
import { fuse, refine } from './tof25.mjs'
import { detect } from './vision.mjs'
import { nameOf } from './loads.mjs'

export function poseEye(eye, r) {
  const yaw = r.p.a + (r.pan * Math.PI) / 180,
    tilt = (r.tilt * Math.PI) / 180
  // Render from the physical head. The detector receives only the estimated
  // body pose + measured pan/tilt for back-projection into map coordinates.
  const mount = r.truth ?? r.p
  const offset = M.lens * Math.cos(tilt),
    height = M.headY + M.lens * Math.sin(tilt)
  const bearing = mount.a + (r.pan * Math.PI) / 180
  eye.position.set(
    mount.x + offset * Math.cos(bearing),
    height,
    -mount.y - offset * Math.sin(bearing),
  )
  eye.rotation.set(tilt, mount.a + (r.pan * Math.PI) / 180 - Math.PI / 2, 0, 'YXZ')
  return { x: r.p.x + offset * Math.cos(yaw), y: r.p.y + offset * Math.sin(yaw), yaw, tilt, height }
}
export function makeSensor(renderer, scene) {
  const w = 640,
    h = 400,
    f = (0.5 * h) / Math.tan((21 * Math.PI) / 180)
  const eye = new T.PerspectiveCamera(42, w / h, 0.025, 35)
  const rgba = new Uint8ClampedArray(w * h * 4),
    depth = new Float32Array(w * h)
  const readFrame = renderer.software ? renderer.sensor(w, h) : gpuSensor(renderer, w, h)
  return (r, prepare, canvas) => {
    const pose = poseEye(eye, r)
    prepare(eye)
    readFrame(scene, eye, rgba, depth)
    r.raw31={rgba,depth,w,h,f,pose}
    const sparse=fuse(rgba,depth,w,h,f,pose,r.sensor25)
    const hits=detect(rgba,sparse,w,h,f,pose,r.chassis?.rectangle24)
    for(const hit of hits)refine(hit,rgba,sparse,w,h,f,pose,r.chassis?.rectangle24,r.sensor25)
    r.proposals31=[]
    if(r.catalog31||r.freeVision31)addCandidates(r,hits)
    if (canvas) {
      const ctx = canvas.getContext('2d')
      ctx.putImageData(new ImageData(rgba, w, h), 0, 0)
      ctx.font = 'bold 21px Microsoft YaHei'
      for (const hit of hits) {
        const [x, y, a, b] = hit.rect
        ctx.strokeStyle = '#36ffce'
        ctx.lineWidth = 3
        ctx.strokeRect(x - 3, y - 3, a + 6, b + 6)
        const tx = Math.min(w - 165, x),
          ty = y > 38 ? y - 36 : y + b + 5
        ctx.fillStyle = '#063a39'
        ctx.fillRect(tx, ty, 165, 31)
        ctx.fillStyle = '#9fffe8'
        ctx.fillText(hit.key==='样'?'样品轮廓':nameOf(hit.key) + ' ' + (hit.score * 100).toFixed(0) + '%', tx + 6, ty + 23)
      }
    }
    return hits
  }
}

function gpuSensor(renderer, w, h) {
  const frame = new T.WebGLRenderTarget(w, h, { depthTexture: new T.DepthTexture(w, h) })
  frame.texture.colorSpace = T.SRGBColorSpace
  const packed = new T.WebGLRenderTarget(w, h, { depthBuffer: false })
  const plane = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  // Read back depth at 0.1 mm quantization using an RGBA8 target, avoiding float framebuffer requirements.
  plane.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { depth: { value: frame.depthTexture } },
        vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform highp sampler2D depth;
   varying vec2 st;
   void main(){
     float d=texture2D(depth,st).r;
     float code=floor(min(65535.,10000.*.025*35./(35.-d*(35.-.025)))+.5);
     gl_FragColor=vec4(floor(code/256.)/255.,mod(code,256.)/255.,0.,1.);
   }`,
      }),
    ),
  )
  const raw = new Uint8Array(w * h * 4)
  return (scene, eye, rgba, depth) => {
    if (renderer.getContext().isContextLost()) throw Error('WebGL 上下文已中断')
    try {
      renderer.setRenderTarget(frame)
      renderer.render(scene, eye)
      renderer.readRenderTargetPixels(frame, 0, 0, w, h, raw)
      for (let y = 0; y < h; y++)
        rgba.set(raw.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4)
      renderer.setRenderTarget(packed)
      renderer.render(plane, cam)
      renderer.readRenderTargetPixels(packed, 0, 0, w, h, raw)
    } finally {
      renderer.setRenderTarget(null)
    }
    for (let i = 0; i < w * h; i++) {
      const j = ((h - 1 - Math.floor(i / w)) * w + (i % w)) * 4
      depth[i] = (256 * raw[j] + raw[j + 1]) / 10000
    }

    if (depth[(w * h) >> 1] === 0) throw Error('无法读取相机深度')
  }
}
