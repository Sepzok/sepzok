import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
const folder=process.argv[2]
if (!folder) throw Error('Expected snapshot directory')
const target=resolve(folder)
const files=['index.js','index.d.ts','vectors.json','contract.test.js']
const digests={}
function emit(name,data) {
  const file=join(target,name)
  if(process.argv.includes('--write')) {
    mkdirSync(target,{recursive:true})
    writeFileSync(file,data)
  } else if (!readFileSync(file).equals(Buffer.from(data))) throw Error('Outdated '+file)
}
for (const name of files) {
  const data=readFileSync(new URL(name,import.meta.url))
  digests[name]=createHash('sha256').update(data).digest('hex')
  emit(name,data)
}
emit('manifest.json',JSON.stringify({version:1,source:'pocket-system/packages/record-contract',digests},null,2)+'\n')
