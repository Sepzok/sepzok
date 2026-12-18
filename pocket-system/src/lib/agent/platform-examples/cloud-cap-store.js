/**
 * Sepzok platform example: cloud capability storage (retired)
 * Source of truth for Agent tool read_platform_example id=cloud-cap-store
 *
 * Official /v1/cloud-cap/apps|data|processes are retired (HTTP 410).
 * App libraries live on a claimed SaaS peer — see peer-shop-guest / peer-fn-room.
 * Never type a cloud URL. Never fall back to cloud-cap when the peer list is empty.
 */

async function main() {
  throw new Error(
    '官方 cloud-cap 活目录已退役（cloud_library_retired）。请用已认领的 SaaS peer 应用库；读 peer-shop-guest / peer-fn-room。',
  )
}

main().catch(function (err) {
  var el = document.getElementById('out')
  if (el) el.textContent = String(err && err.message ? err.message : err)
})
