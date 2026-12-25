import {estimate} from '../src/estimates.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const d={span:10,chord:1,taper:1,mass:900,speed:50,clmax:1.5,efficiency:.85,cd0:.023,fuel:180,tsfc:17,total:6,throttle:50}
test('stall balance and drag',()=>{
const v=estimate('Speed',d).metrics['Stall m/s']
assert.ok(Math.abs(.5*1.225*v*v*10*1.5-900*9.80665)<1e-6)
assert.ok(estimate('Drag',d).metrics['Drag N']>350)
assert.equal(estimate('Engine',d).metrics['Thrust kN'],3)
assert.ok(estimate('Performance',d).metrics['Jet range km']>0)
assert.equal(estimate('Performance',{...d,speed:5}).metrics['Jet range km'],undefined)
assert.throws(()=>estimate('Engine',{...d,throttle:110}))
})
