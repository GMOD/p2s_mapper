// What RCSB knows about one PDB entry that a mapping needs, in one GraphQL
// call: each polymer entity's sequence, its author chains, and its alignment
// to UniProt. The alignment is what SIFTS publishes per chain, numbered the
// same way (`entity_beg_seq_id` is label_seq_id, 1-based into the SEQRES), in
// a tenth of the time. See `regionPairs` for what it gets wrong.

import { alignmentQuality, isLowSimilarity } from './alignmentQuality.ts'
import { HttpError, jsonfetch } from './fetchUtils.ts'
import { withHeader } from './headers.ts'
import {
  finiteNumber,
  graphqlString,
  isRecord,
  records,
  strings,
  text,
} from './json.ts'
import { structureSeqVsTranscriptSeqMap } from './mappings.ts'
import { alignSequences, alignmentTooLarge } from './pairwiseAlignment.ts'
import { withRetries } from './retry.ts'
import { parsePdbEntityId } from './structureUrls.ts'

import type { FetchOptions } from './fetchUtils.ts'
import type {
  UniProtStructureMapping,
  UniProtStructureSegment,
} from './pdbUniProtMapping.ts'

export const RCSB_DATA_GRAPHQL_URL = 'https://data.rcsb.org/graphql'

export interface PdbEntry {
  /** every UniProt accession the entry's entities align to */
  mappings: UniProtStructureMapping[]
  /** one sequence per protein entity, in entity order; nucleic acids left
   * out, since A, C, G, T and U are amino-acid letters too */
  proteinSequences: string[]
}

export function pdbEntryQuery(pdbId: string) {
  return `{ entry(entry_id: ${graphqlString(pdbId.toUpperCase())}) { polymer_entities {
  rcsb_id
  entity_poly { type pdbx_seq_one_letter_code pdbx_seq_one_letter_code_can }
  chem_comp_nstd_monomers { chem_comp { id mon_nstd_parent_comp_id one_letter_code } }
  rcsb_polymer_entity_container_identifiers { auth_asym_ids }
  rcsb_polymer_entity_align {
    reference_database_name reference_database_accession
    aligned_regions { entity_beg_seq_id ref_beg_seq_id length }
  }
  uniprots { rcsb_id rcsb_uniprot_entry_name rcsb_uniprot_protein { sequence } }
} } }`
}

/**
 * A GraphQL request. The server answers 200 whatever happened, so a failure
 * is read from the body's `errors`, and counts as a 400: the server
 * understood the query and declined it, so asking again gets the same answer.
 */
export async function graphqlFetch(
  url: string,
  query: string,
  variables: Record<string, unknown> | undefined,
  opts?: FetchOptions,
) {
  const json: unknown = await jsonfetch(url, {
    ...opts,
    method: 'POST',
    headers: withHeader(opts?.headers, 'Content-Type', 'application/json'),
    body: JSON.stringify({ query, variables }),
  })
  const errors = isRecord(json) ? json.errors : undefined
  if (Array.isArray(errors) && errors.length > 0) {
    const first: unknown = errors[0]
    const message =
      isRecord(first) && typeof first.message === 'string'
        ? first.message
        : 'unknown error'
    throw new HttpError(`${new URL(url).host}: ${message}`, 400)
  }
  return isRecord(json) ? json.data : undefined
}

/**
 * The entry, retried as `withRetries` does: one failed request would otherwise
 * leave a fusion construct mapped onto its partner for the whole session. An
 * id RCSB has no entry for is a 404, which is not retried, since that answer
 * cannot change.
 */
export async function fetchPdbEntry(
  pdbId: string,
  opts?: FetchOptions,
): Promise<PdbEntry> {
  const { signal, ...rest } = opts ?? {}
  return withRetries(async attempt => {
    const entry = parsePdbEntry(
      await graphqlFetch(
        RCSB_DATA_GRAPHQL_URL,
        pdbEntryQuery(pdbId),
        undefined,
        {
          ...rest,
          signal: attempt,
        },
      ),
    )
    if (!entry) {
      throw new HttpError(`RCSB has no entry ${pdbId.toUpperCase()}`, 404)
    }
    return entry
  }, signal)
}

/**
 * The two chain ids of every polymer entity of an entry. RCSB lists an
 * entity's `asym_ids` (mmCIF `label_asym_id`) and `auth_asym_ids` (the
 * depositor's) as parallel lists.
 */
export function labelChainsQuery(pdbId: string) {
  return `{ entry(entry_id: ${graphqlString(pdbId.toUpperCase())}) { polymer_entities { rcsb_polymer_entity_container_identifiers { asym_ids auth_asym_ids } } } }`
}

/**
 * Parses the `data` of `labelChainsQuery` into a map from each author chain id
 * to its `label_asym_id`. The two differ for many entries: 1HZH's author chains
 * H and L are label chains A and C. A mapping names a chain by one kind of id
 * and a reader has to know which, since a label id of one chain can equal the
 * author id of another.
 */
export function parseLabelChains(data: unknown) {
  const chains = new Map<string, string>()
  const entry = isRecord(data) ? data.entry : undefined
  const entities = isRecord(entry) ? entry.polymer_entities : undefined
  for (const entity of Array.isArray(entities) ? entities : []) {
    const ids = isRecord(entity)
      ? entity.rcsb_polymer_entity_container_identifiers
      : undefined
    const auth = strings(isRecord(ids) ? ids.auth_asym_ids : undefined)
    const label = strings(isRecord(ids) ? ids.asym_ids : undefined)
    if (auth.length === label.length) {
      for (const [i, chain] of auth.entries()) {
        chains.set(chain, label[i]!)
      }
    }
  }
  return chains
}

/** Author chain id to `label_asym_id` for every chain of an entry, retried
 * as `withRetries` does. */
export async function fetchLabelChains(pdbId: string, opts?: FetchOptions) {
  const { signal, ...rest } = opts ?? {}
  return parseLabelChains(
    await withRetries(
      attempt =>
        graphqlFetch(
          RCSB_DATA_GRAPHQL_URL,
          labelChainsQuery(pdbId),
          undefined,
          {
            ...rest,
            signal: attempt,
          },
        ),
      signal,
    ),
  )
}

/** The entry's UniProt alignment alone. */
export async function fetchUniProtStructureMappings(
  pdbId: string,
  opts?: FetchOptions,
) {
  return (await fetchPdbEntry(pdbId, opts)).mappings
}

/**
 * Parses the `data` of `pdbEntryQuery`. Undefined when RCSB has no such
 * entry; an entry nothing aligns to UniProt (DNA alone, say) parses to no
 * mappings. An unparseable alignment is skipped rather than failing the
 * entry, so a chimera with one malformed region still maps its other chains.
 */
export function parsePdbEntry(data: unknown): PdbEntry | undefined {
  const entry = isRecord(data) ? data.entry : undefined
  if (!isRecord(entry)) {
    return undefined
  }
  const entities = Array.isArray(entry.polymer_entities)
    ? entry.polymer_entities.filter(isRecord)
    : []
  const byAccession = new Map<string, UniProtStructureMapping>()
  const proteinSequences: string[] = []
  for (const entity of entities.toSorted(
    (a, b) => entityNumber(a.rcsb_id) - entityNumber(b.rcsb_id),
  )) {
    const entityId = String(entityNumber(entity.rcsb_id))
    const poly = isRecord(entity.entity_poly) ? entity.entity_poly : undefined
    const sequence = poly?.pdbx_seq_one_letter_code_can
    if (
      typeof poly?.type === 'string' &&
      poly.type.startsWith('polypeptide') &&
      typeof sequence === 'string' &&
      sequence.length > 0
    ) {
      proteinSequences.push(sequence)
    }
    const ids = entity.rcsb_polymer_entity_container_identifiers
    const chains = strings(isRecord(ids) ? ids.auth_asym_ids : undefined)
    const letters = entityLetters(entity)
    const names = new Map(
      (Array.isArray(entity.uniprots) ? entity.uniprots : [])
        .filter(isRecord)
        .map(u => [u.rcsb_id, strings(u.rcsb_uniprot_entry_name)[0]] as const),
    )
    const uniProtSequences = new Map(
      records(entity.uniprots).map(
        u =>
          [
            u.rcsb_id,
            isRecord(u.rcsb_uniprot_protein)
              ? text(u.rcsb_uniprot_protein.sequence)
              : undefined,
          ] as const,
      ),
    )
    for (const align of Array.isArray(entity.rcsb_polymer_entity_align)
      ? entity.rcsb_polymer_entity_align.filter(isRecord)
      : []) {
      const accession = align.reference_database_accession
      if (
        align.reference_database_name !== 'UniProt' ||
        typeof accession !== 'string'
      ) {
        continue
      }
      const segments = (
        Array.isArray(align.aligned_regions) ? align.aligned_regions : []
      ).flatMap(region =>
        parseSegments(
          region,
          entityId,
          chains,
          letters,
          uniProtSequences.get(accession) ?? '',
        ),
      )
      if (segments.length === 0) {
        continue
      }
      const mapping = byAccession.get(accession) ?? {
        accession,
        name: names.get(accession),
        segments: [],
      }
      mapping.segments.push(...segments)
      byAccession.set(accession, mapping)
    }
  }
  return { mappings: [...byAccession.values()], proteinSequences }
}

function entityNumber(rcsbId: unknown) {
  return (
    (typeof rcsbId === 'string'
      ? parsePdbEntityId(rcsbId)?.entity
      : undefined) ?? NaN
  )
}

/** Residues of an entity as the letters of its protein, each with the 0-based
 * structure position holding it. */
interface EntityLetters {
  letters: string
  positions: number[]
}

/**
 * The entity's sequence letter by letter. Several residues of the protein can
 * become one of the structure: GFP's chromophore CRO is T65, Y66 and G67, so
 * its three letters share a position.
 */
function entityLetters(entity: Record<string, unknown>): EntityLetters {
  const components = new Map<string, string>()
  for (const { chem_comp: comp } of records(entity.chem_comp_nstd_monomers)) {
    if (isRecord(comp) && typeof comp.id === 'string') {
      const code = text(comp.one_letter_code) ?? 'X'
      const parents = strings(comp.mon_nstd_parent_comp_id).length
      components.set(
        comp.id,
        code.length >= parents ? code : 'X'.repeat(parents),
      )
    }
  }
  const poly = isRecord(entity.entity_poly) ? entity.entity_poly : undefined
  const sequence = text(poly?.pdbx_seq_one_letter_code) ?? ''
  let letters = ''
  const positions: number[] = []
  let pos = 0
  // "(MSE)SKGE...": a component in parentheses is one residue
  for (const [residue, component] of sequence.matchAll(/\(([^)]*)\)|\S/g)) {
    const own =
      component === undefined ? residue : (components.get(component) ?? 'X')
    letters += own
    positions.push(...Array.from(own, () => pos))
    pos++
  }
  return { letters, positions }
}

// Below this a chance match moves a region that was right: a gain of 2 or 3
// put the collagen peptides of 6HG7 and 7XAN on another repeat. Against SIFTS,
// 5 left the fewest residues wrong of the 2 to 10 tried.
const MIN_GAIN = 5

/** A 0-based structure position and the 1-based UniProt residue it holds */
interface ResiduePair {
  pos: number
  unp: number
}

/**
 * The residues of one aligned region. SIFTS states only a region's ends, and
 * RCSB reads it as one ungapped stretch even where the construct deletes a
 * loop or numbers a chromophore as one residue, which put UniProt features on
 * the wrong residue past that point in 44 of 1,500 entities sampled
 * (2026-12-26): 615 of 671 residues in 3V99. So the region's residues are
 * aligned to the UniProt sequence, and that alignment is taken where it pairs
 * MIN_GAIN more identical residues than the stretch does. A protein past
 * `alignmentTooLarge` keeps the stretch.
 */
function regionPairs(
  { letters, positions }: EntityLetters,
  uniProtSequence: string,
  refBeg: number,
): ResiduePair[] {
  const stretch = positions.map((pos, i) => ({ pos, unp: refBeg + i }))
  const identical = stretch.filter(
    ({ unp }, i) => letters[i] === uniProtSequence[unp - 1],
  ).length
  if (
    uniProtSequence === '' ||
    letters.length - identical < MIN_GAIN ||
    alignmentTooLarge(letters.length, uniProtSequence.length)
  ) {
    return stretch
  }
  const alignment = alignSequences(uniProtSequence, letters, 'smith_waterman')
  const quality = alignmentQuality(alignment)
  return quality.identical >= identical + MIN_GAIN && !isLowSimilarity(quality)
    ? Object.entries(
        structureSeqVsTranscriptSeqMap(alignment)
          .structureSeqToTranscriptSeqPosition,
      ).map(([i, unp]) => ({ pos: positions[Number(i)]!, unp: unp + 1 }))
    : stretch
}

/**
 * The segments of one aligned region, for each chain carrying the entity, so a
 * PDB-format file, whose entities Mol* numbers per chain, still matches by
 * chain.
 */
function parseSegments(
  region: unknown,
  entityId: string,
  chains: string[],
  { letters, positions }: EntityLetters,
  uniProtSequence: string,
): UniProtStructureSegment[] {
  if (!isRecord(region)) {
    return []
  }
  const entityBeg = finiteNumber(region.entity_beg_seq_id)
  const refBeg = finiteNumber(region.ref_beg_seq_id)
  const length = finiteNumber(region.length)
  if (
    entityBeg === undefined ||
    refBeg === undefined ||
    length === undefined ||
    length < 1
  ) {
    return []
  }
  // SEQRES/label_seq_id is 1-based, structure positions are 0-based
  const structBeg = entityBeg - 1
  const from = positions.indexOf(structBeg)
  const to = positions.lastIndexOf(structBeg + length - 1) + 1
  const residues =
    from !== -1 && to > from
      ? {
          letters: letters.slice(from, to),
          positions: positions.slice(from, to),
        }
      : {
          letters: 'X'.repeat(length),
          positions: Array.from({ length }, (_, i) => structBeg + i),
        }
  const segments: UniProtStructureSegment[] = []
  for (const { pos, unp } of regionPairs(residues, uniProtSequence, refBeg)) {
    const last = segments.at(-1)
    if (last?.unpEnd === unp - 1 && last.structEnd === pos - 1) {
      last.unpEnd = unp
      last.structEnd = pos
    } else {
      segments.push({
        entityId,
        unpStart: unp,
        unpEnd: unp,
        structStart: pos,
        structEnd: pos,
      })
    }
  }
  return chains.length === 0
    ? segments
    : chains.flatMap(chainId =>
        segments.map(segment => ({ ...segment, chainId })),
      )
}
