/**
 * Sepzok platform example: status bar themeColor / colorScheme
 * Source of truth for Agent tool read_platform_example id=status-bar-theme
 *
 * Host applies theme when RunView (or Studio preview) opens, and restores the
 * active skin theme on leave. Light apps MUST NOT call SepzokAndroid / system
 * UI APIs from the sandbox iframe — use Studio set_meta only.
 *
 * Default for tools / forms / lists (Studio Agent tool — not app JS):
 *   set_meta({ themeColor: '#f4f6fa', colorScheme: 'light' })
 * Games / night-use immersive only if the brief asks:
 *   set_meta({ themeColor: '#0b1220', colorScheme: 'dark' })
 * Clear / follow skin: set_meta({ themeColor: null, colorScheme: null })
 *
 * themeColor: #RGB / #RRGGBB / #RRGGBBAA
 * colorScheme: 'light' (dark status icons) | 'dark' (light status icons)
 * If colorScheme omitted, host infers from themeColor luminance.
 *
 * App code: paint the page background to match themeColor so the transparent
 * status bar region feels continuous. Fixed headers read
 * var(--safe-t, env(safe-area-inset-top, 0px)) (see mobile-safe-layout).
 */

function mountThemedShell(root, themeColor, colorScheme) {
  root.innerHTML = ''
  root.style.cssText =
    'margin:0;min-height:100dvh;display:flex;flex-direction:column;' +
    'font-family:system-ui,sans-serif;background:' +
    themeColor +
    ';color:' +
    (colorScheme === 'dark' ? '#e8eefc' : '#14201a') +
    ';'

  const header = document.createElement('header')
  header.style.cssText =
    'padding:calc(12px + var(--safe-t, env(safe-area-inset-top, 0px))) 16px 12px;font-weight:600;'
  header.textContent = 'Status-bar theme example'

  const body = document.createElement('main')
  body.style.cssText = 'padding:16px;opacity:.85;line-height:1.5;flex:1;'
  body.textContent =
    'Use set_meta({ themeColor, colorScheme }); host RunView syncs the system status bar on open and restores the skin on leave. Do not call native systemUiRpc in the iframe.'

  root.appendChild(header)
  root.appendChild(body)
}

// After Agent set_meta({ themeColor: '#f4f6fa', colorScheme: 'light' }):
// index.html body: <div id="app"></div>
const app = document.getElementById('app')
if (app) mountThemedShell(app, '#f4f6fa', 'light')
