/**
 * Optional latest.json policy. Absent or null fields stay off the document.
 * Present but invalid values throw so a job cannot publish a bad manifest.
 */

function reject(message) {
  throw new Error(message)
}

function wholeInRange(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || (max != null && value > max)) {
    reject(label)
  }
  return value
}

export function attachOptionalUpdatePolicy(doc, source) {
  if (!source || typeof source !== 'object') return doc
  if (Object.prototype.hasOwnProperty.call(source, 'rollout') && source.rollout != null) {
    doc.rollout = wholeInRange(
      source.rollout,
      'rollout must be an integer from 0 to 100',
      0,
      100,
    )
  }
  if (
    Object.prototype.hasOwnProperty.call(source, 'minVersionCode') &&
    source.minVersionCode != null
  ) {
    doc.minVersionCode = wholeInRange(
      source.minVersionCode,
      'minVersionCode must be an integer >= 1',
      1,
      null,
    )
  }
  if (Object.prototype.hasOwnProperty.call(source, 'revoked') && source.revoked != null) {
    if (!Array.isArray(source.revoked)) {
      reject('revoked must be an array of version codes')
    }
    doc.revoked = source.revoked.map((code) =>
      wholeInRange(code, 'revoked must be an array of version codes', 1, null),
    )
  }
  return doc
}
