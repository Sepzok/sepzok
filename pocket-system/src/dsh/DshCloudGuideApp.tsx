import { useState } from 'react'
import { useT } from '../lib/i18n/react'
import { cloudGuidePrompt, type CloudGuideKind } from './cloudGuidePrompts.ts'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

function ServerPromptDock() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const lang =
    typeof document !== 'undefined' ? document.documentElement.lang : ''
  const kind: CloudGuideKind = 'server'
  const prompt = cloudGuidePrompt(kind, lang)

  return (
    <footer className="dsh-cloud-dock" data-testid="dsh-cloud-guide-server">
      {open ? (
        <div className="dsh-cloud-dock-body">
          <p className="dsh-cloud-dock-note">{t('dsh.cloudGuide.server.body')}</p>
          <pre className="dsh-cloud-guide-prompt" data-testid="dsh-cloud-prompt-server">
            {prompt}
          </pre>
          <div className="dsh-cloud-dock-actions">
            <button
              type="button"
              className="dsh-cloud-guide-copy"
              data-testid="dsh-cloud-copy-server"
              onClick={() => {
                void (async () => {
                  const ok = await copyText(prompt)
                  setCopied(ok)
                  setFailed(!ok)
                  if (ok) window.setTimeout(() => setCopied(false), 2000)
                })()
              }}
            >
              {failed
                ? t('dsh.cloudGuide.copyFailed')
                : copied
                  ? t('dsh.cloudGuide.copied')
                  : t('dsh.cloudGuide.copy')}
            </button>
          </div>
        </div>
      ) : null}
      <div className="dsh-cloud-dock-bar">
        <span className="dsh-cloud-dock-label">{t('dsh.cloudGuide.server.title')}</span>
        <button
          type="button"
          className="dsh-cloud-dock-toggle"
          data-testid="dsh-cloud-prompt-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? t('dsh.cloudGuide.promptCollapse') : t('dsh.cloudGuide.promptExpand')}
        </button>
      </div>
    </footer>
  )
}

function LocalMineRetired() {
  const t = useT()
  return (
    <header className="dsh-cloud-head" data-testid="dsh-cloud-local-switch">
      <div className="dsh-cloud-head-copy">
        <h1 className="dsh-cloud-guide-title">{t('dsh.cloudGuide.title')}</h1>
        <p className="dsh-cloud-lead">{t('dsh.cloudGuide.lead')}</p>
        <p
          className="dsh-cloud-status"
          data-testid="dsh-cloud-local-retired"
          role="status"
        >
          {t('dsh.cloudGuide.local.retired')}
        </p>
      </div>
    </header>
  )
}

/**
 * 汇合面板：本机 mine 启停已退役；常开库走 DSH「服务」连接码。
 * 「我的」右栏由 DshMineAdminApp 组合设备名单 + 本面板。
 */
export function DshCloudGuideApp() {
  return (
    <div className="dsh-cloud-guide" data-testid="dsh-cloud-guide-root">
      <LocalMineRetired />
      <ServerPromptDock />
    </div>
  )
}
