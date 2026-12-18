/**
 * 人工智能生成合成内容标识（GB 45438-2025 + 《人工智能生成合成内容标识办法》）。
 *
 * - 显式标识：界面短标走 i18n `studio.aigc.badgeShort`（中文仍为 “AI生成”）；
 *   脚注文案走 `studio.aigc.footer`。下方 SHORT/FULL 是中文监管用词参考常量，勿直接当 UI。
 * - 隐式标识：导出文件里的 AIGC 扩展字段，结构见国标附录 E：
 *   {"AIGC":{"Label":"1","ContentProducer":…,"ProduceID":…,"ReservedCode1":…,
 *            "ContentPropagator":…,"PropagateID":…,"ReservedCode2":…}}
 *
 * 服务提供者编码（ContentProducer）是运营主体的 27 位编码。Vite 构建经
 * resolveAigcProviderCodeForBake 打进 import.meta.env.VITE_AIGC_PROVIDER_CODE
 *（默认 shipping 常量，见 scripts/lib/aigc-shipping-provider-code.mjs）。
 * 运行时未配置或格式不对时直接抛错，不写假值。
 */

export const AIGC_LABEL_SHORT = 'AI生成'
export const AIGC_LABEL_FULL = '人工智能生成合成'

/** 国标 Label 取值：1 = 属于人工智能生成合成内容。 */
export const AIGC_LABEL_GENERATED = '1'

export type AigcMetadata = {
  Label: typeof AIGC_LABEL_GENERATED
  ContentProducer: string
  ProduceID: string
  ReservedCode1: string
  ContentPropagator: string
  PropagateID: string
  ReservedCode2: string
}

const PROVIDER_CODE_PATTERN = /^[0-9A-Za-z]{27}$/

/** 27 位测试编码（仅测试用，非真实主体编码）。 */
export const AIGC_TEST_PROVIDER_CODE = '001191234567890123456710001'

let providerCodeOverrideForTests: string | null = null

/** 测试钩子：注入服务提供者编码；传 null 回到构建变量。与 setLocaleForTests 同一做法。 */
export function setAigcProviderCodeForTests(code: string | null): void {
  providerCodeOverrideForTests = code
}

/** 唯一来源：构建变量 VITE_AIGC_PROVIDER_CODE。 */
export function readAigcProviderCode(): string {
  const env = (import.meta as ImportMeta & { env?: { VITE_AIGC_PROVIDER_CODE?: string } }).env
  const raw = providerCodeOverrideForTests ?? env?.VITE_AIGC_PROVIDER_CODE
  const code = raw?.trim() ?? ''
  if (!PROVIDER_CODE_PATTERN.test(code)) {
    throw new Error(
      'VITE_AIGC_PROVIDER_CODE 未配置或格式不对：人工智能生成合成内容标识需要 27 位服务提供者编码，导出已停止',
    )
  }
  return code
}

/** 内容制作编号：时间戳（UTC 年月日时分秒）+ 6 字节随机十六进制，全局唯一。 */
export function buildProduceId(exportedAt: string): string {
  const stamp = exportedAt.replace(/\D/g, '').slice(0, 14)
  const random = new Uint8Array(6)
  globalThis.crypto.getRandomValues(random)
  const hex = Array.from(random, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${stamp}-${hex}`
}

/** 导出文件的 AIGC 隐式标识。首次写入时传播要素与制作要素一致（国标附录 E 注 1）。 */
export function buildAigcMetadata(exportedAt: string = new Date().toISOString()): AigcMetadata {
  const producer = readAigcProviderCode()
  const produceId = buildProduceId(exportedAt)
  return {
    Label: AIGC_LABEL_GENERATED,
    ContentProducer: producer,
    ProduceID: produceId,
    ReservedCode1: '',
    ContentPropagator: producer,
    PropagateID: produceId,
    ReservedCode2: '',
  }
}
