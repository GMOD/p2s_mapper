import { httpError, rawfetch } from './fetchUtils.ts'
import { stripStopCodon } from './stripStopCodon.ts'

import type { FetchOptions } from './fetchUtils.ts'

export interface AlphaFoldModel {
  /** UniProt accession, with an isoform suffix on an isoform model */
  accession: string
  /** AlphaFold DB's id for the model, e.g. AF-P04637-F1 */
  entity?: string
  url: string
  confidenceUrl?: string
  /** mean per-residue confidence (pLDDT), 0-100 */
  meanPlddt?: number
  /** AlphaMissense's score for every substitution, as CSV. The fragment in
   * the file name moves with the model, so take it from here. */
  alphaMissenseUrl?: string
  sequence: string
  /** the accession's residues the model covers, 1-based inclusive: a
   * polyprotein has a model per cleavage product and none of the whole */
  start?: number
  end?: number
}

interface PredictionEntry {
  uniprotAccession?: unknown
  modelEntityId?: unknown
  cifUrl?: unknown
  plddtDocUrl?: unknown
  globalMetricValue?: unknown
  amAnnotationsUrl?: unknown
  sequence?: unknown
  uniprotStart?: unknown
  uniprotEnd?: unknown
}

function isPredictionEntry(value: unknown): value is PredictionEntry {
  return typeof value === 'object' && value !== null
}

export function parseAlphaFoldModels(json: unknown): AlphaFoldModel[] {
  return (Array.isArray(json) ? json : []).flatMap(e =>
    isPredictionEntry(e) &&
    typeof e.uniprotAccession === 'string' &&
    typeof e.cifUrl === 'string' &&
    typeof e.sequence === 'string'
      ? [
          {
            accession: e.uniprotAccession,
            entity:
              typeof e.modelEntityId === 'string' ? e.modelEntityId : undefined,
            url: e.cifUrl,
            confidenceUrl:
              typeof e.plddtDocUrl === 'string' ? e.plddtDocUrl : undefined,
            meanPlddt:
              typeof e.globalMetricValue === 'number'
                ? e.globalMetricValue
                : undefined,
            alphaMissenseUrl:
              typeof e.amAnnotationsUrl === 'string'
                ? e.amAnnotationsUrl
                : undefined,
            sequence: e.sequence,
            start:
              typeof e.uniprotStart === 'number' ? e.uniprotStart : undefined,
            end: typeof e.uniprotEnd === 'number' ? e.uniprotEnd : undefined,
          },
        ]
      : [],
  )
}

/**
 * Every model AlphaFold DB has for an accession: the canonical one and any
 * isoform models, each with its file url and sequence. Asked rather than
 * derived from the accession, because a derived `AF-<acc>-F1-model_v6` does
 * not exist past the length cap (dystrophin has fourteen isoform models and no
 * F1) and moves with every model version. An accession AlphaFold has never
 * folded answers 400 or 404, which is no models rather than an error.
 */
export async function fetchAlphaFoldModels(
  uniprotId: string,
  opts?: FetchOptions,
) {
  const url = `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(uniprotId)}`
  const res = await rawfetch(url, opts)
  if (res.status === 400 || res.status === 404) {
    return []
  }
  if (!res.ok) {
    throw await httpError(res, url)
  }
  return parseAlphaFoldModels(await res.json())
}

/**
 * The model to open for a gene's transcripts: one folded from exactly a
 * transcript's translation, canonical first, so every residue maps to itself;
 * else the canonical model, the longest where each covers a part; else the
 * longest isoform model.
 *
 * Takes any record of sequences, since a caller may know one translation rather
 * than a gene's isoforms.
 */
export function pickAlphaFoldModel(
  models: AlphaFoldModel[],
  isoformSequences: Record<string, { seq: string }> | undefined,
) {
  const translations = new Set(
    Object.values(isoformSequences ?? {}).map(v => stripStopCodon(v.seq)),
  )
  const canonicalFirst = [...models].sort(
    (a, b) =>
      Number(a.accession.includes('-')) - Number(b.accession.includes('-')) ||
      b.sequence.length - a.sequence.length,
  )
  return (
    canonicalFirst.find(m => translations.has(m.sequence)) ?? canonicalFirst[0]
  )
}
