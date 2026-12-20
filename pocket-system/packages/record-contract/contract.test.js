import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {page,matches,normalizeDomain,validateScalar,checkRevision} from './index.js'
test('shared query vectors and strict inputs',()=>{
 const rows=[{done:false},{done:true},{},{done:null}]
 for (const [domain,expected] of JSON.parse(readFileSync(new URL('vectors.json',import.meta.url),'utf8'))) {
   assert.deepEqual(rows.flatMap((r,i)=>matches(r,normalizeDomain(domain))?[i]:[]),expected)
 }
 for(const bad of [false,42,'oops',[['done','?','']],{done:[]},[{}]]) assert.throws(()=>normalizeDomain(bad))
 assert.throws(()=>normalizeDomain({bad:true},{done:true}))
 assert.deepEqual(page(),{limit:80,offset:0})
 for(const range of [[0],[501],[1,-1],[3.5]])assert.throws(()=>page(...range))
 for(const value of [' ',null])assert.throws(()=>validateScalar('char',value,true,'title'))
 validateScalar('boolean',false,true,'done')
 validateScalar('integer',0,true,'count')
 assert.throws(()=>checkRevision('old','new'),{status:409})
})
