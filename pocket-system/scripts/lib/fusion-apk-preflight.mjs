/**
 * Offline gate before a domestic carrier-login device test.
 * Checks applicationId, release cert MD5, fusion native + JS, optional live token.
 *
 * Usage:
 *   node scripts/lib/fusion-apk-preflight.mjs <path-to.apk> [--token]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
const EXPECTED_PACKAGE = 'com.sepzok.app'
const EXPECTED_CERT_MD5 = '76640293ac727765c58e4c5ad81500d7'

function apiBase() {
  const base = String(process.env.SEPZOK_API_BASE || '').trim().replace(/\/$/, '')
  if (!base) throw new Error('SEPZOK_API_BASE is unset')
  return base
}

function findApksigner() {
  const home =
    process.env.ANDROID_HOME ||
    process.env.ANDROID_SDK_ROOT ||
    join(process.env.HOME || '', 'Library/Android/sdk')
  const buildTools = join(home, 'build-tools')
  if (!existsSync(buildTools)) {
    throw new Error(`build-tools not found under ${home}`)
  }
  const versions = execFileSync('ls', [buildTools], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean)
    .sort()
  const latest = versions.at(-1)
  const bin = join(buildTools, latest, 'apksigner')
  if (!existsSync(bin)) throw new Error(`apksigner missing: ${bin}`)
  return bin
}

function certMd5(apkPath) {
  const apksigner = findApksigner()
  const javaHome = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17'
  const out = execFileSync(apksigner, ['verify', '--print-certs', apkPath], {
    encoding: 'utf8',
    env: {
      ...process.env,
      JAVA_HOME: javaHome,
      PATH: `${javaHome}/bin:${process.env.PATH || ''}`,
    },
  })
  const m = out.match(/MD5 digest:\s*([0-9a-fA-F:]+)/)
  if (!m) throw new Error('apksigner did not print MD5 digest')
  return m[1].replace(/:/g, '').toLowerCase()
}

function applicationIdFromMeta(apkPath) {
  const meta = join(dirname(apkPath), 'output-metadata.json')
  if (!existsSync(meta)) return null
  const data = JSON.parse(readFileSync(meta, 'utf8'))
  return data.applicationId || null
}

function scanApk(apkPath) {
  const dir = mkdtempSync(join(tmpdir(), 'fusion-preflight-'))
  try {
    execFileSync(
      'bash',
      [
        '-lc',
        `unzip -qo ${JSON.stringify(apkPath)} 'classes*.dex' 'assets/*' -d ${JSON.stringify(dir)}; unzip -qo ${JSON.stringify(apkPath)} 'lib/*' -d ${JSON.stringify(dir)} 2>/dev/null || true`,
      ],
      { stdio: 'pipe' },
    )
    const hasFusionCore =
      execFileSync(
        'bash',
        [
          '-lc',
          `strings ${JSON.stringify(dir)}/classes*.dex 2>/dev/null | rg -m 1 'FusionAuthCore'`,
        ],
        { encoding: 'utf8' },
      ).trim().length > 0

    const jsList = execFileSync(
      'bash',
      [
        '-lc',
        `rg -l 'loginWithFusion|fusionAuthAvailable|/v1/auth/phone/fusion' ${JSON.stringify(dir)}/assets --glob '*.js' 2>/dev/null || true`,
      ],
      { encoding: 'utf8' },
    )
      .trim()
      .split('\n')
      .filter(Boolean)

    const listing = execFileSync('unzip', ['-l', apkPath], { encoding: 'utf8' })
    const hasFusionAarHint =
      /gt4-index-alicom|libumeng|AlicomCaptcha|fusionauth/i.test(listing)

    return {
      hasFusionCore,
      hasFusionJs: jsList.length > 0,
      fusionJsFiles: jsList.map((p) => p.replace(dir + '/', '')),
      hasFusionAarHint,
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function probeToken() {
  const res = await fetch(`${apiBase()}/v1/auth/phone/fusion/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ platform: 'Android', deviceId: '12345678' }),
  })
  const body = await res.json().catch(() => ({}))
  return {
    status: res.status,
    hasToken: typeof body.authToken === 'string' && body.authToken.length > 0,
    tokenLength: typeof body.authToken === 'string' ? body.authToken.length : 0,
    error: body.error || null,
  }
}

async function main() {
  const wantToken = process.argv.includes('--token')
  const apkPath = process.argv.slice(2).find((a) => a !== '--token')
  if (!apkPath || !existsSync(apkPath)) {
    console.error(
      'Usage: node scripts/lib/fusion-apk-preflight.mjs <apk> [--token]',
    )
    process.exit(2)
  }

  const failures = []
  const metaId = applicationIdFromMeta(apkPath)
  if (metaId && metaId !== EXPECTED_PACKAGE) {
    failures.push(
      `output-metadata applicationId=${metaId} (want ${EXPECTED_PACKAGE})`,
    )
  }

  let md5 = null
  try {
    md5 = certMd5(apkPath)
  } catch (err) {
    failures.push(`cert: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (md5 && md5 !== EXPECTED_CERT_MD5) {
    failures.push(
      `cert MD5 ${md5} (want ${EXPECTED_CERT_MD5}; debug builds fail the carrier scheme)`,
    )
  }

  let scan = null
  try {
    scan = scanApk(apkPath)
  } catch (err) {
    failures.push(`scan: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (scan && !scan.hasFusionCore) failures.push('FusionAuthCore missing from dex')
  if (scan && !scan.hasFusionJs) {
    failures.push('fusion JS missing from assets')
  }
  if (scan && !scan.hasFusionAarHint) {
    failures.push('carrier SDK assets missing (likely non-cn region)')
  }

  let token = null
  if (wantToken) {
    token = await probeToken()
    if (token.status !== 200 || !token.hasToken) {
      failures.push(`live token status=${token.status} error=${token.error}`)
    }
  }

  const report = {
    apk: apkPath,
    metaApplicationId: metaId,
    certMd5: md5,
    certOk: md5 === EXPECTED_CERT_MD5,
    ...scan,
    token,
    ok: failures.length === 0,
    failures,
  }
  console.log(JSON.stringify(report, null, 2))
  if (failures.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
