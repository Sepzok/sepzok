import { readComponentsCss, readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readLibraryViewSource } from '../../../scripts/lib/read-app-source.mjs'
import {
  isLibrarySurface,
  librarySurfaceFromExtras,
} from '../navHistory.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('librarySurface', () => {
  it('treats a missing extra as manage', () => {
    assert.equal(isLibrarySurface('chats'), true)
    assert.equal(isLibrarySurface('manage'), true)
    assert.equal(isLibrarySurface('use'), false)
    assert.equal(librarySurfaceFromExtras(undefined), 'manage')
    assert.equal(librarySurfaceFromExtras({}), 'manage')
    assert.equal(librarySurfaceFromExtras({ librarySurface: 'chats' }), 'chats')
  })

  it('launcher dock has no create slot; chats list opens via openChatsList', () => {
    const app = read('../../App.tsx')
    const dock = read('../launcher/dockSlots.ts')
    assert.doesNotMatch(app, /if \(id === 'create'\)/)
    assert.doesNotMatch(dock, /id: 'create'/)
    assert.match(app, /openChatsList/)
    assert.match(read('../../app/useAppNavigation.ts'), /const openChatsList = useCallback/)
    assert.doesNotMatch(app, /openCreateChats/)
    const manage = app.slice(app.indexOf("if (id === 'manage')"))
    const manageBranch = manage.slice(0, manage.indexOf("if (id === 'discover')"))
    assert.match(manageBranch, /enterHomeManage/)
    assert.doesNotMatch(manageBranch, /openLibrary\('mine-apps'\)/)
  })

  it('chats list is header compose plus conversations; manage redirects to home', () => {
    const lib = readLibraryViewSource()
    const shelf = read('../../views/library/LibraryAppsShelf.tsx')
    const row = read('../../views/library/AppListRow.tsx')
    const css = readLibraryCss()
    const nav = read('../../app/useAppNavigation.ts')
    assert.match(lib, /librarySurface = 'manage'/)
    assert.match(lib, /const isChats = librarySurface === 'chats'/)
    assert.match(lib, /redirectManageToHome/)
    assert.match(lib, /if \(redirectManageToHome\) \{\s*return null/)
    assert.match(lib, /enterHomeManage\(\)/)
    assert.match(lib, /const manageApps = !isChats/)
    assert.match(lib, /appLayout = isChats \? 'list' : 'grid'/)
    assert.match(lib, /chatsListApps\(/)
    assert.doesNotMatch(lib, /chats_preview_hydrate/)
    assert.match(lib, /showDeleted: false/)
    assert.match(lib, /archivedChatApps/)
    assert.match(lib, /chatsDeleted/)
    assert.match(lib, /library\.chats\.hideDeleted/)
    assert.doesNotMatch(
      lib,
      /appsWithLiveDraft\(\[\.\.\.active, \.\.\.filterArchivedApps\(mineApps\)\], draft\)/,
    )
    assert.match(lib, /isArchived\(app\)/)
    assert.match(lib, /restoreApps\(\[app\.id\]\)/)
    assert.match(lib, /draft\?\.id/)
    assert.match(lib, /filterActiveApps\(mineApps\)/)
    assert.match(lib, /filterLauncherApps\(active\)/)
    assert.doesNotMatch(lib, /TapMode|tapMode/)
    assert.match(lib, /onNewChat=\{isChats \? onCreate : undefined\}/)
    assert.match(lib, /onDeleteChat=\{isChats \? \(ids\) => void doArchive\(ids, true\) : undefined\}/)
    assert.match(lib, /library\.chats\.edit/)
    assert.match(lib, /resolveChatsListGesture/)
    assert.match(lib, /draft=\{isChats \? null : draft\}/)
    assert.match(lib, /draftId=\{isChats \? draft\?\.id \?\? null : null\}/)
    assert.match(lib, /if \(draft && id === draft\.id\)/)
    assert.match(lib, /onOpenDraft\?\.\(\)/)
    assert.match(lib, /onDone=\{leaveLibrary\}/)
    assert.match(lib, /onClick=\{onDone\}/)
    assert.match(lib, /!isChats && !showArchived/)
    assert.match(lib, /isChats && !selectMode/)
    assert.match(lib, /host-page-head-compose/)
    assert.match(lib, /className="chats-compose"/)
    assert.match(lib, /data-guide-target="new-chat"/)
    assert.match(lib, /library\.chats\.new/)
    assert.doesNotMatch(lib, /host-head-icon-btn/)
    assert.doesNotMatch(shelf, /host-row-new-chat/)
    assert.doesNotMatch(shelf, /data-guide-target="new-chat"/)
    assert.doesNotMatch(shelf, /library\.chats\.new/)
    assert.doesNotMatch(shelf, /data-guide-target="voice-chat"/)
    assert.doesNotMatch(shelf, /host-row-pinned/)
    assert.doesNotMatch(shelf, /onOpenVoiceChat/)
    assert.doesNotMatch(lib, /onOpenVoiceChat/)
    const chatLauncher = read('../../views/ChatLauncherPage.tsx')
    assert.doesNotMatch(lib, /LibraryViewVoiceChatGate/)
    assert.doesNotMatch(lib, /isVoiceChatRowId/)
    assert.doesNotMatch(lib, /HostRootVoiceChatPage/)
    assert.doesNotMatch(lib, /VoiceChatPage/)
    assert.match(chatLauncher, /publishHostChatSheet\(true\)\s+onCompatNormalizeScene\?\.\(\)/)
    const app = read('../../App.tsx')
    assert.match(app, /<HostChatContextSheet\s+open=\{hostChatSheetOpen\}\s+svChatScope=\{svChatScope\}/)
    const sheet = read('../../components/HostChatContextSheet.tsx')
    assert.match(
      sheet,
      /svChatScope \? \(\s*<VoiceChatPage presentation="sheet" onBack=\{onClose\} \/>\s*\) : \(\s*<HostRootVoiceChatPage\s+presentation="sheet"/,
    )
    assert.doesNotMatch(nav, /beginNewVoiceChatConversation/)
    assert.match(nav, /voiceChatOpenNavigation/)
    assert.match(shelf, /host-row-title/)
    assert.match(shelf, /host-row-time/)
    assert.match(shelf, /host-row-sub/)
    assert.match(shelf, /!onNewChat/)
    assert.match(shelf, /showChatsEmpty/)
    assert.match(shelf, /library\.chats\.empty/)
    assert.match(shelf, /library\.chats\.showDeleted/)
    assert.match(shelf, /library\.chats\.emptyDeleted/)
    assert.match(shelf, /deletedChatCount === 0/)
    assert.match(shelf, /const chatsSurface = Boolean\(onNewChat\) && !showingDetail/)
    assert.doesNotMatch(shelf, /chatsSurface = Boolean\(onNewChat\) && !showArchived/)
    assert.match(shelf, /host-empty/)
    assert.match(shelf, /!selectMode/)
    assert.match(shelf, /isDraft=\{Boolean\(draftId\) && app\.id === draftId\}/)
    assert.doesNotMatch(css, /host-row-new-chat/)
    assert.doesNotMatch(css, /host-row-icon-plus/)
    assert.doesNotMatch(css, /host-head-icon-btn/)
    assert.match(css, /\.host-page-head-compose\s*\{/)
    assert.match(css, /\.chats-compose\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/s)
    assert.match(css, /\.chats-compose\s*\{[^}]*min-height:\s*44px/s)
    assert.match(row, /library\.chats\.appDeleted/)
    assert.match(nav, /replacePocketView\('library', extras\)/)
    assert.match(nav, /openChatsList/)
    assert.match(
      nav,
      /libraryDetailAppId: id,\s*librarySurface: librarySurfaceRef\.current/s,
    )
    assert.match(nav, /openLibraryPane/)
    assert.match(nav, /libraryPane: 'permissions'/)
    assert.match(lib, /LibraryPermissionsPage/)
    assert.match(lib, /inspect-pick/)
    assert.doesNotMatch(lib, /管理模式/)
    const host = read('../../../e2e/guided-docs/flows/host.js')
    assert.match(host, /async function waitManageSurface/)
    assert.match(host, /library\.apps\.done/)
    assert.match(host, /manage surface must not show new-chat/)
    assert.match(host, /async function waitChatsSurface/)
    assert.match(host, /data-guide-target="new-chat"/)
    assert.match(host, /assertChatsComposeInHead/)
  })

  it('chats tap and library edit open Studio; open still launches the app', () => {
    const lib = readLibraryViewSource()
    const swipe = read('../../app/HostSwipePage.tsx')
    const openRun = read('../../app/useAppOpenRun.ts')
    assert.match(lib, /const manageApps = !isChats/)
    assert.match(
      lib,
      /if \(app && onEditApp && !actionId\) \{[\s\S]*onEditApp\(app\)[\s\S]*return[\s\S]*onOpen\(id, actionId\)/s,
    )
    const libraryBlock = swipe.slice(swipe.indexOf("if (view === 'library')"))
    const libPage = libraryBlock.slice(0, libraryBlock.indexOf("if (view === 'settings')"))
    assert.match(
      libPage,
      /onEditApp=\{\(app\) => openStudio\(app, \{ intent: 'edit', openChat: true \}\)\}/,
    )
    assert.doesNotMatch(libPage, /isPlayGameApp|isDrawDocApp|isVoxelWorldApp/)
    assert.doesNotMatch(libPage, /navigateView\('play'|navigateView\('draw'|navigateView\('voxel'/)
    assert.match(libPage, /onOpen=\{\(id, actionId\) => openRun/)
    assert.match(openRun, /if \(isDrawDocApp\(app\)\)/)
    assert.match(openRun, /if \(isVoxelWorldApp\(app\)\)/)
  })

  it('store rows stack actions under the title without container queries, buttons keep a 44px target', () => {
    const css = readLibraryCss()
    // Chromium 97 has no container queries: the stack is a row modifier, not a width query.
    assert.doesNotMatch(css, /@container|container-type/)
    assert.match(css, /\.store-row--stack\.has-main\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/)
    assert.match(
      readComponentsCss(),
      /\.btn-sm::after\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/,
    )
    const ui = read('../../components/OfficialAppsPanel.tsx')
    assert.match(ui, /store-row--stack/)
  })

  it('root hold opens blank voice chat, not the chats list', () => {
    const app = read('../../App.tsx')
    const voice = app.slice(app.indexOf("if (target.kind === 'voice')"))
    const branch = voice.slice(0, voice.indexOf("if (target.kind === 'app')"))
    assert.match(branch, /openVoiceChat\(\)/)
    assert.doesNotMatch(branch, /openChatsList\(\)/)
    const nav = read('../../app/useAppNavigation.ts')
    assert.doesNotMatch(nav, /openVoiceChat[\s\S]{0,200}librarySurface: 'chats'/s)
    // Leaving to home must reset chats surface so keep-alive does not flash
    // the conversation list under the next VoiceChat enter.
    assert.match(
      nav,
      /next === 'scene' \|\| next === 'home'[\s\S]{0,480}setLibrarySurface\('manage'\)/,
    )
    assert.match(
      nav,
      /'libraryDetailAppId' in extras[\s\S]{0,240}setLibraryDetailAppId/,
    )
    assert.doesNotMatch(
      nav,
      /if \(!readSvChatScope\(\)\) \{\s*openChatsList\(\)/,
    )
    const bind = read('../../lib/launcher/DockHoldSessionBind.tsx')
    assert.doesNotMatch(bind, /talkVoiceChat/)
    const page = read('../../views/library/VoiceChatPage.tsx')
    assert.doesNotMatch(page, /loadVoiceChatMessages|talkVoiceChat/)
    const hold = read('../../lib/mobile/chatHoldHost.ts')
    assert.match(hold, /kind === 'voice'\) return/)
    const under = read('../../components/HomeHoldUnderlay.tsx')
    assert.doesNotMatch(under, /loadVoiceChatMessages/)
  })
})
