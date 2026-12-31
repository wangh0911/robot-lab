// Negative fixture only. Make earned seconds unreadable inside the clock's
// own motion check as well as before the navigation timeout check.
import {R6Clock} from '../../web/safer24.mjs'
import assert from 'node:assert/strict'
assert.equal(process.env.SIM24_NEGATIVE,'fixed260')
Object.defineProperty(R6Clock.prototype,'credit',{get(){return 0},set(_) {}})
