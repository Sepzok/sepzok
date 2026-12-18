type Props = {
  onClose: () => void
  appId: string | null
  lastSpend: number | null
  onGoSettings?: (section: string) => void
}

/** Shipping builds whose channel list omits points-quota resolve here. */
export function QuotaTopUpSheet(_props: Props) {
  return null
}