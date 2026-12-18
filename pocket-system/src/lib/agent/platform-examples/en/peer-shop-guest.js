/**
 * Sepzok platform example: shop guest page on a peer
 * Source of truth for Agent tool read_platform_example id=peer-shop-guest
 *
 * Guests open a public HTML page hosted by a light app on the claimed SaaS peer.
 * Not a host cloud-cap / mine supplier API. No typed cloud URL.
 */

function guestPageHtml(shopName) {
  var name = String(shopName || 'Shop').slice(0, 40)
  return [
    '<!DOCTYPE html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + name + '</title>',
    '<body style="font-family:system-ui;padding:24px;max-width:28rem;margin:auto">',
    '<h1>' + name + '</h1>',
    '<p>Leave a message for the shop (stored on this Sepzok peer)</p>',
    '<textarea id="m" rows="4" style="width:100%"></textarea>',
    '<button id="s" type="button">Send message</button>',
    '<p id="ok" hidden>Saved</p>',
    '<script>',
    'document.getElementById("s").onclick=function(){',
    '  var t=document.getElementById("m").value.trim();',
    '  if(!t)return;',
    '  var key="shop-guest:"+Date.now();',
    '  try{localStorage.setItem(key,t)}catch(e){}',
    '  document.getElementById("ok").hidden=false;',
    '};',
    '</script></body></html>',
  ].join('')
}

async function ensureGuestFiles(shopName) {
  if (typeof sepzok === 'undefined' || !sepzok.files) {
    throw new Error('Write files inside a Sepzok host or peer light app')
  }
  await sepzok.files.writeText('guest/index.html', guestPageHtml(shopName))
  return 'guest/index.html'
}
