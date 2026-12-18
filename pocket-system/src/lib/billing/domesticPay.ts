/** Open channels have no domestic billing plugin. */
export function domesticPayAvailable(_env?: ImportMetaEnv): boolean {
  return false
}

/** `ticket` is the pay ticket from cloudCreatePayTicket. Returns whether the pricing page opened. */
export function openDomesticPricing(_ticket: string): boolean {
  return false
}
