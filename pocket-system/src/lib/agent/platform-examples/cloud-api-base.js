/**
 * Sepzok platform example: sepzok.cloud.getApiBase
 * Source of truth for Agent tool read_platform_example id=cloud-api-base
 * Runtime: RunnerFrame stamps the host's resolved online API root.
 *
 * Host cloud.api facade picks one backend:
 * official cloud-function plugin → baked VITE_CLOUD_API_BASE
 * selfhost plugin → the URL the user already set in 设置
 * offline / OSS stub → null
 *
 * Do not ask the user to paste a cloud API URL.
 * Do not hardcode a second host. Missing → tell them to sign in.
 */

function cloudApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    throw new Error('当前环境无 sepzok.cloud（须随造宿主）')
  }
  var base = String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
  if (!base) throw new Error('现在连不上线上服务，请先在设置里登录')
  return base
}

async function cloudGet(path) {
  var res = await fetch(cloudApiBase() + path)
  var data = await res.json()
  if (!res.ok) throw new Error(data.message || data.error || '云端请求失败')
  return data
}

void cloudGet
