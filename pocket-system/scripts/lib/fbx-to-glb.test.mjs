import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  replaceGlbNamedImages,
  rocketboxAvatarFolder,
  rocketboxAvatarSlug,
  rocketboxFbxUrl,
  rocketboxGlbImageMap,
  rocketboxTextureUrl,
} from './fbx-to-glb.mjs'

describe('rocketboxAvatarSlug', () => {
  it('accepts official avatar ids', () => {
    assert.equal(rocketboxAvatarSlug('Male_Adult_01'), 'Male_Adult_01')
    assert.equal(rocketboxAvatarSlug('Male_Adult_01.fbx'), 'Male_Adult_01')
  })

  it('rejects paths', () => {
    assert.throws(() => rocketboxAvatarSlug('../x'), /角色名/)
    assert.throws(() => rocketboxAvatarSlug(''), /角色名/)
  })
})

describe('rocketboxFbxUrl', () => {
  it('points at Adults Export fbx', () => {
    assert.equal(
      rocketboxAvatarFolder('Female_Adult_03'),
      'Assets/Avatars/Adults/Female_Adult_03',
    )
    assert.match(
      rocketboxFbxUrl('Male_Adult_01'),
      /Male_Adult_01\/Export\/Male_Adult_01\.fbx$/,
    )
  })
})

describe('rocketbox textures', () => {
  it('maps Male_Adult_01 placeholder images', () => {
    const map = rocketboxGlbImageMap('Male_Adult_01')
    assert.equal(map['Map #1'].file, 'm002_body_color.tga')
    assert.match(
      rocketboxTextureUrl('Male_Adult_01', 'm002_body_color.tga'),
      /Textures\/m002_body_color\.tga$/,
    )
    assert.equal(rocketboxGlbImageMap('Female_Adult_03'), null)
  })

  it('replaces named glb image data URIs', () => {
    const json = JSON.stringify({
      asset: { version: '2.0' },
      images: [{ name: 'Map #1', uri: 'data:image/png;base64,AA==' }],
    })
    const jsonBuf = Buffer.from(json, 'utf8')
    const pad = (4 - (jsonBuf.length % 4)) % 4
    const jsonChunk = Buffer.alloc(8 + jsonBuf.length + pad)
    jsonChunk.writeUInt32LE(jsonBuf.length + pad, 0)
    jsonChunk.write('JSON', 4, 4, 'utf8')
    jsonBuf.copy(jsonChunk, 8)
    jsonChunk.fill(0x20, 8 + jsonBuf.length)
    const header = Buffer.alloc(12)
    header.write('glTF', 0, 4, 'utf8')
    header.writeUInt32LE(2, 4)
    header.writeUInt32LE(12 + jsonChunk.length, 8)
    const dir = mkdtempSync(join(tmpdir(), 'glb-'))
    const src = join(dir, 'in.glb')
    const dest = join(dir, 'out.glb')
    writeFileSync(src, Buffer.concat([header, jsonChunk]))
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    const { replaced } = replaceGlbNamedImages(src, dest, {
      'Map #1': { mime: 'image/png', bytes: png },
    })
    assert.equal(replaced, 1)
    const out = readFileSync(dest)
    assert.equal(out.toString('utf8', 0, 4), 'glTF')
    assert.ok(out.includes(Buffer.from('image/png;base64,')))
  })
})
