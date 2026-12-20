// Public record semantics. No storage, identity or transport dependencies.
export const version = 1
export function invalid(message, field) {
  throw Object.assign(new Error(message), {status:400, code:'store_schema_mismatch', field})
}
export function scalar(value) {
  return value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)
}
export function normalizeDomain(raw, fields) {
  if (raw == null) return []
  if (typeof raw !== 'object') invalid('查询条件格式无效')
  const terms = Array.isArray(raw) ? raw : Object.entries(raw).map(([key,value])=>[key,'=',value])
  return terms.map(term=>{
    if (!Array.isArray(term) || term.length !== 3) invalid('查询条件应包含字段、运算符和值')
    const [key, op, value] = term
    if (typeof key !== 'string' || !key || (fields && key !== 'id' && !Object.prototype.hasOwnProperty.call(fields,key))) invalid('未知查询字段',key)
    if (!['=','!='].includes(op) || !scalar(value)) invalid('查询条件无效',key)
    return [key,op,value]
  })
}
export function matches(row, terms) {
  return terms.every(([key,op,value])=>Object.prototype.hasOwnProperty.call(row,key) && (op === '=' ? row[key] === value : row[key] !== value))
}
export function page(limit=80, offset=0) {
  if(!Number.isSafeInteger(limit) || limit<1 || limit>500 || !Number.isSafeInteger(offset) || offset<0)
    throw Object.assign(new Error('分页范围无效'),{code:'store_limit',status:400})
  return {limit,offset}
}
export function validateScalar(type, value, required, field) {
  if (required && (value == null || (typeof value === 'string' && !value.trim()))) invalid('请填写必填字段 '+field,field)
  if (value === null) return
  const expected = ({char:'string',text:'string',url:'string',blobRef:'string',integer:'number',float:'number'})[type] ?? type
  if (!scalar(value) || typeof value !== expected || (type==='integer' && !Number.isSafeInteger(value))) invalid('字段类型不匹配 '+field,field)
}
export function conflict() {
  return Object.assign(new Error('记录已更新，请核对后再保存'),{code:'record_conflict',status:409})
}
export function checkRevision(actual, expected) {
  if (!actual || typeof expected!=='string' || actual!==expected) throw conflict()
}
