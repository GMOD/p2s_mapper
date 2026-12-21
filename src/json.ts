export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A string with something in it; an empty field reads as absent. */
export function text(value: unknown) {
  return typeof value === 'string' && value !== '' ? value : undefined
}

/** The objects of an array, anything else in it skipped. */
export function records(value: unknown) {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

const ISOFORM_SUFFIX = /-\d+$/

/** A UniProt accession without its isoform suffix: P04637-2 is P04637's
 * entry, which RCSB's alignments and SIFTS are numbered on. */
export function uniProtEntryOf(accession: string) {
  return accession.replace(ISOFORM_SUFFIX, '')
}

export function finiteNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string')
    : []
}

/** A quoted GraphQL string, so an id holding `"` cannot end the literal.
 * GraphQL accepts every escape `JSON.stringify` writes. */
export function graphqlString(value: string) {
  return JSON.stringify(value)
}
