import { spawn } from 'node:child_process'
import { guard } from '../../web/drive35.mjs'
import { expand, validateProposal } from '../../web/plan39.mjs'
export function call(op, body = {}, test = false) {
  return new Promise((resolve, reject) => {
    const speech = op === 'speech'
    const proc = spawn(
      speech ? 'powershell.exe' : process.env.PYTHON38 || 'python',
      speech
        ? ['-NoProfile', '-NonInteractive', '-File', 'tools/sim39/speech.ps1', ...(test ? ['-TestLoop'] : [])]
        : ['-X', 'utf8', 'assist39.py', op],
      { windowsHide: true, timeout: op === 'plan' ? 24000 : 15000, stdio: ['pipe', 'pipe', 'ignore'] },
    )
    const fail = () =>
      reject(
        Error(
          speech
            ? '未听清或 Windows 中文识别不可用'
            : op === 'plan'
              ? '模型未返回有效计划，保留原指令'
              : '人脸模型不可用，请检查 OpenCV 和模型文件',
        ),
      )
    let data = ''
    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data', (b) => {
      if (data.length < 30000) data += b
    })
    proc.on('error', fail)
    proc.stdin.on('error', fail)
    proc.on('close', (n) => {
      try {
        if (n) return fail()
        resolve(JSON.parse(data))
      } catch {
        fail()
      }
    })
    proc.stdin.end(JSON.stringify(body))
  })
}
export class Assistant {
  constructor(invoke = call) {
    this.invoke = invoke
  }
  verified(id) {
    return this.ok === id && Date.now() < this.until
  }
  async handle(q, s) {
    guard(!this.busy, '正在处理另一个请求')
    const op = q.op
    if (op === 'clear') {
      this.vector = null
      this.ok = null
      return { status: '已删除会话模板' }
    }
    this.busy = true
    try {
      if (op === 'speech') return await this.invoke('speech')
      guard(
        s.mode === 'ready' ||
          s.mode === 'done' ||
          s.mode === 'help' ||
          s.mode === 'stop' ||
          s.mode === 'recover',
        '执行中禁止修改身份或计划',
      )
      if (op === 'plan') {
        expand(q.text)
        const result = await this.invoke('plan', { text: q.text })
        return { text: validateProposal(q.text, result) }
      }
      guard(
        ['enroll', 'verify'].includes(op) && typeof q.jpeg === 'string' && q.jpeg.length < 600000,
        '请求无效',
      )
      this.ok = null
      if (op === 'verify') guard(this.vector, '请先登记本人模板')
      const f = await this.invoke('face', { jpeg: q.jpeg })
      guard(
        f.single && f.vector?.length === 128 && f.vector.every(Number.isFinite),
        '仅允许一张清晰、足够大的正脸',
      )
      if (op === 'enroll') {
        this.vector = f.vector
        return { status: '已登记至当前进程内存' }
      }
      const similarity = f.vector.reduce((sum, v, i) => sum + v * this.vector[i], 0)
      guard(similarity >= 0.48, '未通过人脸复核')
      this.ok = s.id
      this.until = Date.now() + 60000
      return { status: '本计划已匹配 · 60 秒内有效' }
    } finally {
      this.busy = false
    }
  }
}
