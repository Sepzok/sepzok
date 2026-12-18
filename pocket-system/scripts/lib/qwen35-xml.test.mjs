import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  parseQwenXmlFunctions,
  parseQwenXmlOrphanParams,
  xmlItems,
} from './qwen35-xml.mjs'

describe('qwen35-xml', () => {
  it('parses qwen3_coder function/parameter blocks', () => {
    const fns = parseQwenXmlFunctions(`<tool_call>
<function=extract>
<parameter=item>
第一条
</parameter>
<parameter=item>
第二条
</parameter>
</function>
</tool_call>`)
    assert.equal(fns.length, 1)
    assert.equal(fns[0].name, 'extract')
    assert.deepEqual(xmlItems(fns[0].params, 'item'), ['第一条', '第二条'])
  })

  it('collects orphan parameter=item when function= is missing', () => {
    assert.deepEqual(
      parseQwenXmlOrphanParams(
        '<tool_call><parameter=item>周四取样</parameter><parameter=item>预算1200</parameter></function></tool_call>',
      ),
      ['周四取样', '预算1200'],
    )
  })

  it('ignores Hermes JSON-in-tool_call', () => {
    const fns = parseQwenXmlFunctions(
      '<tool_call>\n{"name":"extract","arguments":{"item":"x"}}\n</tool_call>',
    )
    assert.deepEqual(fns, [])
  })
})
