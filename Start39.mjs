process.env.XIAOLI_EDITION = '39'
process.env.PORT37 = process.env.PORT39 || '8802'
process.env.STORE37 = process.env.STORE39 || 'state/sim39.sqlite'
await import('./Start37.mjs')
