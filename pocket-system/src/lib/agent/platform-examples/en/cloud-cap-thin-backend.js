/**
 * Sepzok platform example: cloud capability thin_backend (retired)
 * Source of truth for Agent tool read_platform_example id=cloud-cap-thin-backend
 *
 * Official cloud-cap processes / thin_backend are retired. Host app backends on
 * the claimed SaaS peer instead (peer-fn-room).
 */

async function main() {
  throw new Error(
    'Official cloud-cap thin_backend / processes are retired (cloud_library_retired). Run app backends on a peer; read peer-fn-room.',
  )
}

main().catch(function (err) {
  var el = document.getElementById('out')
  if (el) el.textContent = String(err && err.message ? err.message : err)
})
