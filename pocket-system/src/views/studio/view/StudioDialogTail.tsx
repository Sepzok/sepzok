import { AppAccessGrantPrompt } from '../../../components/AppAccessGrantPrompt'
import { CloudSetupSheet } from '../../../components/CloudSetupSheet'
import { DiagnosticExportModal } from '../../../components/DiagnosticExportModal'
import {
  Field,
  TextInput,
} from '../../../components/Field'
import { LinkedSetupSheet } from '../../../lib/linkedBridge.ts'
import { Modal } from '../../../components/Modal'
import { PackLightAppApkModal } from '../../../components/PackLightAppApkModal'
import { StudioAppCapabilitiesModal } from '../../../components/StudioAppCapabilitiesModal'
import { StudioOfficialRepairModal } from '../../../components/StudioOfficialRepairModal'
import { recordAndSoftParts } from '../../../lib/diagnostics/userFacingError'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'
import { PROMPT_ACTION_PACK_APK } from '../../../lib/studio/transcriptPrompts'
import { newMsg } from '../studioChatHelpers'

export function StudioDialogTail({ model }: { model: Record<string, any> }) {
  const {
    app,
    appAccessPrompt,
    appRef,
    appendTranscript,
    capsOpen,
    cloudSetupOpen,
    completeFeatureDoneHomeOffer,
    diagnosticOpen,
    features,
    ideaScopeOpenRef,
    linkedSetupOpen,
    medicalConfirmPending,
    messageDetail,
    nameDraft,
    newChatConfirmOpen,
    onBack,
    onGoSettings,
    onOpenNearbyReceive,
    packTarget,
    patchCreateDraft,
    persistLauncherReveal,
    pluginHost,
    remixSparkMixes,
    renameOpen,
    repairOpen,
    runBrainstorm,
    runtimeErrors,
    saveName,
    setAppAccessPrompt,
    setCapsOpen,
    setCloudSetupOpen,
    setCreatePage,
    setDiagnosticOpen,
    setError,
    setIdeaScopeOpen,
    setLinkedSetupOpen,
    setMedicalConfirmPending,
    setMessageDetail,
    setNameDraft,
    setNewChatConfirmOpen,
    setPackTarget,
    setRenameOpen,
    setRepairHint,
    setRepairOpen,
    startNewChat,
    tr,
  } = model
  return (
    <>
      <PackLightAppApkModal
        app={packTarget}
        onClose={() => setPackTarget(null)}
        onError={(message) => setError(message)}
        onDelivered={() => void persistLauncherReveal()}
        onInstalled={() => {
          void completeFeatureDoneHomeOffer(PROMPT_ACTION_PACK_APK)
        }}
      />

      {medicalConfirmPending ? (
        <Modal
          title={tr('studio.createIm.medicalConfirm.title')}
          confirmLabel={tr('studio.createIm.medicalConfirm.confirm')}
          cancelLabel={tr('studio.createIm.medicalConfirm.cancel')}
          onCancel={() => setMedicalConfirmPending(null)}
          onConfirm={() => {
            const pending = medicalConfirmPending
            patchCreateDraft({ medicalSceneConfirmed: true })
            setMedicalConfirmPending(null)
            if (pending === 'brainstorm') {
              runBrainstorm()
              return
            }
            if (pending === 'remix') {
              remixSparkMixes()
              return
            }
            if (
              pending &&
              typeof pending === 'object' &&
              pending.kind === 'start_create'
            ) {
              setIdeaScopeOpen(false)
              ideaScopeOpenRef.current = false
              setCreatePage('process')
              void requireSessionActions(pluginHost).startIdea(pending.seed, undefined, {
                autoMake: true,
                adoptSeed: pending.adoptSeed === true,
              })
            }
          }}
        >
          <p>{tr('studio.createIm.medicalConfirm.body')}</p>
        </Modal>
      ) : null}

      {messageDetail ? (
        <Modal
          className="studio-chat-detail-modal"
          title={messageDetail.title}
          confirmLabel={tr('studio.action.close')}
          showCancel={false}
          onConfirm={() => setMessageDetail(null)}
          onCancel={() => setMessageDetail(null)}
        >
          <pre className="chat-detail-body">{messageDetail.content}</pre>
        </Modal>
      ) : null}

      {renameOpen ? (
        <Modal
          title={tr('studio.rename.title')}
          confirmLabel={tr('studio.rename.save')}
          cancelLabel={tr('studio.rename.cancel')}
          onConfirm={() => {
            void (async () => {
              await saveName()
              setNameDraft(appRef.current.name)
              setRenameOpen(false)
            })()
          }}
          onCancel={() => {
            setNameDraft(appRef.current.name)
            setRenameOpen(false)
          }}
        >
          <Field
            label={tr('studio.rename.fieldLabel')}
            hint={tr('studio.rename.hint')}
          >
            <TextInput
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              aria-label={tr('studio.aria.appName')}
              autoFocus
            />
          </Field>
        </Modal>
      ) : null}

      {newChatConfirmOpen ? (
        <Modal
          title={tr('studio.newChat.title')}
          confirmLabel={tr('studio.newChat.confirm')}
          cancelLabel={tr('studio.newChat.cancel')}
          danger
          onConfirm={() => void startNewChat()}
          onCancel={() => setNewChatConfirmOpen(false)}
        >
          <p>{tr('studio.newChat.body')}</p>
        </Modal>
      ) : null}

      {appAccessPrompt ? (
        <AppAccessGrantPrompt
          targetAppId={appAccessPrompt.targetAppId}
          targetName={appAccessPrompt.targetName}
          scope={appAccessPrompt.scope}
          onDismiss={() => setAppAccessPrompt(null)}
          onGranted={() => {
            const granted = appAccessPrompt
            setAppAccessPrompt(null)
            void appendTranscript(
              newMsg(
                'system',
                granted.scope === 'invoke'
                  ? tr('studio.status.appAccessGranted.invoke', {
                      name: granted.targetName,
                    })
                  : tr('studio.status.appAccessGranted', {
                      name: granted.targetName,
                    }),
                { kind: 'status' },
              ),
            )
          }}
        />
      ) : null}

      {capsOpen && features.showCapabilities ? (
        <StudioAppCapabilitiesModal
          app={app}
          onClose={() => setCapsOpen(false)}
          onGoSettings={() => {
            setCapsOpen(false)
            onGoSettings('gateway-appGrant')
          }}
        />
      ) : null}

      {repairOpen ? (
        <StudioOfficialRepairModal
          app={app}
          errors={runtimeErrors}
          onClose={() => setRepairOpen(false)}
          onDone={(msg) => setRepairHint(msg)}
          onPersistMessages={(messages) => {
            for (const msg of messages) void appendTranscript(msg)
          }}
          onGoLogin={() => {
            setRepairOpen(false)
            onGoSettings('online-account')
          }}
        />
      ) : null}

      {diagnosticOpen ? (
        <DiagnosticExportModal
          context={{
            appFilterId: app.id,
            app: {
              id: app.id,
              name: app.name,
              entry: app.entry,
              description: app.description,
            },
            messages: app.messages,
            sessionDiagnostics: app.sessionDiagnostics,
          }}
          onClose={() => setDiagnosticOpen(false)}
          onDone={() => setError('')}
          onError={(msg) => {
            const parts = recordAndSoftParts(msg, {
              kind: 'host',
              tags: ['studio', 'diagnostic'],
              appId: app.id,
              appName: app.name,
            })
            setError(parts.message, parts.detail)
          }}
        />
      ) : null}

      {linkedSetupOpen ? (
        <LinkedSetupSheet
          onOpenSettings={(page) => {
            setLinkedSetupOpen(false)
            onGoSettings(page)
          }}
          onGoLinkedHome={() => {
            setLinkedSetupOpen(false)
            void onBack()
          }}
          onScannedTransfer={(joinText) => {
            setLinkedSetupOpen(false)
            if (onOpenNearbyReceive) {
              onOpenNearbyReceive(joinText)
              return
            }
            throw new Error(tr('chrome.intlSetup.linked.scanUnsupported'))
          }}
          onSkip={() => setLinkedSetupOpen(false)}
          onDone={() => setLinkedSetupOpen(false)}
        />
      ) : null}
      {cloudSetupOpen ? (
        <CloudSetupSheet
          intent="create"
          onOpenSettings={(page) => {
            setCloudSetupOpen(false)
            onGoSettings(page)
          }}
          onSkip={() => setCloudSetupOpen(false)}
          onDone={() => setCloudSetupOpen(false)}
        />
      ) : null}
    </>
  )
}
