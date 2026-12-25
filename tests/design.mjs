import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'vite'

const out=await build({logLevel:'silent',build:{write:false,lib:{entry:'src/design.ts',formats:['es']},minify:false}})
const {design}=await import('data:text/javascript,'+encodeURIComponent(out[0].output[0].code))

test('AI output is limited to valid parts',()=>{
 const r=design({name:'X',parts:{Fuselage:{length:9999,width:'big',evil:1},Engines:{type:'Warp',pairs:2.4},Import:{scale:2}}})
 assert.equal(r.parts.Fuselage.length,65)
 assert.equal(r.parts.Fuselage.width,3)
 assert.ok(!('evil' in r.parts.Fuselage))
 assert.equal(r.parts.Engines.type,'Turbofan')
 assert.equal(r.parts.Engines.pairs,2)
 assert.ok(!('Import' in r.parts))
 assert.throws(()=>design({parts:{}}))
})
