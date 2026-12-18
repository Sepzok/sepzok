import type { ConstraintExample } from '../../../src/lib/agent/constraints/types.ts'

/** Agent example body. Stays in this plugin so core packs do not carry it. */
export const mineHostMeshExample: ConstraintExample = {
  id: 'mine-host-mesh',
  title: '我的设备宿主能力网',
  description: 'sepzok.reply.chat；本机优先，否则我的设备；勿手填 origin',
  body: `/**
 * Mine host capability mesh — call engines on another of your devices.
 * Prefer local when truly ready; otherwise a single ready mine peer.
 * Use sepzok.reply.chat (same as local). Do not invent peer origins.
 * Multi-peer: host shows device-name list; answer stays in the app.
 */
;(async () => {
  const reply = window.sepzok && window.sepzok.reply
  if (!reply || typeof reply.chat !== 'function') {
    document.body.textContent = '需要宿主本机对话能力'
    return
  }
  try {
    const result = await reply.chat({
      messages: [{ role: 'user', content: '你好' }],
    })
    const data =
      (result && result.result && result.result.data) ||
      (result && result.data) ||
      result
    const text =
      (data &&
        data.choices &&
        data.choices[0] &&
        data.choices[0].message &&
        data.choices[0].message.content) ||
      (typeof data?.text === 'string' ? data.text : '')
    document.body.textContent =
      typeof text === 'string' && text.trim() ? text.trim() : JSON.stringify(result)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // Next step only: 连上你的设备 / 点选一台 — no envId or RPC jargon.
    document.body.textContent = msg
  }
})()
`,
}

export const mineHostMeshExampleEn = `/**
 * Mine host capability mesh — call engines on another of your devices.
 * Prefer local when truly ready; otherwise a single ready mine peer.
 * Use sepzok.reply.chat (same as local). Do not invent peer origins.
 * Multi-peer: host shows a device-name list; answer stays in the app.
 */
;(async () => {
  const reply = window.sepzok && window.sepzok.reply
  if (!reply || typeof reply.chat !== 'function') {
    document.body.textContent = 'Host on-device chat is required'
    return
  }
  try {
    const result = await reply.chat({
      messages: [{ role: 'user', content: 'Hello' }],
    })
    const data =
      (result && result.result && result.result.data) ||
      (result && result.data) ||
      result
    const text =
      (data &&
        data.choices &&
        data.choices[0] &&
        data.choices[0].message &&
        data.choices[0].message.content) ||
      (typeof data?.text === 'string' ? data.text : '')
    document.body.textContent =
      typeof text === 'string' && text.trim() ? text.trim() : JSON.stringify(result)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // Next step only: connect your device / pick one — no envId or RPC jargon.
    document.body.textContent = msg
  }
})()
`
