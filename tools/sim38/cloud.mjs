import { spawn, spawnSync } from 'node:child_process'
const python = process.env.PYTHON38 || 'python'
export function status() {
  const r = spawnSync(python, ['-X', 'utf8', 'vision38.py', '--status'], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 5000,
  })
  try {
    return JSON.parse(r.stdout)
  } catch {
    return { ready: false, model: '请检查 Python 与视觉配置' }
  }
}
export function provider(frame, query, signal) {
  return new Promise((resolve, reject) => {
    const proc = spawn(python, ['-X', 'utf8', 'vision38.py'], {
      signal,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    const fail = () => reject(Error('视觉服务不可用'))
    proc.stdout.setEncoding('utf8')
    let output = ''
    proc.on('error', fail)
    proc.stdin.on('error', fail)
    proc.stdout.on('data', (buf) => {
      if (output.length < 64000) output += buf.toString()
    })
    proc.on('close', (rc) => {
      try {
        if (rc !== 0) return fail()
        resolve(JSON.parse(output))
      } catch {
        fail()
      }
    })
    proc.stdin.write(JSON.stringify({ query }) + '\n')
    proc.stdin.end(Buffer.from(frame.rgba))
  })
}
