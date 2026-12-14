// Isotope id from the whole TDF.
// floor(tdf / 1e6) keeps only 100 values inside the live fingerprint band.

export function isotopeIdFromTdf(tdf: number): string {
  if (!Number.isFinite(tdf)) return 'blurrn-core-0'
  const abs = Math.abs(tdf)
  if (abs === 0) return 'blurrn-core-0'
  if (abs <= Number.MAX_SAFE_INTEGER) return `blurrn-core-${Math.round(abs)}`
  const bytes = new Uint8Array(new Float64Array([tdf]).buffer)
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return `blurrn-core-${hex}`
}
