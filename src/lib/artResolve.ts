/**
 * Picks the first artwork candidate that exists (listed in the manifest) and has
 * not already failed to load. Returns null when nothing usable is left, which
 * means "draw the built-in fallback". While the manifest is still loading
 * (`files === null`) nothing is requested, so no broken image can appear.
 */
export function pickArt(
  candidates: readonly (string | null | undefined)[],
  files: ReadonlySet<string> | null,
  failed: ReadonlySet<string>,
): string | null {
  if (!files) return null
  for (const c of candidates) {
    if (c && files.has(c) && !failed.has(c)) return c
  }
  return null
}

/** "/cards/card_rare_guardian_06.png" -> "CPK-06". Null when the file name carries no number. */
export function cardCode(imageUrl: string | null | undefined): string | null {
  const m = imageUrl?.match(/_(\d{2,3})\.[a-z0-9]+$/i)
  return m ? `CPK-${m[1]}` : null
}

/** Two-digit catalog number taken from a card file name (card_rare_guardian_06.png gives "06"). */
export function cardNumber(imageUrl: string | null | undefined): string | null {
  const match = imageUrl?.match(/_(\d{2,3})\.[a-z0-9]+$/i)
  return match ? match[1] : null
}
