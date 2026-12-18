import { beforeEach, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  loadStudioRequest, recoverStudioDraft, prepareStudioLogin, cancelStudioLogin, armStudioRequest,
  consumeStudioRequest, takeStudioLogin, waitingForStudioLogin,
} from './studioLogin.ts'
import { takeLoginReturn } from './loginReturn.ts'

const request = {
  appId: 'template', createdAt: 123, text: '换成蓝色', asModify: true,
  images: [{ id: 'a', mime: 'image/png', dataUrl: 'data:image/png;base64,AA==' }],
}
const data = new Map<string, string>()
const rows = new Map<string, unknown>()
const store = {
  async save(id: string, value: unknown) { rows.set(id, value) },
  async load(id: string) { return rows.get(id) as typeof request | undefined },
  async remove(id: string) { rows.delete(id) },
}
beforeEach(async () => {
  rows.clear()
  data.clear()
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    setItem: (k: string, v: string) => data.set(k, v),
    getItem: (k: string) => data.get(k),
    removeItem: (k: string) => data.delete(k),
  } })
  await prepareStudioLogin(request, store)
})
it('resumes once after login, on the original app only', async () => {
  assert.equal(waitingForStudioLogin('template'), true)
  assert.equal(takeStudioLogin(true), undefined)
  takeLoginReturn()
  const ticket = takeStudioLogin(true)!
  assert.ok(!JSON.stringify([...data.values()]).includes(request.text))
  const saved = await loadStudioRequest(ticket, store)
  assert.deepEqual(saved, request)
  assert.equal(takeStudioLogin(true), undefined)
  armStudioRequest(ticket, saved!)
  assert.equal(consumeStudioRequest('other', 123, store), undefined)
  assert.deepEqual(consumeStudioRequest('template', 123, store), request)
  assert.equal(consumeStudioRequest('template', 123, store), undefined)
})
it('does not replay after cancelling and signing in elsewhere', () => {
  cancelStudioLogin(store)
  takeLoginReturn()
  assert.equal(takeStudioLogin(true), undefined)
})
it('does not send after losing the session', () => {
  takeLoginReturn()
  assert.equal(takeStudioLogin(false, store), undefined)
  assert.equal(takeStudioLogin(true), undefined)
})
it('retains text and attachments if startup fails without rearming automatic send', async () => {
  takeLoginReturn()
  assert.ok(takeStudioLogin(true))
  assert.equal(takeStudioLogin(true), undefined)
  assert.equal(await recoverStudioDraft('template', 456, store), undefined)
  const draft = await recoverStudioDraft('template', 123, store)
  assert.deepEqual(draft?.request, request)
  draft?.acknowledge()
  assert.equal(rows.size, 0)
  assert.equal(await recoverStudioDraft('template', 123, store), undefined)
})
it('discards a ticket from a different workspace', () => {
  takeLoginReturn()
  for (const [key, raw] of data) data.set(key, JSON.stringify({ ...JSON.parse(raw), workspace: 'cloud_other' }))
  assert.equal(takeStudioLogin(true, store), undefined)
  assert.equal(rows.size, 0)
})
