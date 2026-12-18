export const nearbyTransferEn: Record<string, string> = {
  'errors.transfer.pickTimeout': 'Timed out waiting for them to choose an app',
  'errors.transfer.catalogTimeout': 'Timed out waiting for their app list',
  'errors.transfer.pickUnknown': 'Could not find the app they chose',
  'errors.transfer.pickRequired': 'Choose an app first',
  'errors.transfer.noPickApps': 'No apps available to choose from',
  'errors.transfer.unsupportedEnvironment':
      'This device cannot tap a nearby device. Ask them to scan or paste the join info.',
  'errors.transfer.sendTimeout': 'Timed out sending the app package',
  'errors.transfer.receiveTimeout': 'Timed out receiving the app package',
  'errors.transfer.packageTooLarge': 'App package exceeds the {maxMb}MB limit; nearby transfer is unavailable',
  'errors.transfer.fileTooLarge': 'File exceeds the {maxMb}MB limit; nearby transfer is unavailable',
  'errors.transfer.missingPackageText': 'Transfer finished but packageText is missing',
  'errors.transfer.peerRequired': 'Choose a nearby device',
  'errors.transfer.offerRequired': 'Missing transfer offer',
  'errors.transfer.joinTextRequired': 'Paste the join info from the sender (sepzok-transfer:v1:…)',
  'errors.transfer.joinInvalid': 'Join info is not valid',
  'errors.transfer.filesRequired': 'Choose files to send first',
  'errors.transfer.failedHttp': 'LAN package transfer failed (HTTP {status})',
  'errors.transfer.failed': 'Package transfer failed',
  'errors.transfer.connectionLost':
      'Connection lost. Ask the sender to start nearby transfer again, then retry.',
  'errors.transfer.cancelled': 'Package transfer cancelled',
  'errors.transfer.bridgeUnavailable': 'native.packageTransferRpc is unavailable; use an APK that supports nearby transfer.',
  'errors.transfer.bridgeInvalidJson': 'Package transfer bridge returned invalid JSON',
  'errors.transfer.bridgeInvalidEnvelope': 'Package transfer bridge returned an invalid envelope',
  'errors.transfer.androidMissingRpc': 'Android build is missing native.packageTransferRpc; use an APK that supports nearby transfer.',
  'settings.hostPlugin.nearbyTransfer.summary':
      'Send light app packages to nearby devices.',
  'settings.hostPlugin.nearbyTransfer.title': 'Nearby transfer',
  'settings.nearby.msg.copiedJoin':
      'Join info copied—ask them to scan or paste under Receive nearby',
  'settings.nearby.msg.fileSaved': 'Saved {name}',
  'settings.nearby.msg.filesSent': 'Sent files via nearby transfer',
  'settings.nearby.msg.pickSent': 'Sent the app they chose',
  'settings.nearby.msg.sent': 'Sent “{name}” via nearby transfer',
  'settings.nearby.progress.chooseApp': 'Connected; choose an app',
  'settings.nearby.progress.receivingFile':
      'Connected; receiving file…',
  'settings.nearby.progress.joining': 'Joining…',
  'settings.nearby.progress.offering': 'Offering to a nearby device…',
  'settings.nearby.progress.waitingPick': 'They are choosing an app…',
  'settings.nearby.progress.waitingPeer':
      'Waiting for them to scan, or tap a nearby device…',
  'settings.nearby.progress.creating': 'Creating transfer session…',
  'settings.nearby.progress.peerJoined':
      'Peer joined; transferring…',
  'settings.nearby.progress.receiving':
      'Receiving {pct}% ({bytes}/{total})',
  'settings.nearby.progress.sending':
      'Sending {pct}% ({bytes}/{total})',
  'settings.nearby.install.body': 'File {fileName}.',
  'settings.nearby.install.confirm': 'Install on this device',
  'settings.nearby.install.title': 'Install app received nearby?',
  'settings.nearby.offer.decline': 'Decline',
  'settings.nearby.offer.accept': 'Accept',
  'settings.nearby.pick.empty': 'They have no apps to choose from',
  'settings.nearby.pick.choose': 'Choose an app',
  'settings.nearby.pick.theirApps': 'Their apps',
  'settings.nearby.offer.kind.app': 'a light app',
  'settings.nearby.offer.kind.file': 'a file',
  'settings.nearby.offer.bodyPick':
      '{name} wants you to choose an app. Accept to see the list.',
  'settings.nearby.offer.body':
      '{name} wants to send {kind}. Accept to start receiving.',
  'settings.nearby.offer.title': '{name} wants to send',
  'settings.nearby.receive.placeholder': 'Paste join info…',
  'settings.nearby.receive.hint':
      'Scan the code, or paste the join info they sent',
  'settings.nearby.receive.scan': 'Scan to join',
  'settings.nearby.receive.start': 'Start receiving',
  'settings.nearby.receive.title': 'Receive nearby',
  'settings.nearby.peers.pickFirst':
      'Choose album, files, or a light app first',
  'settings.nearby.peers.offer': 'Send to {name}',
  'settings.nearby.peers.empty':
      'No nearby devices yet. Ask them to scan the code or paste the join info.',
  'settings.nearby.peers.title': 'Nearby devices',
  'settings.nearby.joinAria': 'Join info',
  'settings.nearby.joinLabel': 'Join info',
  'settings.nearby.send.qrAria': 'Join-info QR code',
  'settings.nearby.send.pickBody':
      'Have them join first. After the one-to-one match, they can choose one of your apps.',
  'settings.nearby.send.pickTitle': 'Let them choose an app',
  'settings.nearby.send.bodyDev':
      'Scan the code on the phone, or paste the join info under Receive nearby.',
  'settings.nearby.send.body':
      'Tap a nearby device, or ask them to scan the code or paste the join info.',
  'settings.nearby.send.cancel': 'Cancel send',
  'settings.nearby.send.copyJoin': 'Copy join info',
  'settings.nearby.send.title': 'Send “{name}”',
  'settings.nearby.noApps':
      'No light apps to send. You can still send from album or files.',
  'settings.nearby.receive': 'Receive nearby…',
  'settings.nearby.send.letThemChoose': 'Let them choose',
  'settings.nearby.send.files': 'Files',
  'settings.nearby.send.album': 'Album',
  'settings.nearby.send': 'Send nearby',
  'settings.nearby.unverifiedHint':
      'Unverified source: not from the Sepzok official channel—confirm the content yourself. For official apps, use Discover → Built-in, or open a file.',
  'settings.nearby.noAppsDev':
      'No light apps to send. You can still send photos or files.',
  'settings.nearby.hintDev':
      'Use the same Wi‑Fi. Send from album, files, or a light app, or receive. Ask them to scan or paste the join info.',
  'settings.nearby.hint':
      'Use the same Wi‑Fi. Send from album, files, or a light app; nearby devices show up in the list. If the list is empty, ask them to scan or paste the join info.',
  'settings.nearby.detecting': 'Checking nearby transfer…',
  'settings.nearby.unavailable':
      'Nearby transfer is not available here. Use the installed Sepzok app, or import a file.',
  'settings.nearby.send.app': 'Send an app',
}
