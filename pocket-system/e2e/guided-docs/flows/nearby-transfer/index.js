// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions, frameOnly } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('library.menu.nearby')
assertKeyInBothLocales('settings.nearby.send.app')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function nearbyTransferFlow(locale) {
  const nearby = hostCopy(locale, 'library.menu.nearby')
  const sendApp = hostCopy(locale, 'settings.nearby.send.app')
  return {
    id: `nearby-transfer-${locale}`,
    flowId: 'nearby-transfer',
    title: locale === 'en' ? 'Nearby transfer' : '附近互传',
    locale,
    auth: 'session',
    needs: 'nearby',
    chapterTitles: { nearby },
    stepMeta: [
      { stepId: 'open', title: nearby, chapterId: 'nearby' },
      { stepId: 'panel', title: nearby, chapterId: 'nearby' },
      { stepId: 'pick', title: sendApp, chapterId: 'nearby' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'discover').click()
      return {}
    },
    steps: {
      open: clickBracket({
        beforeTitle: nearby,
        clickTitle: nearby,
        afterTitle: nearby,
        getTarget: (page) => page.getByText(nearby).first(),
      }),
      panel: frameOnly({
        title: nearby,
        getTarget: (page) => page.getByText(nearby).first(),
      }),
      pick: defineActions([
        {
          actionId: 'open-send-pick',
          title: sendApp,
          captureStill: true,
          run: async (page) => {
            const row = page.getByRole('button', { name: sendApp }).first()
            try {
              await row.waitFor({ state: 'visible', timeout: 8000 })
            } catch {
              // Empty library disables the row; chrome assert + bytes path still run.
              return {}
            }
            if (await row.isDisabled()) return {}
            await row.click()
            await page.getByRole('dialog', { name: sendApp }).waitFor({
              state: 'visible',
              timeout: 8000,
            })
            const paged = page.locator('.app-pick-apps-frame, .app-pick-list')
            await paged.first().waitFor({ state: 'visible', timeout: 8000 })
            return {}
          },
        },
      ]),
    },
    async assert(page) {
      if ((await page.getByText(nearby).count()) < 1) {
        throw new Error('nearby-transfer: panel chrome missing')
      }
      if ((await page.getByText(sendApp).count()) < 1) {
        throw new Error('nearby-transfer: send-app row missing')
      }
      // Byte-level nearby path (dev host ↔ browser WS): drop first peer, then
      // receive pocket-app packageText. Locks the reconnect + kind contract.
      const transfer = await page.evaluate(async () => {
        const packageText = '{"format":"sepzok-app","name":"E2E附近互传","version":1,"app":{"name":"E2E附近互传","files":{"index.html":"<p>ok</p>"},"entry":"index.html"}}'
        const startRes = await fetch('/__sepzok_nearby/start-send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: 'E2E附近互传.sepzok.json',
            packageText,
          }),
        })
        if (!startRes.ok) {
          throw new Error(`start-send HTTP ${startRes.status}`)
        }
        const started = await startRes.json()
        if (started.kind !== 'pocket-app') {
          throw new Error(`join kind ${started.kind}`)
        }
        const port = started.joinPayload?.port
        const transferId = started.transferId
        const token = started.joinPayload?.token
        if (!port || !transferId || !token) {
          throw new Error('start-send missing join fields')
        }
        const stale = new WebSocket(`ws://127.0.0.1:${port}/`)
        await new Promise((resolve, reject) => {
          stale.addEventListener('open', resolve, { once: true })
          stale.addEventListener('error', () => reject(new Error('stale open failed')), {
            once: true,
          })
        })
        stale.close()
        await new Promise((resolve) => {
          stale.addEventListener('close', resolve, { once: true })
        })
        const ws = new WebSocket(`ws://127.0.0.1:${port}/`)
        ws.binaryType = 'arraybuffer'
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', resolve, { once: true })
          ws.addEventListener('error', () => reject(new Error('receiver open failed')), {
            once: true,
          })
        })
        /** @type {ArrayBuffer[]} */
        const parts = []
        let gotWelcome = false
        let gotDone = false
        let fileMeta = null
        const done = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('receive timeout')), 8000)
          ws.addEventListener('message', (ev) => {
            if (typeof ev.data === 'string') {
              const msg = JSON.parse(ev.data)
              if (msg.type === 'welcome') gotWelcome = true
              if (msg.type === 'file') fileMeta = msg
              if (msg.type === 'done') {
                gotDone = true
                clearTimeout(timer)
                resolve(undefined)
              }
              if (msg.type === 'error') {
                clearTimeout(timer)
                reject(new Error(msg.message || 'transfer error'))
              }
              return
            }
            parts.push(ev.data)
          })
        })
        ws.send(JSON.stringify({ type: 'hello', transferId, token }))
        await done
        ws.close()
        const bytes = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0))
        let offset = 0
        for (const part of parts) {
          bytes.set(new Uint8Array(part), offset)
          offset += part.byteLength
        }
        const text = new TextDecoder().decode(bytes)
        await fetch('/__sepzok_nearby/cancel', { method: 'POST' })
        return {
          gotWelcome,
          gotDone,
          kind: started.kind,
          fileName: fileMeta?.fileName || '',
          text,
        }
      })
      if (!transfer.gotWelcome || !transfer.gotDone) {
        throw new Error('nearby-transfer: bytes path missing welcome/done')
      }
      if (transfer.kind !== 'pocket-app') {
        throw new Error(`nearby-transfer: kind ${transfer.kind}`)
      }
      if (!String(transfer.text).includes('E2E附近互传')) {
        throw new Error('nearby-transfer: packageText missing')
      }
    },
  }
}

module.exports = { nearbyTransferFlow }
