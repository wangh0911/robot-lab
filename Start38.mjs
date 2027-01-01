process.env.XIAOLI_EDITION = '38'
process.env.PORT37 = process.env.PORT38 || '8800'
process.env.STORE37 = process.env.STORE38 || 'state/sim38.sqlite'
await import('./Start37.mjs')
