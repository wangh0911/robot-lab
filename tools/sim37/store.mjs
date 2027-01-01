import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { initial } from './controller.mjs'
const checksum = (s) => createHash('sha256').update(s).digest('hex')
export function journal(file, seed = initial) {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA locking_mode=EXCLUSIVE;
 PRAGMA synchronous=FULL;
 PRAGMA journal_mode=DELETE;
 CREATE TABLE IF NOT EXISTS checkpoint(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL, digest TEXT NOT NULL);
 BEGIN EXCLUSIVE; COMMIT;`)
  const write = db.prepare('INSERT OR REPLACE INTO checkpoint VALUES(1,?,?)')
  const save = (s) => {
    const raw = JSON.stringify(s)
    write.run(raw, checksum(raw))
  }
  function read() {
    const row = db.prepare('SELECT * FROM checkpoint WHERE id=1').get()
    if (!row) {
      const s = seed()
      save(s)
      return s
    }
    if (checksum(row.body) !== row.digest) throw Error('断点校验失败，保留原库并拒绝启动')
    return JSON.parse(row.body)
  }
  return { read, save, close: () => db.close() }
}
