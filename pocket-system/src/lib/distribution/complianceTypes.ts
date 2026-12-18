export type ComplianceSnapshot = {
  channelId: string
  legalPack: string
  youthMode: boolean
  accountDelete: boolean
  feedbackOfficial: boolean
  billing: { iap: boolean; domestic: boolean }
  push: { fcm: boolean; domesticOem: boolean }
  analyticsRegion: boolean
}

export type CommercialComplianceFields = Omit<ComplianceSnapshot, 'channelId' | 'legalPack'>