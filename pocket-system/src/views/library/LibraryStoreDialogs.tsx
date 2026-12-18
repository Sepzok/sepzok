import { Button } from '../../components/Button'
import { Field, TextInput } from '../../components/Field'
import { Modal } from '../../components/Modal'
import {
  formatAppVersionWhen,
  type AppVersionMeta,
} from '../../lib/appVersionHost.ts'
import { APP_VERSION_FILE_CAP } from '../../lib/appVersions.ts'
import { getLocale } from '../../lib/i18n/runtime.ts'
import { useT } from '../../lib/i18n/react'
import { resolveCreatePrompt } from '../../lib/studio/createPrompt.ts'
import type { PocketApp } from '../../types'

export type LibraryStoreDialogsProps = {
  busy: boolean
  createPromptApp: PocketApp | null
  canRemakeFromPrompt: boolean
  onRemakeFromPrompt: (app: PocketApp) => void
  onShareCreatePrompt: (app: PocketApp) => void
  onCopyCreatePrompt: (app: PocketApp) => void
  onCloseCreatePrompt: () => void
  renameId: string | null
  renameValue: string
  onRenameValue: (value: string) => void
  onCloseRename: () => void
  onConfirmRename: () => void
  followUpdateApp: PocketApp | null
  onCloseFollowUpdate: () => void
  onConfirmFollowUpdate: () => void
  restorePreviousApp: PocketApp | null
  onCloseRestorePrevious: () => void
  onConfirmRestorePrevious: () => void
  restoreOlderApp: PocketApp | null
  restoreOlderRows: AppVersionMeta[]
  restoreOlderId: string | null
  onPickRestoreOlder: (id: string) => void
  onCloseRestoreOlder: () => void
  onConfirmRestoreOlder: () => void
  purgeIds: string[] | null
  onClosePurge: () => void
  onConfirmPurge: () => void
  categoryTargetIds: string[] | null
  categoryDraft: string
  categoryNames: string[]
  onCategoryDraft: (value: string) => void
  onCloseCategory: () => void
  onConfirmCategory: () => void
}

/** 应用库页的确认类弹窗：生成提示词、重命名、跟随更新、恢复版本、彻底删除、分类。 */
export function LibraryStoreDialogs(props: LibraryStoreDialogsProps) {
  const t = useT()
  const {
    busy,
    createPromptApp,
    renameId,
    followUpdateApp,
    restorePreviousApp,
    restoreOlderApp,
    purgeIds,
    categoryTargetIds,
  } = props
  const createPrompt = createPromptApp ? resolveCreatePrompt(createPromptApp) : null

  return (
    <>
      {createPromptApp && createPrompt ? (
        <Modal
          title={t('library.createPrompt.title')}
          confirmLabel={t('library.createPrompt.copy')}
          cancelLabel={t('library.createPrompt.close')}
          footerStart={
            props.canRemakeFromPrompt ? (
              <Button
                variant="ghost"
                onClick={() => props.onRemakeFromPrompt(createPromptApp)}
              >
                {t('library.createPrompt.remake')}
              </Button>
            ) : null
          }
          actions={
            <Button
              variant="ghost"
              onClick={() => props.onShareCreatePrompt(createPromptApp)}
            >
              {t('library.createPrompt.share')}
            </Button>
          }
          onCancel={props.onCloseCreatePrompt}
          onConfirm={() => props.onCopyCreatePrompt(createPromptApp)}
        >
          <p className="library-create-prompt">{createPrompt}</p>
        </Modal>
      ) : null}

      {renameId ? (
        <Modal
          title={t('library.rename.title')}
          busy={busy}
          confirmLabel={t('library.rename.save')}
          onCancel={props.onCloseRename}
          onConfirm={props.onConfirmRename}
        >
          <Field label={t('library.rename.fieldName')}>
            <TextInput
              value={props.renameValue}
              onChange={(e) => props.onRenameValue(e.target.value)}
              autoFocus
              aria-label={t('library.rename.ariaName')}
            />
          </Field>
        </Modal>
      ) : null}

      {followUpdateApp ? (
        <Modal
          title={t('library.official.followUpdateTitle')}
          busy={busy}
          confirmLabel={t('library.official.followUpdateAction')}
          onCancel={props.onCloseFollowUpdate}
          onConfirm={props.onConfirmFollowUpdate}
        >
          <p>{t('library.official.followUpdateConfirm')}</p>
        </Modal>
      ) : null}

      {restorePreviousApp ? (
        <Modal
          title={t('library.official.restorePreviousTitle')}
          busy={busy}
          confirmLabel={t('library.official.restorePreviousAction')}
          onCancel={props.onCloseRestorePrevious}
          onConfirm={props.onConfirmRestorePrevious}
        >
          <p>{t('library.official.restorePreviousConfirm')}</p>
        </Modal>
      ) : null}

      {restoreOlderApp ? (
        <Modal
          title={t('library.official.restoreOlderTitle')}
          busy={busy}
          confirmLabel={t('library.official.restoreOlderAction')}
          onCancel={props.onCloseRestoreOlder}
          onConfirm={props.onConfirmRestoreOlder}
        >
          <p>{t('library.official.restoreOlderConfirm')}</p>
          <p className="library-restore-older-cap-hint">
            {t('library.official.restoreOlderCapHint', {
              cap: APP_VERSION_FILE_CAP,
            })}
          </p>
          <div className="library-restore-older-list">
            {props.restoreOlderRows.map((row) => (
              <Button
                key={row.id}
                size="sm"
                variant={props.restoreOlderId === row.id ? 'primary' : 'ghost'}
                onClick={() => props.onPickRestoreOlder(row.id)}
              >
                {row.label
                  ? `${row.label} · ${formatAppVersionWhen(row.createdAt, getLocale())}`
                  : formatAppVersionWhen(row.createdAt, getLocale())}
              </Button>
            ))}
          </div>
        </Modal>
      ) : null}

      {purgeIds ? (
        <Modal
          title={t('library.purge.title')}
          busy={busy}
          confirmLabel={t('library.purge.confirm')}
          danger
          onCancel={props.onClosePurge}
          onConfirm={props.onConfirmPurge}
        >
          <p>{t('library.purge.body', { count: purgeIds.length })}</p>
        </Modal>
      ) : null}

      {categoryTargetIds ? (
        <Modal
          title={t('library.category.modalTitle')}
          busy={busy}
          confirmLabel={t('library.category.modalSave')}
          onCancel={props.onCloseCategory}
          onConfirm={props.onConfirmCategory}
        >
          <Field label={t('library.category.fieldLabel')}>
            <TextInput
              value={props.categoryDraft}
              onChange={(e) => props.onCategoryDraft(e.target.value)}
              placeholder={t('library.category.placeholder')}
              autoFocus
              aria-label={t('library.category.ariaName')}
            />
          </Field>
          {props.categoryNames.length ? (
            <div className="library-category-chips modal-category-chips">
              {props.categoryNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`library-category-chip${props.categoryDraft === name ? ' active' : ''}`}
                  onClick={() => props.onCategoryDraft(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}
        </Modal>
      ) : null}
    </>
  )
}
