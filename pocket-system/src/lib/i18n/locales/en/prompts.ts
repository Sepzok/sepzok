/**
 * Host prompts: capability/app grants, gateway confirm, share, ports,
 * call alerts, modal defaults.
 */
export const promptsEn: Record<string, string> = {
  // ── Modal defaults ────────────────────────────────────────────────────
  'prompts.modal.confirm': 'Confirm',
  'prompts.modal.cancel': 'Cancel',

  // ── Capability grant ──────────────────────────────────────────────────
  'prompts.capabilityGrant.title': 'Allow these services?',
  'prompts.capabilityGrant.confirm': 'Allow',
  'prompts.capabilityGrant.deny': 'Don’t allow',
  'prompts.capabilityGrant.body':
    '“{appName}” wants to use the services below. They stay off until you allow them. Your passwords and keys are not shared, and you can change this anytime in Settings.',
  'prompts.capabilityGrant.invoke.loadingTitle': 'Allow calling another app?',
  'prompts.capabilityGrant.invoke.loadingBody': 'Loading the target app name.',
  'prompts.capabilityGrant.invoke.title':
    'Allow “{appName}” to call “{targetName}”?',
  'prompts.capabilityGrant.invoke.titleMulti':
    'Allow “{appName}” to call these apps?',
  'prompts.capabilityGrant.invoke.body':
    'If you allow this, content can be handed to “{targetName}” while you stay in “{appName}”.',
  'prompts.capabilityGrant.invoke.bodyMulti':
    'If you allow this, content can be handed to the apps below while you stay in this app.',
  'prompts.capabilityGrant.goSettings': 'Settings',
  'prompts.capabilityGrant.request.provider': 'External service ({provider})',
  'prompts.capabilityGrant.request.connection':
    'Configured external connection',
  'prompts.capabilityGrant.request.llm': 'Online AI',
  'prompts.capabilityGrant.request.slm': 'On-device AI',
  'prompts.capabilityGrant.request.speech': 'Speech',
  'prompts.capabilityGrant.request.web': 'Web search',
  'prompts.capabilityGrant.request.external': 'External service',
  'prompts.capabilityGrant.request.lightAppUnknown': 'Matching app not found',
  'prompts.capabilityGrant.cap.read': 'Read',
  'prompts.capabilityGrant.cap.write': 'Write',
  'prompts.capabilityGrant.cap.writeLine': 'Write a line',
  'prompts.capabilityGrant.cap.call': 'Call',
  'prompts.capabilityGrant.cap.search': 'Search',
  'prompts.capabilityGrant.cap.web_search': 'Web search',
  'prompts.capabilityGrant.cap.news_headlines': 'News headlines',
  'prompts.capabilityGrant.cap.notify': 'Notify',
  'prompts.capabilityGrant.cap.chat_completions': 'AI chat',
  'prompts.capabilityGrant.cap.speech_recognize': 'Speech recognition',
  'prompts.capabilityGrant.cap.speech_recognize_online': 'Online dictation',
  'prompts.capabilityGrant.cap.speech_synthesis': 'Speech playback',
  'prompts.capabilityGrant.cap.speech_synthesis_online': 'Online speech',
  'prompts.capabilityGrant.capSeparator': ', ',
  'prompts.capabilityHeal.grantCancelled': 'Allow this service, then try again.',
  'prompts.capabilityHeal.packCancelled': 'Enable the on-device model, then try again.',
  'prompts.capabilityHeal.permissionDenied': 'This needs permission to continue.',
  'prompts.capabilityHeal.unresolved': 'Could not enable it. Please try again.',
  'prompts.capabilityHeal.packTitle': 'Download and enable',
  'prompts.capabilityHeal.packConfirm': 'Download and enable',
  'prompts.capabilityHeal.packBusy': 'Preparing',
  'prompts.capabilityHeal.packBody': 'Once enabled, this app can use it here.',
  'prompts.capabilityHeal.downloadFailed': 'Download did not finish. Please try again.',

  // ── App access grant ──────────────────────────────────────────────────
  'prompts.appAccessGrant.bullet.noLocalData':
    'Will not read notes, reminders, or other data inside that app',
  'prompts.appAccessGrant.bullet.noRawToAgent':
    'Will not hand the raw source code to the editing assistant',
  'prompts.appAccessGrant.bullet.llmIndependent':
    'Separate from “talk with AI” access — if that is still off, turn it on in Settings before a summary can run',
  'prompts.appAccessGrant.goSettings': 'Settings',
  'prompts.appAccessGrant.invoke.bullet.opensWithContent':
    'Will open the app and pass along the content',
  'prompts.appAccessGrant.invoke.bullet.revokeInSettings':
    'To stop this, revoke it in Settings → Developer options → Cross-app code reference',

  // ── Gateway confirm ───────────────────────────────────────────────────
  'prompts.gatewayConfirm.title': 'Allow external access?',
  'prompts.gatewayConfirm.confirm': 'Allow once',
  'prompts.gatewayConfirm.from': 'Coming from: {principal}',
  'prompts.gatewayConfirm.principalAppPrefix': '“{appId}”',
  'prompts.gatewayConfirm.action': 'Wants to: {name}',

  // ── Studio HTTP gateway setup ─────────────────────────────────────────
  'prompts.httpGateway.title': 'Add HTTP connection',
  'prompts.httpGateway.confirm': 'Save',
  'prompts.httpGateway.hint': 'Note: {hint}',
  'prompts.httpGateway.connectionId': 'Connection id',
  'prompts.httpGateway.label': 'Display name',
  'prompts.httpGateway.baseUrl': 'Base URL',
  'prompts.httpGateway.bearer': 'Access token (optional)',
  'prompts.httpGateway.headers': 'Headers JSON (optional)',
  'prompts.httpGateway.headersHint': 'e.g. {"Authorization":"Bearer …"}',
  'prompts.httpGateway.err.baseUrl': 'Enter a valid http(s) base URL',
  'prompts.httpGateway.err.headers': 'Headers must be a JSON object',
  'prompts.httpGateway.err.id': 'Invalid connection id',
  'prompts.httpGateway.cancelledAgent': 'The user cancelled HTTP connection setup.',
  'prompts.httpGateway.noUi':
    'An HTTP connection is needed, but no setup UI is available.',
  'prompts.httpGateway.agentSaved':
    'The user saved HTTP connection {id}. Call list_capabilities and continue.',

  // ── Share receiver picker ─────────────────────────────────────────────
  'prompts.shareReceiver.ariaLabel': 'Choose an app to receive the share',
  'prompts.shareReceiver.title': 'Open shared content',
  'prompts.shareReceiver.body':
    'Choose which entry should handle the share.',
  'prompts.shareReceiver.cancel': 'Cancel',

  // ── Port picker ───────────────────────────────────────────────────────
  'prompts.portPicker.ariaLabel': 'Choose a receiving port',
  'prompts.portPicker.title': 'Choose next step',
  'prompts.portPicker.body':
    'This scene has no auto-wiring; choose an input port to deliver to.',
  'prompts.portPicker.cancel': 'Cancel',

  // ── Call alert ────────────────────────────────────────────────────────
  'prompts.callAlert.kicker': 'Sepzok alert',
  'prompts.callAlert.emptyBody': '—',
  'prompts.callAlert.dismiss': 'Dismiss',
  'prompts.callAlert.accept': 'Accept',

  // ── Share target ──────────────────────────────────────────────────────
  'prompts.share.boot.preparingCompose':
    'Preparing a new app from shared content…',
  'prompts.share.boot.readingPage': 'Reading the shared page…',
  'prompts.share.boot.noPayload':
    'No shared content received. Share again to Sepzok from another app.',
  'prompts.share.boot.importingPackage': 'Importing shared app package…',

  // ── Share compose ─────────────────────────────────────────────────────
  'prompts.shareCompose.seedIntro':
    'Create a light app from the shared content below (you may edit the request before sending):',
  'prompts.shareCompose.seedIntroWithPage':
    'Create a light app from the linked page below. Do not make a shell that only opens the original site:',
  'prompts.shareCompose.textLabel': 'Text:',
  'prompts.shareCompose.urlLine': 'Link: {url}',
  'prompts.shareCompose.pageTitle': 'Page title: {title}',
  'prompts.shareCompose.pageDescription': 'Summary: {description}',
  'prompts.shareCompose.pageBody': 'Page text:',
  'prompts.shareCompose.pageTruncated': '(Text truncated)',
  'prompts.shareCompose.pageFetchFailed': 'Could not read this page: {reason}',
  'prompts.shareCompose.imageLine':
    'Image: saved to shared/share-image.{ext} (file content is a data URL; reference it in the UI with <img src="…">).',
  'prompts.shareCompose.emptyPayload': '(Shared content is empty)',
  'prompts.shareCompose.newAppName': 'Untitled app',

  // ── Share outbound ────────────────────────────────────────────────────
  'prompts.shareOutbound.invalidParams':
    'Invalid share params: expected object { text?, url?, title?, file? }',
  'prompts.shareOutbound.fileMustBeObject':
    'file must be an object { name, mimeType, dataUrl|base64 }',
  'prompts.shareOutbound.fileNameRequired': 'file.name is required',
  'prompts.shareOutbound.fileMimeRequired': 'file.mimeType is required',
  'prompts.shareOutbound.fileDataRequired':
    'file must provide dataUrl or base64',
  'prompts.shareOutbound.fileNameNoPath':
    'file.name must not contain path separators',
  'prompts.shareOutbound.emptyContent':
    'Share content is empty: provide text, url, or file',
  'prompts.shareOutbound.bridgeTooLarge':
    'This pack is too large to share on this device. Remove images or clear some activity-log rows, then try again.',
}
