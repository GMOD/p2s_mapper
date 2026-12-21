import {
  pairwiseAlignmentProblem,
  pairwiseAlignmentSequenceProblem,
  structureAlignedSeq,
  transcriptAlignedSeq,
} from './mappings.ts'
import { stripStopCodon } from './stripStopCodon.ts'

import type { Entity } from './extractStructureSequences.ts'
import type { PairwiseAlignment } from './mappings.ts'

/**
 * The alignment without the terminal stop codons of its transcript row, which
 * an alignment made from an unstripped translation carries. A stop is no
 * residue of the structure, and every coordinate map counts the transcript
 * without it. A stop opposite a gap goes with its column. A global alignment
 * can instead set it opposite a structure residue, the first of a C-terminal
 * tag, since a mismatch costs less than opening a gap; that column keeps its
 * residue against a gap, unmapped. Returns `pa` itself when there are none.
 */
export function withoutStopColumns(pa: PairwiseAlignment): PairwiseAlignment {
  const t = transcriptAlignedSeq(pa)
  const s = structureAlignedSeq(pa)
  // the columns after the transcript's last residue that is not a stop
  let start = t.length
  while (start > 0 && (t[start - 1] === '-' || t[start - 1] === '*')) {
    start--
  }
  if (!t.includes('*', start)) {
    return pa
  }
  let tail = ''
  let structureTail = ''
  let consensusTail = ''
  for (let i = start; i < t.length; i++) {
    const stop = t[i] === '*'
    if (!stop || s[i] !== '-') {
      tail += stop ? '-' : t[i]!
      structureTail += s[i]!
      if (i < pa.consensus.length) {
        consensusTail += stop ? ' ' : pa.consensus[i]!
      }
    }
  }
  const [a, b] = pa.alns
  return {
    consensus: pa.consensus.slice(0, start) + consensusTail,
    alns: [
      { ...a, seq: t.slice(0, start) + tail },
      { ...b, seq: s.slice(0, start) + structureTail },
    ],
  }
}

/**
 * Which entity an externally supplied alignment describes, or why it
 * describes none: its transcript row has to spell this transcript and its
 * structure row one of the entities. Several chains can spell the same
 * sequence, so `preferredId` wins among them, and a protein chain wins over a
 * nucleic-acid chain of the same letters.
 */
export function entityAlignedTo(
  supplied: PairwiseAlignment,
  transcript: string,
  entities: readonly Entity[],
  preferredId?: string,
): { entityId: string } | { problem: string } {
  const alignment = withoutStopColumns(supplied)
  const t = stripStopCodon(transcript)
  const ownRow = structureAlignedSeq(alignment).replaceAll('-', '')
  const problem =
    pairwiseAlignmentProblem(alignment) ??
    pairwiseAlignmentSequenceProblem(alignment, t, ownRow)
  const rank = (e: Entity) =>
    (e.entityId === preferredId ? 0 : 2) + (e.nucleicAcid ? 1 : 0)
  const match = problem
    ? undefined
    : entities
        .toSorted((a, b) => rank(a) - rank(b))
        .find(
          e =>
            !pairwiseAlignmentSequenceProblem(
              alignment,
              t,
              stripStopCodon(e.seq),
            ),
        )
  return problem
    ? { problem }
    : match
      ? { entityId: match.entityId }
      : {
          problem: `The second sequence (${ownRow.length} residues) is not the sequence of any chain in this structure`,
        }
}
