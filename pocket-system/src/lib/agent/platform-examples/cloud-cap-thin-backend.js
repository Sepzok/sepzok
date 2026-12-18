/**
 * Sepzok platform example: cloud capability thin_backend (retired)
 * Source of truth for Agent tool read_platform_example id=cloud-cap-thin-backend
 *
 * Official cloud-cap processes / thin_backend are retired. Host app backends on
 * the claimed SaaS peer instead (peer-fn-room).
 */

async function main() {
  throw new Error(
    '官方 cloud-cap thin_backend / processes 已退役（cloud_library_retired）。请在 peer 上跑应用后台；读 peer-fn-room。',
  )
}

main().catch(function (err) {
  var el = document.getElementById('out')
  if (el) el.textContent = String(err && err.message ? err.message : err)
})
