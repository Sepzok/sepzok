/**
 * Sepzok platform example: invoke an installed light-app action
 * Source of truth for Agent tool read_platform_example id=light-app-action-invoke
 * Runtime: sepzok.capability is injected when this app requested pkg: / light:
 * (paired gateway not required for those routes). User grant first.
 *
 * Studio Agent (not app JS):
 *   list_capabilities — match type:light-app; connectionId is pkg: or light:
 *   update_create_plan({
 *     invokeActions: [{ connectionId: 'pkg:notes', name: 'write', label: '记一笔' }],
 *     items: [{ label: '调用随手记的记一笔' }],
 *   })
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'pkg:notes',
 *       capabilities: ['write'],
 *       optional: true,
 *       description: '随手记 · 记一笔',
 *     }],
 *   })
 * Do not invent pkg ids. Host copies the 动作 chips from invokeActions.
 * Stream invoke is not used for light apps — oneshot invoke only.
 * 只 set_meta requestedCapabilities 不够；应用 JS 必须 sepzok.capability.invoke
 * （把 connectionId 写进代码，或先 listCapabilities 再 invoke）。finish 在写出
 * 写出调用之前会拦住。用户每加一条（语音和手动）都要 invoke；失败要提示用户，
 * 不要空 catch。
 *
 * 互联是增强，应用要能独立使用：对方没装（从没装过，或后来删了）时，应用照常
 * 打开、本应用的功能全部可用。做法：
 *   1. requestedCapabilities 里 pkg: / light: 的行都写 optional: true。打开时不
 *      弹授权，首次真正 invoke 才询问；对方没装时连授权都不会问。finish 会拦
 *      没标 optional 的行。
 *   2. 对方没装时 invoke 以 error.code === 'not_installed' reject。应用自己处理：
 *      联动的那块隐藏或弱化成一行轻提示，不弹错误、不重试、不红字。应用 JS 里
 *      必须出现对这个 code 的判断，finish 会拦。宿主对这个 code 不弹修复提示。
 *      注意 invoke 外面包一层时要把 err.code 带出去，下面的 invokeInstalledAction
 *      就是这样做的。
 *   3. 联动失败不能挡住本应用自己的动作：先完成本应用的事，再 invoke。
 *   4. 其它 code（对方没这个动作、没回应）是真故障，可以给一行提示。
 *
 * 返回值有两种，看 list_capabilities 里那条路线：
 *   returnsResult 不是 true（快捷操作 / 无 handler 的输入口）：
 *     { ok:true, kind:'opened' }，只是交接完成，不含对方的数据。
 *   returnsResult:true（对方带 handler 的输入口，见 light-app-action-provide）：
 *     { ok:true, kind:'result', result:{ type:'data', mimeType, json } }，
 *     result.json 就是对方当场回答的内容，拿来显示即可。想「向对方要数」用这种。
 * 查询路线的 requestedCapabilities.capabilities 写端口 id。对方没回应会 reject，
 * 要提示用户，不要拿缓存或默认值顶替。
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function invokeInstalledAction(connectionId, name, args) {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability（未授权或未注入）')
  }
  try {
    return await sepzok.capability.invoke(connectionId, name, {
      arguments: args || {},
    })
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    var failure = new Error('调用已装动作失败：' + msg)
    failure.code = err && err.code
    throw failure
  }
}

// 本应用自己的动作先做完，联动是附带的；对方没装就当没这回事。
async function pushToPeer(connectionId, name, args) {
  try {
    await invokeInstalledAction(connectionId, name, args)
  } catch (err) {
    if (err.code === 'not_installed') return
    console.warn('联动失败', err)
  }
}

async function demoInvokeFirstLightApp() {
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability')
  }
  var caps = await sepzok.capability.listCapabilities()
  var items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error('还没有已授权的已装动作')
  }
  var first = null
  for (var i = 0; i < items.length; i++) {
    var row = items[i]
    var id = row && (row.connectionId || row.id)
    if (typeof id === 'string' && (id.indexOf('pkg:') === 0 || id.indexOf('light:') === 0)) {
      first = row
      break
    }
  }
  if (!first) throw new Error('列表里没有 pkg: / light: 动作')
  return invokeInstalledAction(first.connectionId || first.id, first.name, {
    text: '买牛奶',
  })
}

async function askInstalledApp(connectionId, name, args) {
  var res = await invokeInstalledAction(connectionId, name, args)
  if (!res || res.kind !== 'result' || !res.result) {
    throw new Error('对方没有给出结果')
  }
  return res.result.json
}

async function showWeekTotal() {
  var box = document.querySelector('#week-total-box')
  try {
    var data = await askInstalledApp('pkg:ledger.spend', 'week-total', {})
    document.querySelector('#week-total').textContent = '¥' + data.total
    box.hidden = false
  } catch (err) {
    // 没装记花销：这块不出现，页面其余照常。
    box.hidden = true
    if (err.code !== 'not_installed') console.warn('查询合计失败', err)
  }
}

void demoInvokeFirstLightApp
void pushToPeer
void showWeekTotal
