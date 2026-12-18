/** Sync base64 ↔ bytes. Prefer {@link ./audioCodecHost.ts} on the UI thread. */
export {
  base64ToBytes,
  bytesToArrayBuffer,
  bytesToBase64,
} from '../bytes.ts'
