import {test} from 'node:test'
import assert from 'node:assert/strict'
import {naca,dat} from '../src/profile.ts'
test('NACA sections',()=>{
const p=naca('0012')
assert.ok(Math.abs(Math.max(...p.map(v=>v[1]))-.06)<.001)
assert.equal(dat(p.join('\n')).length,129)
assert.throws(()=>dat('empty'))
assert.ok(naca('2412')[32][1]>p[32][1])
})
