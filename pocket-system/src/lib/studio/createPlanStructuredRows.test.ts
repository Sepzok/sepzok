import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlanPatchFromToolArgs, applyCreatePlanUpdate, hasUsableCreatePlan } from './createPlan.ts'
import { displayPlanGroup } from './createPlanTypes.ts'
import { normalizeChecklistArgs } from './createPlanPatchParse.ts'

const rows = [
  { id: 'p1', label: 'Select dice types', status: 'todo' },
  { id: 'p2', label: 'Show total', status: 'done' },
]
test('structured plans retain model sentences, ids and status', () => {
  for (const plan of [rows, rows.map(row => JSON.stringify(row)), JSON.stringify(rows)]) {
    const patch = createPlanPatchFromToolArgs({ plan })
    assert.deepEqual(patch.items?.map(({ id, label, status }) => ({ id, label, status })), rows)
    const document = applyCreatePlanUpdate(null, patch)
    assert.equal(hasUsableCreatePlan(document), true)
    assert.deepEqual(document.items.map(row => row.label), rows.map(row => row.label))
  }
})
test('label wins over title, malformed plans cannot hide behind groups', () => {
  const plan = [JSON.stringify({ title: 'Dice', label: 'Select dice types' })]
  assert.equal(createPlanPatchFromToolArgs({ plan }).items?.[0].label, 'Select dice types')
  const groups = [{ title: 'UI', items: [{ label: 'Roll' }] }]
  assert.deepEqual(createPlanPatchFromToolArgs({ plan: ['Roll', '{'], groups }), {})
})
test('broken JSON cannot supply even a partial replacement', () => {
  for (const plan of ['[{"label":', ['Roll', '{"id":"p1"'], [{ id: 'p1' }]]) {
    assert.deepEqual(createPlanPatchFromToolArgs({ plan }), {})
  }
})
test('default feature heading follows UI language without rewriting the model plan', () => {
  const source = { title: '功能' }
  assert.equal(displayPlanGroup(source, 'Features').title, 'Features')
  assert.equal(source.title, '功能')
  const model = { title: 'Dice types' }
  assert.equal(displayPlanGroup(model, 'Features'), model)
})


test('numbered checklist survives a mislabelled group, reopen and a completion patch with empty plan', () => {
  const items = rows.map((row, n) => ({ ...row, id: 'i' + (n + 1) }))
  const args = { groups: [{ id: 'g1', kind: 'meta', title: '', items }] }
  const patch = createPlanPatchFromToolArgs(normalizeChecklistArgs(args))
  const duplicate = normalizeChecklistArgs({ ...args, plan: items.map(row => row.label) })
  assert.deepEqual(createPlanPatchFromToolArgs(duplicate), patch)
  const mismatch = { ...args, plan: ['different', items[1].label] }
  assert.equal(normalizeChecklistArgs(mismatch), mismatch)
  const saved = applyCreatePlanUpdate(null, patch)
  assert.equal(saved.groups?.[0].kind, 'region')
  assert.deepEqual(saved.items.map(row => row.label), items.map(row => row.label))
  assert.equal(args.groups[0].kind, 'meta')
  const update = normalizeChecklistArgs({ plan: [], items: items.map(row => ({ ...row, status: 'done' })) })
  const next = applyCreatePlanUpdate(JSON.parse(JSON.stringify(saved)), createPlanPatchFromToolArgs(update))
  assert.deepEqual(next.items.map(row => row.status), ['done', 'done'])
  const group = args.groups[0]
  for (const bad of [
    { groups: [{ ...group, id: 'meta' }] }, { groups: [{ ...group, id: '' }] },
    { groups: [group, group] }, { groups: [{ ...group, items: [items[0], items[0]] }] },
    { groups: [{ ...group, items: [items[0], { id: 'i2', label: ' ' }] }] },
    { plan: [], items: [] }, { plan: ['{'], items }, { plan: false, items },
  ]) assert.equal(normalizeChecklistArgs(bad), bad)
})
