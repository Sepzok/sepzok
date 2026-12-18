/**
 * Copyable prompts for the DSH cloud folder.
 * Current step is claiming an always-on Sepzok with a connection code.
 */

export type CloudGuideKind = 'local' | 'server'

const LOCAL_PROMPT_ZH = `请认领一台常开的随造，应用库在那台设备上。

1. 在这台电脑的 DSH 项目栏「服务」新建常开的随造
2. 出示连接码
3. 在手机首页「互联」认领，加入我的设备
4. 店招和待办写在这台已认领的设备上。线上根用登录后的随造云地址`

const SERVER_PROMPT_ZH = `请认领一台常开的随造，应用库在那台设备上。

1. 在 DSH 项目栏「服务」新建常开的随造
2. 出示连接码
3. 在手机首页「互联」认领，加入我的设备
4. 店招和待办写在这台已认领的设备上。线上根用登录后的随造云地址`

const LOCAL_PROMPT_EN = `Claim an always-on Sepzok. The app library lives on that device.

1. On this computer, create an always-on Sepzok under DSH Services
2. Show the connection code
3. On the phone, open Linked and claim it into my devices
4. The shop and todos live on that claimed device. The online root is the Sepzok cloud address after sign-in`

const SERVER_PROMPT_EN = `Claim an always-on Sepzok. The app library lives on that device.

1. Create an always-on Sepzok under DSH Services
2. Show the connection code
3. On the phone, open Linked and claim it into my devices
4. The shop and todos live on that claimed device. The online root is the Sepzok cloud address after sign-in`

export function cloudGuidePrompt(
  kind: CloudGuideKind,
  lang?: string,
): string {
  const en = /^en\b/i.test(String(lang || ''))
  if (kind === 'local') return en ? LOCAL_PROMPT_EN : LOCAL_PROMPT_ZH
  return en ? SERVER_PROMPT_EN : SERVER_PROMPT_ZH
}
