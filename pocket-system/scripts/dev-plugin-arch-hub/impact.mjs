/**
 * Turn "which files changed" into "which parts of the architecture are
 * affected", following the plugin mechanism:
 *
 *   code change in a plugin  → plugins that (transitively) require it
 *                            → channels that carry any of them
 *   runtime kernel change    → every plugin and every channel
 *   extension-point removal  → plugins bound to that point
 *   channel list edit        → that channel only (assembly, not code)
 *
 * Code impact and assembly edits stay separate in the result.
 */

/**
 * @param {ReturnType<import('./model.mjs').readArchitecture>} arch
 * @param {any} change result of collectChanges
 */
export function analyzeChange(arch, change) {
  if (!change || change.available === false) return { ...change, impact: null }

  const summary = change.summary
  const byId = new Map(arch.plugins.map((p) => [p.id, p]))
  const channelById = new Map(arch.channels.map((c) => [c.id, c]))
  const blastAll = !!summary.kernel.runtime

  /** @type {Map<string, { id: string, via: { kind: 'plugin' | 'point', id: string }[] }>} */
  const waves = new Map()
  const addWave = (id, via) => {
    const row = waves.get(id) || { id, via: [] }
    if (!row.via.some((v) => v.kind === via.kind && v.id === via.id)) row.via.push(via)
    waves.set(id, row)
  }

  const codeRows = summary.plugins.filter((row) => row.files.length > 0)
  const direct = codeRows.map((row) => {
    const p = byId.get(row.id)
    if (p) for (const dep of p.dependents) addWave(dep, { kind: 'plugin', id: row.id })
    return {
      id: row.id,
      known: !!p,
      pool: p?.pool || row.pool,
      group: row.group,
      parts: row.parts,
      files: row.files,
      contract: row.contract,
      dependents: p ? p.dependents : [],
      channels: p ? p.channels : [],
    }
  })
  const directIds = new Set(direct.map((row) => row.id))

  const points = summary.kernel.points
  for (const pointId of [...(points?.removed || []), ...(points?.policyChanged || [])]) {
    for (const p of arch.plugins) {
      if (p.slots.includes(pointId)) addWave(p.id, { kind: 'point', id: pointId })
    }
  }

  const waveRows = [...waves.values()]
    .filter((row) => !directIds.has(row.id))
    .map((row) => {
      const p = byId.get(row.id)
      return {
        id: row.id,
        pool: p?.pool || 'open',
        group: p?.group || 'other',
        via: row.via,
        channels: p ? p.channels : [],
      }
    })
    .sort((a, b) => a.id.localeCompare(b.id))

  /** @type {Map<string, any[]>} */
  const reasons = new Map()
  const addReason = (channelId, reason) => {
    reasons.set(channelId, [...(reasons.get(channelId) || []), reason])
  }
  if (blastAll) {
    for (const c of arch.channels) addReason(c.id, { type: 'kernel' })
  }
  for (const row of direct) {
    for (const channelId of row.channels) {
      addReason(channelId, { type: 'code', plugin: row.id })
    }
  }
  for (const row of waveRows) {
    for (const channelId of row.channels) {
      addReason(channelId, { type: 'wave', plugin: row.id, via: row.via })
    }
  }

  /** @type {Map<string, { channelId: string, added: string[], removed: string[], edited: boolean }>} */
  const assembly = new Map()
  const assemblyRow = (channelId) => {
    if (!assembly.has(channelId)) {
      assembly.set(channelId, { channelId, added: [], removed: [], edited: false })
    }
    return assembly.get(channelId)
  }
  for (const product of summary.products) {
    for (const item of product.added) assemblyRow(item.channelId).added.push(item.pluginId)
    for (const item of product.removed) assemblyRow(item.channelId).removed.push(item.pluginId)
    for (const channelId of product.channels) {
      const row = assemblyRow(channelId)
      if (!row.added.length && !row.removed.length) row.edited = true
    }
  }

  const order = new Map(arch.channels.map((c, i) => [c.id, i]))
  const channelIds = new Set([...reasons.keys(), ...assembly.keys()])
  const channels = [...channelIds]
    .sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b))
    .map((id) => {
      const meta = channelById.get(id)
      const asm = assembly.get(id)
      return {
        id,
        known: !!meta,
        product: meta?.product || 'commercial',
        platform: meta?.platform || '',
        reasons: reasons.get(id) || [],
        assembly: asm || null,
      }
    })

  const matrixPluginIds = [
    ...new Set([
      ...direct.map((row) => row.id),
      ...waveRows.map((row) => row.id),
      ...[...assembly.values()].flatMap((row) => [...row.added, ...row.removed]),
    ]),
  ].filter((id) => byId.has(id))

  const assemblyMarks = []
  for (const row of assembly.values()) {
    for (const id of row.added) assemblyMarks.push({ plugin: id, channel: row.channelId, mark: 'add' })
    for (const id of row.removed) {
      assemblyMarks.push({ plugin: id, channel: row.channelId, mark: 'remove' })
    }
  }

  return {
    ...change,
    impact: {
      kernel: {
        runtime: blastAll,
        tooling: !!summary.kernel.tooling,
        points,
        files: summary.kernel.files,
        blast: blastAll
          ? { plugins: arch.plugins.length, channels: arch.channels.length }
          : null,
      },
      direct,
      waves: waveRows,
      channels,
      assemblyMarks,
      matrixPluginIds,
      totals: {
        kernel: summary.kernel.touched ? summary.kernel.files.length : 0,
        direct: direct.length,
        waves: waveRows.length,
        channels: channels.length,
        assemblyChannels: assembly.size,
      },
    },
  }
}
