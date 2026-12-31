import { deg, names } from './motion12.mjs'
export function trajectory(r) {
  const o = r.o
  const lines = [
    '来源,路线,设定距离m,设定角度deg,半径m,速度上限m_s,右衰减%,右滑移%,时间s,段序,参考X,参考Y,真值X,真值Y,累计真值角度deg,编码X,编码Y,编码角度deg,融合X,融合Y,融合角度deg,编码误差mm,融合误差mm,融合航向误差deg,参考点误差mm,左rpm,右rpm,左PWM千分比,右PWM千分比,左计数,右计数,结果',
  ]
  for (const f of r.frames) {
    const { truth: p, pose: q, raw: b, ref } = f
    lines.push(
      [
        'SIM12',
        names[o.kind],
        o.kind === 'line' ? o.distance : '',
        ['turn', 'arc'].includes(o.kind) ? o.angle : '',
        ['s', 'eight', 'arc'].includes(o.kind) ? o.radius : '',
        o.kind === 'turn' ? '' : o.speed,
        o.loss,
        o.slip,
        f.t.toFixed(2),
        f.i,
        ...[
          ref.x,
          ref.y,
          p.x,
          p.y,
          deg(f.turn),
          b.x,
          b.y,
          deg(b.a),
          q.x,
          q.y,
          deg(q.a),
          1000 * f.rawErr,
          1000 * f.err,
          deg(f.yaw),
          1000 * f.tracking,
          ...f.rpm,
        ].map((v) => v.toFixed(6)),
        ...f.pwm,
        ...f.ticks,
        r.finished ? '完成' : '超时',
      ].join(','),
    )
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}
