import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  connectionDraftDirty,
  connectionMatchesStored,
} from './connectionDraft.ts'

const saved = { name: 'Relay', baseUrl: 'https://api.example.com', apiKey: 'sk-1' }

describe('connectionDraftDirty', () => {
  it('is clean when the draft equals the saved values', () => {
    assert.equal(connectionDraftDirty({ ...saved }, saved), false)
  })

  it('ignores surrounding whitespace on every field', () => {
    assert.equal(
      connectionDraftDirty(
        { name: '  Relay ', baseUrl: 'https://api.example.com\n', apiKey: ' sk-1' },
        saved,
      ),
      false,
    )
  })

  it('is dirty when the name changes', () => {
    assert.equal(connectionDraftDirty({ ...saved, name: 'Other' }, saved), true)
  })

  it('is dirty when the service address changes', () => {
    assert.equal(
      connectionDraftDirty({ ...saved, baseUrl: 'https://b.example.com' }, saved),
      true,
    )
  })

  it('is dirty when the key changes, without exposing it', () => {
    assert.equal(connectionDraftDirty({ ...saved, apiKey: 'sk-2' }, saved), true)
  })

  it('treats an emptied key against a saved key as dirty', () => {
    assert.equal(connectionDraftDirty({ ...saved, apiKey: '' }, saved), true)
  })
})

describe('connectionMatchesStored', () => {
  it('matches only when the stored record is exactly the draft', () => {
    assert.equal(connectionMatchesStored({ ...saved }, { ...saved }), true)
    assert.equal(
      connectionMatchesStored({ ...saved, apiKey: 'sk-9' }, { ...saved }),
      false,
    )
  })

  it('fails verification when the record is missing', () => {
    assert.equal(connectionMatchesStored({ ...saved }, null), false)
    assert.equal(connectionMatchesStored({ ...saved }, undefined), false)
  })
})
