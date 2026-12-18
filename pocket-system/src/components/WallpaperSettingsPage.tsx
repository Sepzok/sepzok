import { LauncherPreview } from './LauncherPreview'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { WallpaperCropOverlay } from './WallpaperCropOverlay'
import { useT } from '../lib/i18n/react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { pickImageFiles } from '../lib/pickImageFiles'
import {
  HOST_WALLPAPER_PRESETS,
  applyHostWallpaperPreset,
  hostWallpaperPresetById,
  blobFromImageDataUrl,
  clearHostWallpaper,
  hasHostWallpaper,
  loadHostWallpaperSource,
  peekHostWallpaperObjectUrl,
  readHostWallpaperPreset,
  resolveHostWallpaperPresetObjectUrl,
  saveHostWallpaper,
  subscribeHostWallpaper,
  type HostWallpaperPresetId,
} from '../lib/hostWallpaper'
import type { WallpaperCoverCrop } from '../lib/hostWallpaperCrop.ts'

type CropDraft = {
  url: string
  blob: Blob
  name?: string
  crop?: WallpaperCoverCrop
}

interface Props {
  onError?: (msg: string) => void
}

export function WallpaperSettingsPage({ onError }: Props) {
  const t = useT()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [hasImage, setHasImage] = useState(hasHostWallpaper)
  const [previewUrl, setPreviewUrl] = useState(peekHostWallpaperObjectUrl)
  const [presetId, setPresetId] = useState(
    () => readHostWallpaperPreset().id,
  )
  const [presetThumbs, setPresetThumbs] = useState<
    Partial<Record<HostWallpaperPresetId, string>>
  >({})
  const [draft, setDraft] = useState<CropDraft | null>(null)

  useEffect(
    () =>
      subscribeHostWallpaper(() => {
        setHasImage(hasHostWallpaper())
        setPreviewUrl(peekHostWallpaperObjectUrl())
        setPresetId(readHostWallpaperPreset().id)
      }),
    [],
  )

  // Hosted presets return Content-Disposition: attachment — bind blob: URLs,
  // never raw HTTPS, same contract as hydrateHostWallpaperPreset.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const entries = await Promise.all(
        HOST_WALLPAPER_PRESETS.map(async (preset) => {
          if (!preset.src.trim()) return null
          const objectUrl = await resolveHostWallpaperPresetObjectUrl(preset.src)
          return objectUrl ? ([preset.id, objectUrl] as const) : null
        }),
      )
      if (cancelled) return
      const next: Partial<Record<HostWallpaperPresetId, string>> = {}
      for (const row of entries) {
        if (!row) continue
        next[row[0]] = row[1]
      }
      setPresetThumbs(next)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const closeDraft = useCallback(() => {
    setDraft((cur) => {
      if (cur?.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(cur.url)
        } catch {
          /* ignore */
        }
      }
      return null
    })
  }, [])

  const choose = async () => {
    const inputEl = inputRef.current
    if (!inputEl) return
    setBusy(true)
    try {
      const picked = await pickImageFiles({
        mode: 'album',
        inputEl,
        purpose: 'display',
        requestPermission: false,
        maxCount: 1,
      })
      const image = picked[0]
      if (!image) return
      const blob = blobFromImageDataUrl(image.dataUrl)
      setDraft({
        url: URL.createObjectURL(blob),
        blob,
        name: image.name,
      })
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { kind: 'host', tags: ['wallpaper'] }))
    } finally {
      setBusy(false)
    }
  }

  const adjust = async () => {
    setBusy(true)
    try {
      const source = await loadHostWallpaperSource()
      if (!source) return
      setDraft({
        url: URL.createObjectURL(source.blob),
        blob: source.blob,
        name: source.meta.name,
        crop: source.meta.crop,
      })
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { kind: 'host', tags: ['wallpaper'] }))
    } finally {
      setBusy(false)
    }
  }

  const applyCrop = async (crop: WallpaperCoverCrop) => {
    if (!draft) return
    setBusy(true)
    try {
      await saveHostWallpaper({
        blob: draft.blob,
        name: draft.name,
        crop,
      })
      closeDraft()
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { kind: 'host', tags: ['wallpaper'] }))
    } finally {
      setBusy(false)
    }
  }

  const restore = async () => {
    setBusy(true)
    try {
      await clearHostWallpaper()
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { kind: 'host', tags: ['wallpaper'] }))
    } finally {
      setBusy(false)
    }
  }

  const applyPreset = async (id: HostWallpaperPresetId) => {
    setBusy(true)
    setHasImage(false)
    setPreviewUrl(null)
    setPresetId(id)
    try {
      await applyHostWallpaperPreset(id)
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { kind: 'host', tags: ['wallpaper'] }))
    } finally {
      setBusy(false)
    }
  }

  const previewPreset = hostWallpaperPresetById(presetId)
  const previewLabel = hasImage ? t('settings.wallpaper.set') : t(previewPreset.labelKey)
  const previewSrc =
    previewUrl || presetThumbs[presetId] || ''

  return (
    <div className="settings-stack wallpaper-studio">
      <div
        className="wallpaper-preview"
        style={{ background: previewPreset.gradient ?? previewPreset.fallback }}
        role={previewSrc ? undefined : 'img'}
        aria-label={previewSrc ? undefined : previewLabel}
      >
        {previewSrc ? (
          <img
            className="wallpaper-preview-image"
            src={previewSrc}
            alt={previewLabel}
          />
        ) : null}
        <div aria-hidden="true"><LauncherPreview compact /></div>
      </div>
      <div className="wallpaper-presets">
        {HOST_WALLPAPER_PRESETS.map((preset) => {
          const selected = !hasImage && presetId === preset.id
          const thumbSrc = presetThumbs[preset.id]
          return (
            <button
              key={preset.id}
              type="button"
              className={
                selected ? 'wallpaper-preset is-selected' : 'wallpaper-preset'
              }
              disabled={busy}
              aria-pressed={selected}
              aria-label={t(preset.labelKey)}
              style={{ background: preset.gradient ?? preset.fallback }}
              onClick={() => void applyPreset(preset.id)}
            >
              {thumbSrc ? (
                <img className="wallpaper-preset-image" src={thumbSrc} alt="" />
              ) : null}
            </button>
          )
        })}
      </div>
      <div className="wallpaper-actions">
        <Button
          variant="primary"
          disabled={busy}
          loading={busy && !draft}
          onClick={() => void choose()}
        >
          {t('settings.wallpaper.choose')}
        </Button>
        {hasImage ? (
          <Button variant="ghost" disabled={busy} onClick={() => void adjust()}>
            {t('settings.wallpaper.adjust')}
          </Button>
        ) : null}
      </div>
      {hasImage ? (
        <div className="wallpaper-actions">
          <Button variant="danger" disabled={busy} onClick={() => void restore()}>
            {t('settings.wallpaper.clear')}
          </Button>
        </div>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        tabIndex={-1}
        aria-hidden="true"
      />
      {draft ? (
        <WallpaperCropOverlay
          draft={draft}
          busy={busy}
          onCancel={closeDraft}
          onApply={(crop) => void applyCrop(crop)}
        />
      ) : null}
    </div>
  )
}
