// @ts-check
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * @param {object} run
 * @param {string} outDir
 */
export function writeReports(run, outDir) {
  const jsonPath = join(outDir, 'report.json')
  const mdPath = join(outDir, 'report.md')
  writeFileSync(jsonPath, JSON.stringify(run, null, 2) + '\n', 'utf8')
  writeFileSync(mdPath, toMarkdown(run), 'utf8')
  return { jsonPath, mdPath }
}

/**
 * @param {any} run
 */
export function toMarkdown(run) {
  const lines = []
  lines.push('# UX audit report')
  lines.push('')
  lines.push(`- runId: \`${run.runId}\``)
  lines.push(`- started: ${run.startedAt}`)
  lines.push(`- finished: ${run.finishedAt}`)
  lines.push(`- video default: ${run.videoEnabled ? 'on' : 'off'}`)
  lines.push('')
  const scenarios = Array.isArray(run.scenarios) ? run.scenarios : []
  for (const s of scenarios) {
    lines.push(`## ${s.id}`)
    lines.push('')
    lines.push(`- status: **${s.status}**`)
    if (s.video == null) lines.push('- video: _(disabled)_')
    else if (typeof s.video === 'string') lines.push(`- video: [${s.video}](${s.video})`)
    else if (s.video && s.video.failed)
      lines.push(`- video: failed — ${s.video.reason || 'unknown'}`)
    if (s.scores) {
      lines.push(
        `- scores: clarity ${s.scores.clarity}/5 · steps ${s.scores.stepBurden}/5 · recovery ${s.scores.errorRecovery}/5`,
      )
      if (s.scores.rationale) lines.push(`- rationale: ${s.scores.rationale}`)
    }
    if (Array.isArray(s.findings) && s.findings.length) {
      lines.push('')
      lines.push('Findings:')
      for (const f of s.findings) {
        lines.push(`- **[${f.severity}]** ${f.title} — ${f.evidence || ''} (\`${f.heuristic || ''}\`)`)
      }
    }
    if (Array.isArray(s.nav_trace) && s.nav_trace.length) {
      lines.push('')
      lines.push('<details><summary>nav_trace</summary>')
      lines.push('')
      lines.push('```')
      for (const step of s.nav_trace.slice(0, 40)) {
        lines.push(typeof step === 'string' ? step : JSON.stringify(step))
      }
      lines.push('```')
      lines.push('')
      lines.push('</details>')
    }
    lines.push('')
  }
  return lines.join('\n')
}
