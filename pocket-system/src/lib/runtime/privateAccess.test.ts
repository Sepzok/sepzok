import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { __setHostDialogHandlerForTests as dialog } from '../hostDialog.ts'
import { authorizePrivateAccess } from './privateAccess.ts'

afterEach(() => dialog(null))
function fixture() {
  const frame = new EventTarget() as HTMLIFrameElement
  const ctx = { frame, title: 'Family Faces', current: () => true }
  const request = (method: string, id = 'family', preview = false) =>
    authorizePrivateAccess(ctx, id, preview, method)
  return { ctx, request, frame }
}

test('private data stays closed until the host receives affirmative consent', async () => {
  const { request } = fixture()
  await assert.rejects(request('readPrivate'), /declined/)
  dialog(d => { assert.match(d.body, /Family Faces/); d.resolve('cancel') })
  await assert.rejects(request('readPrivate'), /declined/)
  await assert.rejects(request('writePrivate'), /consent/)
  await assert.rejects(request('removePrivate'), /consent/)
})

test('consent is scoped to one document, app and surface', async () => {
  const { request, frame } = fixture()
  dialog(d => d.resolve('confirm'))
  const session = await request('readPrivate')
  await request('writePrivate')
  await assert.rejects(request('writePrivate', 'other'))
  await assert.rejects(request('writePrivate', 'family', true))
  await assert.rejects(fixture().request('writePrivate'))
  frame.dispatchEvent(new Event('load'))
  assert.equal(session.current(), false)
  await assert.rejects(request('removePrivate'))
  await request('readPrivate')
  const cleared = await request('removePrivate')
  cleared.revoke()
  await assert.rejects(request('writePrivate'))
})

test('a pending dialog cannot authorize a replacement or hidden page', async () => {
  const { request, frame, ctx } = fixture()
  dialog(d => { frame.dispatchEvent(new Event('load')); d.resolve('confirm') })
  await assert.rejects(request('readPrivate'))
  ctx.current = () => false
  await assert.rejects(request('readPrivate'))
})
