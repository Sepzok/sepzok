/**
 * Sepzok platform example: sepzok.cloud.getApiBase
 * Source of truth for Agent tool read_platform_example id=cloud-api-base
 * Runtime: RunnerFrame stamps the host's resolved online API root.
 *
 * Host cloud.api facade picks one backend:
 * official cloud-function plugin → baked VITE_CLOUD_API_BASE
 * selfhost plugin → the URL the user already set in Settings
 * offline / OSS stub → null
 *
 * Do not ask the user to paste a cloud API URL.
 * Do not hardcode a second host. Missing → tell them to sign in.
 */

function cloudApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    throw new Error('sepzok.cloud is not available here (needs the Sepzok host)')
  }
  var base = String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
  if (!base) throw new Error('Cannot reach the online service. Sign in in Settings first.')
  return base
}

async function cloudGet(path) {
  var res = await fetch(cloudApiBase() + path)
  var data = await res.json()
  if (!res.ok) throw new Error(data.message || data.error || 'Cloud request failed')
  return data
}

void cloudGet
