/** Commercial / CC0 media Sepzok redistributes. Keep NOTICE files in sync. */

export type CreditCopy = { zh: string; en: string }

export type ThirdPartyWork = {
  title: string
  url: string
  usedFor: CreditCopy
}

export type ThirdPartyCredit = {
  id: string
  notice: string
  license: 'CC0-1.0'
  licenseUrl: string
  author: string
  site: string
  siteLabel: string
  usedIn: CreditCopy
  works: ThirdPartyWork[]
}

export const THIRD_PARTY_CREDITS: ThirdPartyCredit[] = [
  {
    id: 'polyhaven',
    notice: 'third_party/polyhaven-cc0/NOTICE',
    license: 'CC0-1.0',
    licenseUrl: 'https://polyhaven.com/license',
    author: 'Poly Haven contributors',
    site: 'https://polyhaven.com/',
    siteLabel: 'Poly Haven',
    usedIn: {
      zh: 'Studio 可选素材插件',
      en: 'Optional Studio asset plugins',
    },
    works: [
      {
        title: 'CC0 PBR textures',
        url: 'https://polyhaven.com/textures',
        usedFor: {
          zh: '贴图包 cc0-pbr 与品类包',
          en: 'cc0-pbr and genre packs',
        },
      },
      {
        title: 'CC0 HDRIs',
        url: 'https://polyhaven.com/hdris',
        usedFor: {
          zh: '天空盒 cc0-hdri 与世界包',
          en: 'cc0-hdri and world packs',
        },
      },
    ],
  },
]

export function creditCopy(copy: CreditCopy, locale: string): string {
  return locale.toLowerCase().startsWith('zh') ? copy.zh : copy.en
}

export function allCreditWorkUrls(): string[] {
  return THIRD_PARTY_CREDITS.flatMap((credit) => [
    credit.site,
    credit.licenseUrl,
    ...credit.works.map((work) => work.url),
  ])
}
