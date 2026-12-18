/** Create-guide catalog guards without the direction taxonomy chunk. */

/** Affirmative product-positioning phrases (negations use「禁止…」wording instead). */
const FORBIDDEN_MINOR_PATTERNS = [
  /儿童社区/,
  /未成年人交友/,
  /儿童账号/,
  /kids?\s*social/i,
  /under-?18\s*dating/i,
] as const

/** Test helper: prompts must not target minors as a product audience. */
export function promptLooksMinorTargeted(text: string): boolean {
  return FORBIDDEN_MINOR_PATTERNS.some((re) => re.test(text))
}