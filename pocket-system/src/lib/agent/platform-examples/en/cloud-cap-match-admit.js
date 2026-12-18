/**
 * Sepzok platform example: cloud capability match admit (not offered)
 * Source of truth for Agent tool read_platform_example id=cloud-cap-match-admit
 *
 * Global stranger match / cross-tenant lobby is explicitly out of product scope.
 * Private rooms belong on your own peer (peer-fn-room), not official cloud-cap.
 */

async function main() {
  throw new Error(
    'No global stranger match / official lobby. Private rooms go on your peer (peer-fn-room), not cloud-cap match.',
  )
}

main().catch(function (err) {
  var el = document.getElementById('out')
  if (el) el.textContent = String(err && err.message ? err.message : err)
})
