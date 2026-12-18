/**
 * Versioned legal documents.
 * China pack stays on LEGAL_DOCS_VERSION. Bump that constant only after
 * explicit approval — it asks people who already accepted to accept again.
 * Every version needs a change summary under `legalChangesKey(version)` in
 * both locales; the updated-agreements dialog leads with it.
 * The overseas English pack has its own version so a China install is not asked again.
 */

import { legalPackId } from '../distribution/compliance.ts'

export const LEGAL_DOCS_VERSION = '2026-12-15'
/** Overseas English pack. Independent from the China consent version. */
export const LEGAL_DOCS_VERSION_EN = '2026-10-23'

export function legalDocsVersion(env?: ImportMetaEnv): string {
  const pack = legalPackId(env).trim().toLowerCase()
  if (pack === 'en' || pack.startsWith('en')) return LEGAL_DOCS_VERSION_EN
  return LEGAL_DOCS_VERSION
}

export type LegalDocId =
  | 'user-agreement'
  | 'privacy-policy'
  | 'children-privacy'
  | 'personal-info-list'
  | 'third-party-sharing'
  | 'refund-policy'

export type LegalDocMeta = {
  id: LegalDocId
  /** i18n key for title */
  titleKey: string
  /** Path under public/ (served as /legal/...) */
  pathZh: string
  pathEn: string
  /**
   * True: part of what a person accepts at sign-in and at re-consent.
   * False: reference text kept in Settings → Legal only (for example the refund policy).
   */
  consent: boolean
}

export const LEGAL_DOCS: LegalDocMeta[] = [
  {
    id: 'user-agreement',
    titleKey: 'settings.legal.doc.userAgreement',
    pathZh: '/legal/zh-CN/user-agreement.html',
    pathEn: '/legal/en/user-agreement.html',
    consent: true,
  },
  {
    id: 'privacy-policy',
    titleKey: 'settings.legal.doc.privacyPolicy',
    pathZh: '/legal/zh-CN/privacy-policy.html',
    pathEn: '/legal/en/privacy-policy.html',
    consent: true,
  },
  {
    id: 'children-privacy',
    titleKey: 'settings.legal.doc.childrenPrivacy',
    pathZh: '/legal/zh-CN/children-privacy.html',
    pathEn: '/legal/en/children-privacy.html',
    consent: true,
  },
  {
    id: 'personal-info-list',
    titleKey: 'settings.legal.doc.personalInfoList',
    pathZh: '/legal/zh-CN/personal-info-list.html',
    pathEn: '/legal/en/personal-info-list.html',
    consent: true,
  },
  {
    id: 'third-party-sharing',
    titleKey: 'settings.legal.doc.thirdPartySharing',
    pathZh: '/legal/zh-CN/third-party-sharing.html',
    pathEn: '/legal/en/third-party-sharing.html',
    consent: true,
  },
  {
    id: 'refund-policy',
    titleKey: 'settings.legal.doc.refundPolicy',
    pathZh: '/legal/zh-CN/refund-policy.html',
    pathEn: '/legal/en/refund-policy.html',
    consent: false,
  },
]

/** Documents shown in the sign-in consent line and the re-consent sheet. */
export const LEGAL_CONSENT_DOCS: LegalDocMeta[] = LEGAL_DOCS.filter((d) => d.consent)

export function getLegalDoc(id: LegalDocId): LegalDocMeta {
  const doc = LEGAL_DOCS.find((d) => d.id === id)
  if (!doc) throw new Error(`Unknown legal doc: ${id}`)
  return doc
}

/**
 * Path for a legal HTML pack. The edition's legal pack wins (baked at build);
 * `locale` is only used when the pack is unrecognized.
 */
export function legalDocPath(
  id: LegalDocId,
  locale: string,
  env?: ImportMetaEnv,
): string {
  const doc = getLegalDoc(id)
  const pack = legalPackId(env).trim()
  if (pack === 'zh-CN' || pack.toLowerCase().startsWith('zh')) return doc.pathZh
  if (pack === 'en' || pack.toLowerCase().startsWith('en')) return doc.pathEn
  return locale.toLowerCase().startsWith('zh') ? doc.pathZh : doc.pathEn
}
