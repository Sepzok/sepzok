import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import { describe, it, beforeEach } from 'node:test'
import {
  SESSION_VIEWS_MOBILE_SEATS,
  enterSessionViewsMobileContext,
  getConversationOpenTick,
  getSessionViewsMobileSnapshot,
  getSurfaceOpenTick,
  hostViewForSeat,
  leaveSessionViewsMobileContext,
  leaveSessionViewsMobileHost,
  requestOpenConversationSeat,
  requestOpenSurfaceSeat,
  resetSessionViewsMobileForTests,
  seatForHostView,
  setSessionViewsMobileSeat,
  sessionViewsModeFromSeat,
  shouldSessionViewsBackToNav,
  shouldShowSessionViewsModeSwitch,
} from './mobileSeats.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('sessionViews mobile seats', () => {
  beforeEach(() => {
    resetSessionViewsMobileForTests()
  })

  it('maps three seats onto existing host pages', () => {
    assert.equal(SESSION_VIEWS_MOBILE_SEATS.length, 3)
    assert.equal(hostViewForSeat('nav'), 'home')
    assert.equal(hostViewForSeat('conversation'), 'chat')
    assert.equal(hostViewForSeat('surface'), 'run')
    assert.equal(seatForHostView('home'), 'nav')
    assert.equal(seatForHostView('library'), null)
    assert.equal(seatForHostView('chat'), 'conversation')
    assert.equal(seatForHostView('run'), 'surface')
    assert.equal(seatForHostView('settings'), null)
    assert.equal(seatForHostView('studio'), null)
  })

  it('leaving SV mobile context clears active flag', () => {
    enterSessionViewsMobileContext('nav')
    assert.equal(getSessionViewsMobileSnapshot().active, true)
    leaveSessionViewsMobileContext()
    assert.equal(getSessionViewsMobileSnapshot().active, false)
  })

  it('host leave clears surface then exits context; idle returns false', () => {
    let cleared = 0
    assert.equal(leaveSessionViewsMobileHost(() => {
      cleared += 1
    }), false)
    assert.equal(cleared, 0)
    enterSessionViewsMobileContext('nav')
    assert.equal(leaveSessionViewsMobileHost(() => {
      cleared += 1
    }), true)
    assert.equal(cleared, 1)
    assert.equal(getSessionViewsMobileSnapshot().active, false)
    assert.equal(leaveSessionViewsMobileHost(() => {
      cleared += 1
    }), false)
    assert.equal(cleared, 1)
  })

  it('ships no info-bar leave chrome; nav leaves via system back', () => {
    const info = readFileSync(
      join(here, '../../components/HostHomeInfoBar.tsx'),
      'utf8',
    )
    const chrome = readFileSync(
      join(here, '../mobile/mobileInfoChrome.ts'),
      'utf8',
    )
    const app = readAppSource()
    const nav = readFileSync(join(here, '../../app/useAppNavigation.ts'), 'utf8')
    const zh = readFileSync(join(here, '../i18n/locales/zh-CN/chrome.ts'), 'utf8')
    const en = readFileSync(join(here, '../i18n/locales/en/chrome.ts'), 'utf8')
    assert.doesNotMatch(info, /home-info-leave-sv|onLeaveSessionViews|leaveSv/)
    assert.doesNotMatch(chrome, /onLeaveSessionViews|leaveSv/)
    assert.doesNotMatch(app, /onLeaveSessionViews|home-info-leave-sv|leaveSv/)
    assert.doesNotMatch(zh, /leaveSv|sv\.seat\.leave/)
    assert.doesNotMatch(en, /leaveSv|sv\.seat\.leave/)
    assert.match(nav, /leaveSessionViewsMobileHost\(/)
    assert.match(nav, /clearPeerSpaceSurface\(\)/)
    assert.match(nav, /publishSvChatScope\(null\)/)
    assert.match(nav, /via: 'leaveSessionViews'/)
  })

  it('mode switch on conversation only; run is fullscreen without it', () => {
    assert.equal(shouldShowSessionViewsModeSwitch(true, 'home'), false)
    assert.equal(shouldShowSessionViewsModeSwitch(true, 'library'), false)
    assert.equal(shouldShowSessionViewsModeSwitch(true, 'chat'), true)
    assert.equal(shouldShowSessionViewsModeSwitch(true, 'run'), false)
    assert.equal(shouldShowSessionViewsModeSwitch(false, 'run'), false)
    assert.equal(sessionViewsModeFromSeat('nav'), null)
    assert.equal(sessionViewsModeFromSeat('conversation'), 'conversation')
    assert.equal(sessionViewsModeFromSeat('surface'), 'surface')
    assert.equal(shouldSessionViewsBackToNav('nav'), false)
    assert.equal(shouldSessionViewsBackToNav('conversation'), true)
    assert.equal(shouldSessionViewsBackToNav('surface'), false)
  })

  it('conversation seat host view is the chat launcher, not chats list', () => {
    assert.equal(hostViewForSeat('conversation'), 'chat')
    assert.equal(shouldShowSessionViewsModeSwitch(true, 'chat'), true)
    assert.equal(seatForHostView('chat'), 'conversation')
    assert.equal(seatForHostView('library'), null)
    // SV mode switch / conversationOpenTick must open VoiceChat, never chats list.
    const app = readAppSource()
    assert.match(
      app,
      /conversationOpenTick[\s\S]{0,280}openVoiceChat\(\)/,
    )
    assert.doesNotMatch(app, /openCreateChats/)
    assert.match(
      app,
      /host === 'chat'[\s\S]{0,200}openVoiceChat\(\)/,
    )
    assert.match(app, /openChatsList/)
  })

  it('setSeat keeps context active', () => {
    enterSessionViewsMobileContext('nav')
    setSessionViewsMobileSeat('conversation')
    assert.equal(getSessionViewsMobileSnapshot().active, true)
    assert.equal(getSessionViewsMobileSnapshot().seat, 'conversation')
  })

  it('does not persist active across module reload', async () => {
    enterSessionViewsMobileContext('surface')
    assert.equal(getSessionViewsMobileSnapshot().active, true)
    const fresh = await import(`./mobileSeats.ts?reload=${Date.now()}`)
    assert.equal(fresh.getSessionViewsMobileSnapshot().active, false)
  })

  it('no manual Session Views entry in LibraryView or HomeChatDock', () => {
    const library = readFileSync(join(here, '../../views/LibraryView.tsx'), 'utf8')
    const dock = readFileSync(join(here, '../../components/HomeChatDock.tsx'), 'utf8')
    assert.doesNotMatch(library, /session-views-enter/)
    assert.doesNotMatch(dock, /session-views-enter/)
  })

  it('App has no five-key launcher hide helper or svSeats DEV query', () => {
    const app = readAppSource()
    assert.doesNotMatch(app, /shouldHideLauncherForSessionViews/)
    assert.doesNotMatch(app, /svSeats/)
  })

  it('home leaves Session Views when its active page is not a node', () => {
    const home = readInUseHomeViewSource()
    assert.match(
      home,
      /if \(!paneActive\) return\s+const onNode =[\s\S]{0,160}if \(!onNode\) leaveSessionViewsMobileContext\(\)/,
    )
  })

  it('requestOpenConversationSeat bumps tick and activates conversation', () => {
    resetSessionViewsMobileForTests()
    assert.equal(getConversationOpenTick(), 0)
    requestOpenConversationSeat()
    assert.equal(getSessionViewsMobileSnapshot().active, true)
    assert.equal(getSessionViewsMobileSnapshot().seat, 'conversation')
    assert.equal(getConversationOpenTick(), 1)
  })

  it('requestOpenSurfaceSeat bumps tick and activates surface', () => {
    resetSessionViewsMobileForTests()
    assert.equal(getSurfaceOpenTick(), 0)
    requestOpenSurfaceSeat()
    assert.equal(getSessionViewsMobileSnapshot().active, true)
    assert.equal(getSessionViewsMobileSnapshot().seat, 'surface')
    assert.equal(getSurfaceOpenTick(), 1)
  })

  it('App wires mode switch and keeps launcher on desktop-only nav gate', () => {
    const app = readAppSource()
    assert.match(app, /SessionViewsModeSwitch/)
    assert.match(app, /shouldShowSessionViewsModeSwitch/)
    assert.match(app, /:\s*!isHostUiDesktop\(\)\s*\?\s*null/)
    assert.doesNotMatch(app, /SessionViewsSeatDock/)
    assert.match(app, /pushOverlayBack/)
    assert.match(app, /sv-seats-mode/)
    assert.match(app, /setSessionViewsMobileSeat\('nav'\)/)
  })

  it('phone home still sets has-bottom-nav so chat dock owns safe-bottom', () => {
    const app = readAppSource()
    assert.match(app, /isHostUiMobile/)
    assert.match(
      app,
      /showBottomNavBase=\{[\s\S]*isHostUiMobile\(\)\s*&&\s*view === 'home'/,
    )
  })

  it('mode switch sits below host safe-top', () => {
    const css = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    assert.match(
      css,
      /\.sv-mode-switch \{[^}]*--safe-top/,
    )
  })
})
