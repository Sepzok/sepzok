/**
 * One WebView screencast, many listeners (Hub Live + doc recorder).
 * First startScreencast params win so Hub cannot downgrade an active recording.
 */
export function attachScreencastMux(session) {
  if (session.__screencastMux) return session.__screencastMux
  /** @type {Set<(event: any) => unknown>} */
  const handlers = new Set()
  let live = false

  session.on('Page.screencastFrame', (params) => {
    session
      .send('Page.screencastFrameAck', { sessionId: params.sessionId })
      .catch(() => undefined)
    for (const h of [...handlers]) {
      try {
        h(params)
      } catch {
        /* listener */
      }
    }
  })

  const mux = {
    addFrameHandler(fn) {
      handlers.add(fn)
      return () => handlers.delete(fn)
    },
    async ensureStarted(params) {
      if (live) return
      await session.send('Page.startScreencast', params)
      live = true
    },
    async stopIfIdle() {
      if (handlers.size > 0) return
      if (!live) return
      live = false
      await session.send('Page.stopScreencast').catch(() => undefined)
    },
    get live() {
      return live
    },
    get handlerCount() {
      return handlers.size
    },
  }
  session.__screencastMux = mux
  return mux
}

/**
 * Playwright-shaped CDPSession for Control Center startLive.
 * @param {ReturnType<typeof attachScreencastMux>} mux
 * @param {{ send: Function }} session
 */
export function createPlaywrightCdpSession(mux, session) {
  const offs = []
  return {
    on(event, fn) {
      if (event === 'Page.screencastFrame') {
        offs.push(mux.addFrameHandler(fn))
      }
    },
    async send(method, params) {
      if (method === 'Page.startScreencast') {
        await mux.ensureStarted(params)
        return {}
      }
      if (method === 'Page.stopScreencast' || method === 'Page.screencastFrameAck') {
        return {}
      }
      const r = await session.send(method, params)
      if (r?.error) throw new Error(r.error.message || `${method} failed`)
      return r.result !== undefined ? r.result : {}
    },
    async detach() {
      for (const off of offs) off()
      offs.length = 0
      await mux.stopIfIdle()
    },
  }
}
