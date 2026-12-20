export const version: 1
export type Term = [string,'='|'!=',string|boolean|number|null]
export function invalid(message:string,field?:string):never
export function scalar(value:unknown):boolean
export function normalizeDomain(raw:unknown, fields?:Record<string,unknown>):Term[]
export function matches(row:Record<string,unknown>,terms:Term[]):boolean
export function page(limit?:unknown,offset?:unknown):{limit:number,offset:number}
export function validateScalar(type:string,value:unknown,required:boolean,field:string):void
export function conflict(): Error & {code:string,status:number}
export function checkRevision(actual:string,expected:unknown):void
