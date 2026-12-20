import { bytesToArrayBuffer } from '../../lib/bytes.ts'
import { PERSONAL_WEB } from '../../lib/personalWeb.ts'
import { getApp } from '../../lib/db'
import { isVoxelWorldApp } from '../../lib/voxel/identity.ts'
import { readVoxelWorldPackage } from '../../lib/voxel/install.ts'
import { actor2dBundleFromPlayerApp, actor2dExportFilename, isActor2dPlayerApp } from '../../lib/actor2d/install.ts'
import { serializeActor2dBundle } from '../../lib/actor2d/package.ts'
import { copyToClipboard, downloadBytes, downloadText, serializePackage } from '../../lib/exportImport'
import { recordAndSoftMessage } from '../../lib/diagnostics/userFacingError'
import { shareBinaryFile, shareTextFile } from '../../lib/shareOutbound'
import type { PocketApp } from '../../types'
import type { useT } from '../../lib/i18n/react'

export function createLibraryTransfers(
  t: ReturnType<typeof useT>,
  setMessage: (message: string) => void,
  setError: (message: string) => void,
) {
  const exportApp = async (listed: PocketApp, mode: 'file' | 'clipboard') => {
    if (PERSONAL_WEB) return
    try {
      const app = await getApp(listed.id)
      if (!app) throw new Error(t('errors.home.appNotFound'))
      if (isVoxelWorldApp(app)) {
        const bytes = await readVoxelWorldPackage(app)
        const filename = `${(app.name || 'voxel-world').replace(/[/\\]/g, '_')}.pvox`
        // Binary worlds cannot be represented safely in the text clipboard path.
        downloadBytes(filename, bytesToArrayBuffer(bytes), 'application/vnd.sepzok-voxel')
        setMessage(t('library.toast.voxelExported'))
        setError('')
        return
      }
      if (isActor2dPlayerApp(app)) {
        const bundle = actor2dBundleFromPlayerApp(app)
        const text = serializeActor2dBundle(bundle)
        const filename = actor2dExportFilename(app.name || 'actor')
        if (mode === 'file') {
          downloadText(filename, text)
          setMessage(t('library.toast.actor2dExported'))
        } else {
          await copyToClipboard(text)
          setMessage(t('library.toast.copiedClipboard'))
        }
        setError('')
        return
      }
      const text = serializePackage(app)
      if (mode === 'file') {
        downloadText(`${app.name || 'sepzok-app'}.sepzok.json`, text)
        setMessage(t('library.toast.exportedFile'))
      } else {
        await copyToClipboard(text)
        setMessage(t('library.toast.copiedClipboard'))
      }
      setError('')
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const shareApp = async (listed: PocketApp) => {
    if (PERSONAL_WEB) return
    const app = await getApp(listed.id)
    if (!app) {
      setError(t('errors.home.appNotFound'))
      return
    }
    if (isVoxelWorldApp(app)) {
      try {
        const bytes = await readVoxelWorldPackage(app)
        const name = `${(app.name || 'voxel-world').replace(/[/\\]/g, '_')}.pvox`
        const result = await shareBinaryFile({
          name,
          mimeType: 'application/vnd.sepzok-voxel',
          bytes: bytesToArrayBuffer(bytes),
          title: t('library.toast.shareTitle', { name: app.name }),
        })
        setError('')
        if (result.mode === 'android' || result.mode === 'web') {
          setMessage(t('library.toast.shareOpened', { name: app.name }))
        } else if (result.mode === 'clipboard') {
          // shareBinaryFile may expose a clipboard fallback; the payload remains a file.
          setMessage(t('library.toast.shareClipboardFallback'))
        } else {
          setMessage(t('library.toast.shareDownloadFallback'))
        }
      } catch (err) {
        setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
      }
      return
    }
    if (isActor2dPlayerApp(app)) {
      try {
        const bundle = actor2dBundleFromPlayerApp(app)
        const text = serializeActor2dBundle(bundle)
        const name = actor2dExportFilename(app.name || 'actor')
        const result = await shareTextFile({
          name,
          mimeType: 'application/vnd.sepzap-2d-actor+json',
          text,
          title: t('library.toast.shareTitle', { name: app.name }),
        })
        setError('')
        if (result.mode === 'android' || result.mode === 'web') {
          setMessage(t('library.toast.shareOpened', { name: app.name }))
        } else if (result.mode === 'clipboard') {
          setMessage(t('library.toast.shareClipboardFallback'))
        } else {
          setMessage(t('library.toast.shareDownloadFallback'))
        }
      } catch (err) {
        setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
      }
      return
    }
    const text = serializePackage(app)
    const name = `${(app.name || 'sepzok-app').replace(/[/\\]/g, '_')}.sepzok.json`
    try {
      const result = await shareTextFile({
        name,
        mimeType: 'application/json',
        text,
        title: t('library.toast.shareTitle', { name: app.name }),
      })
      setError('')
      if (result.mode === 'android' || result.mode === 'web') {
        setMessage(t('library.toast.shareOpened', { name: app.name }))
      } else if (result.mode === 'clipboard') {
        setMessage(t('library.toast.shareClipboardFallback'))
      } else {
        setMessage(t('library.toast.shareDownloadFallback'))
      }
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  return { exportApp, shareApp }
}
