/**
 * Sepzok platform example: My service connect (retired)
 * Source of truth for Agent tool read_platform_example id=mine-connect
 *
 * sepzok-mine:v1 no longer opens an add-service flow.
 * App libraries live on a claimed SaaS peer — see peer-shop-guest / peer-fn-room.
 * Online API root still comes from sepzok.cloud.getApiBase after sign-in.
 */

async function main() {
  throw new Error(
    'My service connect is retired (cloud_library_retired). Use a claimed SaaS peer; read peer-shop-guest / peer-fn-room. The online root is still sepzok.cloud.getApiBase().',
  )
}

main().catch(function (err) {
  var el = document.getElementById('out')
  if (el) el.textContent = String(err && err.message ? err.message : err)
})
