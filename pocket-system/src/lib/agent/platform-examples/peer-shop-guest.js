/**
 * Sepzok platform example: shop guest page on a peer
 * Source of truth for Agent tool read_platform_example id=peer-shop-guest
 *
 * Guests open a public HTML page hosted by a light app on the claimed SaaS peer.
 * Not a host cloud-cap / mine supplier API. No typed cloud URL.
 */

function guestPageHtml(shopName) {
  var name = String(shopName || '店招').slice(0, 40)
  return [
    '<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + name + '</title>',
    '<body style="font-family:system-ui;padding:24px;max-width:28rem;margin:auto">',
    '<h1>' + name + '</h1>',
    '<p>留言给店主（存在这台随造 peer 上）</p>',
    '<textarea id="m" rows="4" style="width:100%"></textarea>',
    '<button id="s" type="button">发送留言</button>',
    '<p id="ok" hidden>已记下</p>',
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
    throw new Error('须在随造宿主 / peer 轻应用里写文件')
  }
  await sepzok.files.writeText('guest/index.html', guestPageHtml(shopName))
  return 'guest/index.html'
}
