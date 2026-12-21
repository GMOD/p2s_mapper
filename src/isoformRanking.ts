import { stripStopCodon } from './stripStopCodon.ts'
import {
  alignTranscriptToEntity,
  chooseMappedEntity,
} from './chooseMappedEntity.ts'

/** A transcript isoform, named by whatever id the caller ranks by. `seq` is its
 * translation, absent when none could be computed. */
export interface Isoform {
  id: string
  seq?: string
}

export interface RankedIsoform {
  id: string
  /** residues of the translation, terminal stop codon not counted */
  length: number
  /** identical residues against the structure, for an isoform that does not
   * match it exactly; undefined with no structure to compare to, or when the
   * pair is too long to align (see `alignTranscriptToEntity`) */
  identical?: number
  /** that alignment's score, which ranks the non-matching isoforms */
  score?: number
}

export interface ClassifiedIsoforms {
  /** translates to exactly the structure's sequence, longest first */
  matches: RankedIsoform[]
  /** translates to something else, best-aligning first */
  nonMatches: RankedIsoform[]
  /** ids of the isoforms with no translation */
  noData: string[]
}

function alignToStructure(isoform: string, structure: string) {
  const scored = alignTranscriptToEntity(isoform, structure, 'smith_waterman')
  return scored ? { identical: scored.matches, score: scored.score } : {}
}

/**
 * The single rule for ranking transcript isoforms against a structure, shared
 * by a picker UI and an auto-selection. An isoform whose translation is the
 * structure's sequence wins outright. Among the rest, the best alignment score
 * comes first, then the most identical residues, then length.
 *
 * The score has to lead: an isoform carrying an exon the structure lacks
 * aligns every structure residue too, across a gap, so it ties on identical
 * residues with the isoform the structure was made from (1MH1 against Rac1
 * and Rac1b).
 *
 * Each isoform that does not match exactly costs an O(len²) alignment, a
 * second of work for a titin-sized one, so a UI keeps the result rather than
 * ranking again on every render. One too long to align with the structure,
 * and not holding it, has no score and ranks after every scored one.
 */
export function classifyIsoforms({
  isoforms,
  structureSequence,
}: {
  isoforms: readonly Isoform[]
  structureSequence?: string
}): ClassifiedIsoforms {
  const matches: RankedIsoform[] = []
  const nonMatches: RankedIsoform[] = []
  const noData: string[] = []
  const structure = structureSequence
    ? stripStopCodon(structureSequence)
    : undefined
  for (const { id, seq } of isoforms) {
    if (seq === undefined) {
      noData.push(id)
    } else {
      const protein = stripStopCodon(seq)
      if (structure && protein === structure) {
        matches.push({ id, length: protein.length })
      } else {
        nonMatches.push({
          id,
          length: protein.length,
          ...(structure ? alignToStructure(protein, structure) : {}),
        })
      }
    }
  }
  const byLengthDesc = (a: RankedIsoform, b: RankedIsoform) =>
    b.length - a.length
  const byAlignmentThenLength = (a: RankedIsoform, b: RankedIsoform) =>
    (b.score ?? 0) - (a.score ?? 0) ||
    (b.identical ?? 0) - (a.identical ?? 0) ||
    byLengthDesc(a, b)
  return {
    matches: matches.toSorted(byLengthDesc),
    nonMatches: nonMatches.toSorted(byAlignmentThenLength),
    noData,
  }
}

/** The id of the isoform to open, by the ranking above. */
export function selectBestTranscript(args: {
  isoforms: readonly Isoform[]
  structureSequence?: string
}) {
  const { matches, nonMatches } = classifyIsoforms(args)
  return (matches[0] ?? nonMatches[0])?.id
}

/**
 * Which of a structure's protein chains isoforms are compared against: one some
 * isoform translates to exactly, else the chain `chooseMappedEntity` would map
 * the longest isoform to, never simply the first (CDK2, on 1H26). Undefined
 * when it maps the longest to none, every chain being too long to align with
 * it; the first chain when no isoform has a translation to compare.
 * `structureSequences` must hold protein chains only.
 */
export function pickStructureSequence(
  structureSequences: string[] | undefined,
  isoforms: readonly Isoform[] | undefined,
): string | undefined {
  const translations = (isoforms ?? []).flatMap(({ seq }) =>
    seq === undefined ? [] : [stripStopCodon(seq)],
  )
  const translated = new Set(translations)
  const exact = structureSequences?.find(s => translated.has(stripStopCodon(s)))
  if (exact !== undefined || !structureSequences) {
    return exact
  }
  const longest = translations.reduce<string | undefined>(
    (a, b) => (a !== undefined && a.length >= b.length ? a : b),
    undefined,
  )
  if (!longest) {
    return structureSequences[0]
  }
  const aligned = chooseMappedEntity(
    longest,
    structureSequences,
    'smith_waterman',
  )
  return aligned ? structureSequences[aligned.index] : undefined
}
