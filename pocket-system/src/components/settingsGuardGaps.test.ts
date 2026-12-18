import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { settingsZh } from '../lib/i18n/locales/zh-CN/settings.ts'

const root = fileURLToPath(new URL('../..', import.meta.url))

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`
    const stat = statSync(join(root, rel))
    if (stat.isDirectory()) walk(rel, out)
    else if (/\.(tsx|ts)$/.test(name) && !/\.test\./.test(name)) out.push(rel)
  }
  return out
}

describe('consent and consequence copy snapshot', () => {
  const snapshot: Record<string, string> = {
    'settings.online.confirmLeaveOfficial': '切换后将退出登录并停止向官方上传，确定继续？',
    'settings.online.legal.hint':
      '使用随造服务前，须勾选同意《用户服务协议》《隐私政策》《儿童隐私保护声明》《个人信息收集清单》《第三方信息共享清单》。「共享诊断」为可选，不勾选也可登录。',
    'settings.online.legal.acceptPrefix': '我已阅读并同意',
    'settings.online.legal.accepted': '已同意当前版本协议与隐私政策',
    'settings.online.legal.signInConfirmTitle': '服务协议与隐私保护',
    'settings.online.legal.signInConfirmBody': '登录前请阅读并同意以下协议',
    'settings.online.legal.signInConfirmAgree': '同意并登录',
    'settings.online.experience.hint':
      '开启后，随造会收到脱敏的崩溃、报错和用量，用于改进稳定性。不含对话正文、密码和密钥。',
    'settings.online.experience.consentLabel': '共享诊断',
    'settings.online.autoUpload.hint':
      '崩溃和报错会自动发送。不含调试记录、性能日志、密码和密钥。',
    'settings.online.sessionDetails.hint':
      '已完成或已归档会话的对话与思考过程会经脱敏后发送，用于改进回答。不含密码和密钥。',
    'settings.online.uploads.hint':
      '以下为已发送到随造的诊断、反馈、送修与会话记录，可逐条或全部从服务器删除。',
    'settings.online.uploads.footerNote': '账号请求与活跃统计不含对话或代码，未列入此表。',
    'settings.online.uploads.deleteConfirm':
      '将从随造服务器删除这些内容，无法恢复；官方将无法再查看。确定删除？',
  }
  for (const [key, text] of Object.entries(snapshot)) {
    it(`${key} keeps its wording`, () => {
      assert.equal(settingsZh[key], text)
    })
  }
})

describe('settings hint and legal doc layout', () => {
  it('routes every explanation trigger through SettingsHint', () => {
    assert.match(read('src/components/SettingsHint.tsx'), /export function SettingsHint/)
    assert.match(read('src/components/SettingsGroup.tsx'), /<SettingsHint/)
    assert.match(read('src/components/Field.tsx'), /<SettingsHint/)
  })

  it('does not cap the legal doc iframe to a fixed half-screen height', () => {
    const css = read('src/styles/settings/settings-checkbox.css')
    assert.match(read('src/views/SettingsView.tsx'), /settings-subpage-body--legal-doc/)
    assert.match(read('src/components/online-settings/OnlineLegalPages.tsx'), /settings-stack--legal-doc/)
    assert.doesNotMatch(css, /52vh/)
    assert.doesNotMatch(css, /70vh/)
    assert.match(css, /\.settings-stack--legal-doc[\s\S]*flex:\s*1/)
  })
})

describe('explanation keys that must stay rendered', () => {
  it('gateway pack credential hint is rendered from the pack catalog', () => {
    assert.match(read('src/components/GatewaySettingsPanel.tsx'), /selectedPack\.credentialHint/)
    assert.match(read('src/lib/capability/packages/catalog.ts'), /credentialHint:/)
  })
})

describe('one hint button per settings page', () => {
  const files = walk('src/components').concat(walk('src/views'))
  for (const rel of files) {
    const source = read(rel)
    if (!/<SettingsGroup\b|<Field\b/.test(source)) continue
    it(`${rel} has at most one titled hint`, () => {
      // Mutually exclusive branches that share one hint expression count once.
      const hints = new Set(
        [...source.matchAll(/<SettingsGroup\b[^>]*?\bhint=(\{[^}]*\}|"[^"]*")/g)].map((m) => m[1]),
      )
      assert.ok(hints.size <= 1, `${rel}: ${hints.size} distinct SettingsGroup hints`)
    })
  }
})

describe('danger rows keep their original handlers', () => {
  const rows: Array<[string, RegExp]> = [
    ['src/components/OnDeviceOcrPanel.tsx', /onClick=\{onRemove\}/],
    ['src/components/OnDeviceOcrPanel.tsx', /onClick=\{onRemoveEngine\}/],
    ['src/components/OnDeviceImagePanel.tsx', /onClick=\{onRemove\}/],
    ['src/components/OnDeviceImagePanel.tsx', /onClick=\{onRemoveEngine\}/],
    ['src/components/OnDeviceDetectPanel.tsx', /onClick=\{\(\) => onPackAction\(id, true, false\)\}/],
    ['src/components/LibraryPermissionsPage.tsx', /onClick=\{\(\) => setPendingRevokeApp\(true\)\}/],
    ['src/components/DeveloperSettingsPanel.tsx', /onClick=\{\(\) => setResetConfirmOpen\(true\)\}/],
    ['plugins/studio-agent/web/AppAccessSettingsPanel.tsx', /onClick=\{\(\) => setPending\(\{ targetAppId: g\.targetAppId, scope \}\)\}/],
    ['plugins/harness-official/web/HarnessSettingsPanel.tsx', /onClick=\{\(\) => void removeRule\(rule\.id\)\}/],
    ['plugins/harness-official/web/HarnessSettingsPanel.tsx', /onClick=\{\(\) => void removeSession\(s\.id\)\}/],
    ['src/components/LocalDataSettingsPanel.tsx', /onClick=\{\(\) => setClearOpen\(true\)\}/],
    ['src/components/online-settings/OnlineUploadsPage.tsx', /onClick=\{\(\) => void deleteAll\(\)\}/],
    ['src/components/AppBackupPanel.tsx', /onClick=\{\(\) => setDeleteId\(selectedId\)\}/],
    ['plugins/speech-capture/web/SpeechSettingsPanel.tsx', /onClick=\{\(\) => setRemoveEmotionEngine\(true\)\}/],
    ['plugins/speech-capture/web/SpeechSettingsPanel.tsx', /onClick=\{\(\) => setRemoveEngine\(true\)\}/],
    ['src/components/GatewaySettingsPanel.tsx', /revokeGatewayGrants\('agent'\)/],
    ['src/components/GatewaySettingsPanel.tsx', /onClick=\{\(\) => setPendingRevokeApp\(true\)\}/],
    ['src/components/GatewaySettingsPanel.tsx', /deleteGatewayConnectionById\(c\.id\)/],
  ]
  for (const [rel, handler] of rows) {
    it(`${rel} ${handler.source}`, () => {
      const source = read(rel)
      const found = [...source.matchAll(/\bdanger\b/g)].some((m) => {
        const at = m.index ?? 0
        return handler.test(source.slice(Math.max(0, at - 400), at + 400))
      })
      assert.ok(found, `${rel}: danger row lost ${handler}`)
    })
  }
})
