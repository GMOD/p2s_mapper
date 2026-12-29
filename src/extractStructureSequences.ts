import { valuesByEntityAndLabelSeqId } from './residueWalk.ts'

/** A polymer entity of a loaded structure: its mmCIF entity id, its one-letter
 * sequence, and the molstar `label_seq_id` of each residue.
 *
 * Structure positions are 0-based indices into `seq`, and molstar selects
 * residues by `label_seq_id`. The two differ by 1 only when the entity's
 * sequence covers every residue from 1, which holds for any mmCIF with an
 * `entity_poly_seq` category (all of RCSB and AlphaFold) and for a PDB file
 * with SEQRES records, from which molstar builds that category.
 *
 * For a PDB file without SEQRES, molstar falls back to
 * `StructureSequence.fromHierarchy` and takes `label_seq_id` from the observed
 * residues' author numbering: a chain whose coordinates start at residue 94 has
 * seqIds 94.., and an unobserved loop leaves a gap. Adding 1 there is off by the
 * whole offset, in both directions, so convert through `seqIds`.
 */
export interface Entity {
  /** mmCIF entity id */
  entityId: string
  /** one letter per residue, observed or not */
  seq: string
  /** molstar `label_seq_id` per position of `seq` */
  seqIds: number[]
  /** author chain ids of this entity, e.g. ['A', 'B'] for a homodimer, as
   * the PDB entry page lists them */
  chains: string[]
  /** DNA, RNA or a hybrid, by molstar's entity subtype. A, C, G, T and U
   * are amino-acid letters too, so chooseMappedEntity skips these. */
  nucleicAcid?: boolean
  /** `auth_seq_id` per position: the depositors' numbering, which papers cite
   * (1TUP's position 154 is R248) and Mol*'s hover shows. For display only;
   * use `seqIds` to select residues in Mol*. Absent when the model has no
   * atomic hierarchy. See `residueNumber`. */
  authSeqIds?: number[]
  /** `pdbx_PDB_ins_code` per position, '' for none: an antibody's Kabat
   * numbering calls three residues 100, 100A and 100B, all with auth_seq_id
   * 100. Present only when some residue has one. See `residueLabel`. */
  authInsCodes?: string[]
  /** the UniProt entry the file says this entity was predicted from; see
   * `EntityUniProtReference` */
  uniProt?: EntityUniProtReference
}

/**
 * The UniProt entry a ModelCIF file names for an entity, in
 * `ma_target_ref_db_details`. AlphaFold DB writes it into every model, so a
 * complex's file says which protein each chain is, and an isoform model names
 * its isoform (P04637-2). Kept only when the stated span is exactly the
 * entity's length, so position `pos` is UniProt residue `start + pos`.
 */
export interface EntityUniProtReference {
  accession: string
  /** UniProt entry name, e.g. "GSTP1_HUMAN" */
  name?: string
  gene?: string
  /** 1-based UniProt residue of the entity's first position */
  start: number
}

export interface Column<T> {
  rowCount: number
  value(row: number): T
}

export interface StructureModel {
  obj?: {
    data: {
      entities?: {
        subtype: Column<string>
        getEntityIndex(id: string): number
      }
      sourceData?: { data: unknown }
      sequence: {
        sequences: readonly {
          entityId: string
          sequence: {
            code: {
              toArray(): ArrayLike<string>
            }
            seqId: {
              toArray(): ArrayLike<number>
            }
          }
        }[]
      }
      atomicHierarchy?: {
        chains: {
          label_entity_id: Column<string>
          auth_asym_id: Column<string>
        }
        residues?: {
          label_seq_id: Column<number>
          auth_seq_id: Column<number>
          pdbx_PDB_ins_code?: Column<string>
        }
        residueAtomSegments?: { offsets: ArrayLike<number>; count: number }
        chainAtomSegments?: { index: ArrayLike<number> }
      }
    }
  }
}

/** What the author calls a residue: 100 and A for "100A", no code for "100" */
interface AuthorNumber {
  number: number
  insCode: string
}

interface ObservedResidue extends AuthorNumber {
  /** author id of the chain the number was read from */
  chain: string
}

/** Each entity's observed residues by label_seq_id. The first chain carrying a
 * residue wins, so a homodimer's copies agree. */
function observedResiduesByEntity(model: StructureModel) {
  const { residues, residueAtomSegments, chainAtomSegments, chains } =
    model.obj?.data.atomicHierarchy ?? {}
  return residues && residueAtomSegments && chainAtomSegments && chains
    ? valuesByEntityAndLabelSeqId<ObservedResidue>(
        { residues, residueAtomSegments, chainAtomSegments, chains },
        (residue, atom) => ({
          number: residues.auth_seq_id.value(residue),
          insCode: residues.pdbx_PDB_ins_code?.value(residue).trim() ?? '',
          chain: chains.auth_asym_id.value(chainAtomSegments.index[atom]!),
        }),
      )
    : undefined
}

function nextInsCode(code: string) {
  return code === ''
    ? 'A'
    : /^[A-Y]$/.test(code)
      ? String.fromCharCode(code.charCodeAt(0) + 1)
      : ''
}

/**
 * Insertion codes for every position, and the author numbers they correct.
 * An unobserved run beside an inserted residue, whose author numbers leave it
 * no room (100B, then two missing, then 101), goes on lettering from the
 * residue before it (100C, 100D) where the offset fill would call it 101 and
 * 102 twice. Any other unobserved residue has no code. Undefined codes when
 * the entity has none.
 */
export function fillInsCodes(
  seqIds: number[],
  authSeqIds: number[],
  observed: Map<number, string> | undefined,
): { authSeqIds: number[]; authInsCodes?: string[] } {
  const codes = seqIds.map(id => observed?.get(id) ?? '')
  if (!observed || codes.every(c => c === '')) {
    return { authSeqIds }
  }
  const auth = [...authSeqIds]
  let prev: number | undefined
  for (let i = 0; i < seqIds.length; i++) {
    if (!observed.has(seqIds[i]!)) {
      continue
    }
    const missing = prev === undefined ? 0 : i - prev - 1
    if (
      prev !== undefined &&
      missing > 0 &&
      (codes[prev] !== '' || codes[i] !== '') &&
      auth[i]! - auth[prev]! <= missing
    ) {
      for (let k = prev + 1; k < i; k++) {
        auth[k] = auth[k - 1]!
        codes[k] = nextInsCode(codes[k - 1]!)
      }
    }
    prev = i
  }
  return { authSeqIds: auth, authInsCodes: codes }
}

/**
 * Author numbering for every SEQRES position, observed or not. A residue with
 * no atoms has no auth_seq_id of its own, so it takes the offset of the nearest
 * observed residue before it (after it, at an unobserved N-terminus): a
 * disordered loop keeps counting the way the paper does. With nothing observed
 * the label numbering stands.
 */
export function fillAuthSeqIds(
  seqIds: number[],
  observed: Map<number, number> | undefined,
) {
  const out: number[] = []
  let offset: number | undefined
  const firstObserved = seqIds.find(id => observed?.has(id))
  if (firstObserved !== undefined) {
    offset = observed!.get(firstObserved)! - firstObserved
  }
  for (const id of seqIds) {
    const auth = observed?.get(id)
    if (auth !== undefined) {
      offset = auth - id
    }
    out.push(id + (offset ?? 0))
  }
  return out
}

/** The number a residue is called by: author numbering when the file carries
 * it, else molstar's label_seq_id, which is the author numbering already for a
 * SEQRES-less PDB and 1..N for everything else. */
export function residueNumber(entity: Entity | undefined, pos: number) {
  return entity?.authSeqIds?.[pos] ?? entity?.seqIds[pos] ?? pos + 1
}

/** A residue's insertion code, '' for none; see `Entity.authInsCodes`. */
export function residueInsertionCode(entity: Entity | undefined, pos: number) {
  return entity?.authInsCodes?.[pos] ?? ''
}

/** What to call a residue: its number and insertion code, "100A", the way
 * the file and Mol*'s hover write it. Plain "100" for most residues. */
export function residueLabel(entity: Entity | undefined, pos: number) {
  return `${residueNumber(entity, pos)}${residueInsertionCode(entity, pos)}`
}

/** The 0-based position of the residue numbered `number` with that insertion
 * code, '' for none, so 100 finds residue 100 and not 100A; undefined when
 * no residue carries it. */
export function residuePosition(
  entity: Entity | undefined,
  number: number,
  insertionCode = '',
) {
  for (let pos = 0; pos < (entity?.seq.length ?? 0); pos++) {
    if (
      residueNumber(entity, pos) === number &&
      residueInsertionCode(entity, pos) === insertionCode
    ) {
      return pos
    }
  }
  return undefined
}

function chainsByEntity(model: StructureModel) {
  const chains = model.obj?.data.atomicHierarchy?.chains
  const byEntity = new Map<string, string[]>()
  if (chains) {
    for (let i = 0; i < chains.label_entity_id.rowCount; i++) {
      const entityId = chains.label_entity_id.value(i)
      const chain = chains.auth_asym_id.value(i)
      const list = byEntity.get(entityId) ?? []
      if (!list.includes(chain)) {
        list.push(chain)
      }
      byEntity.set(entityId, list)
    }
  }
  return byEntity
}

// mmCIF entity_poly.type values for nucleic-acid polymers. Molstar derives the
// subtype from residue components when a file (PDB format) carries no
// entity_poly, so the flag is available for either format.
const NUCLEIC_ACID_SUBTYPES = new Set([
  'polydeoxyribonucleotide',
  'polyribonucleotide',
  'polydeoxyribonucleotide/polyribonucleotide hybrid',
  'peptide nucleic acid',
])

function isNucleicAcid(model: StructureModel, entityId: string) {
  const entities = model.obj?.data.entities
  if (!entities) {
    return false
  }
  const index = entities.getEntityIndex(entityId)
  return index >= 0 && NUCLEIC_ACID_SUBTYPES.has(entities.subtype.value(index))
}

/** The slice of molstar's MmcifFormat data read here; other formats have no
 * `db` or `frame`. `frame` is the parsed file itself, holding every field it
 * writes, where `db` keeps only those molstar's schema names: its
 * `ma_target_ref_db_details` has no `gene_name`. */
interface MmcifSourceData {
  db?: {
    entity_poly?: {
      entity_id: Column<string>
      pdbx_seq_one_letter_code_can: Column<string>
    }
  }
  frame?: {
    categories: Record<
      string,
      | {
          rowCount: number
          getField(name: string): { str(row: number): string } | undefined
        }
      | undefined
    >
  }
}

function mmcifSource(model: StructureModel) {
  return model.obj?.data.sourceData?.data as MmcifSourceData | undefined
}

/** Each entity's UniProt reference, with the length of the span it states */
function uniProtReferencesByEntity(model: StructureModel) {
  const refs = mmcifSource(model)?.frame?.categories.ma_target_ref_db_details
  const byEntity = new Map<
    string,
    { reference: EntityUniProtReference; length: number }
  >()
  const field = (name: string, row: number) =>
    refs?.getField(name)?.str(row) ?? ''
  for (let i = 0; i < (refs?.rowCount ?? 0); i++) {
    const accession = field('db_accession', i)
    const start = Number(field('seq_db_align_begin', i))
    const end = Number(field('seq_db_align_end', i))
    if (
      field('db_name', i) === 'UNP' &&
      accession &&
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 1
    ) {
      byEntity.set(field('target_entity_id', i), {
        reference: {
          accession,
          name: field('db_code', i) || undefined,
          gene: field('gene_name', i) || undefined,
          start,
        },
        length: end - start + 1,
      })
    }
  }
  return byEntity
}

function canonicalSequencesByEntity(model: StructureModel) {
  const entityPoly = mmcifSource(model)?.db?.entity_poly
  const byEntity = new Map<string, string>()
  if (entityPoly) {
    for (let i = 0; i < entityPoly.entity_id.rowCount; i++) {
      byEntity.set(
        entityPoly.entity_id.value(i),
        entityPoly.pdbx_seq_one_letter_code_can.value(i).replaceAll(/\s/g, ''),
      )
    }
  }
  return byEntity
}

/** One chain's author numbers by label_seq_id, read when first asked for */
type ChainNumbers = () => Map<number, AuthorNumber>

/**
 * The author number the file states for every residue of every chain, observed
 * or not, by entity and author chain id. RCSB writes the category into each
 * entry; a PDB file has none, and other programs may leave it out. A row with
 * no number is skipped.
 */
function depositedNumbersByEntity(model: StructureModel) {
  const scheme = mmcifSource(model)?.frame?.categories.pdbx_poly_seq_scheme
  const entityIds = scheme?.getField('entity_id')
  const chainIds = scheme?.getField('pdb_strand_id')
  const seqIds = scheme?.getField('seq_id')
  const numbers = scheme?.getField('pdb_seq_num')
  const insCodes = scheme?.getField('pdb_ins_code')
  const byEntity = new Map<string, Map<string, ChainNumbers>>()
  if (!scheme || !entityIds || !chainIds || !seqIds || !numbers) {
    return byEntity
  }
  const readRows = (rows: number[]) => {
    const chain = new Map<number, AuthorNumber>()
    for (const row of rows) {
      const number = numbers.str(row)
      if (/^-?\d+$/.test(number)) {
        chain.set(Number(seqIds.str(row)), {
          number: Number(number),
          insCode: insCodes?.str(row) ?? '',
        })
      }
    }
    return chain
  }
  const rowsByEntity = new Map<string, Map<string, number[]>>()
  for (let row = 0; row < scheme.rowCount; row++) {
    const entityId = entityIds.str(row)
    const chainId = chainIds.str(row)
    const chains = rowsByEntity.get(entityId) ?? new Map<string, number[]>()
    rowsByEntity.set(entityId, chains)
    const rows = chains.get(chainId)
    if (rows) {
      rows.push(row)
    } else {
      chains.set(chainId, [row])
    }
  }
  // a capsid has a thousand copies of a chain, and the first usually serves
  for (const [entityId, chains] of rowsByEntity) {
    byEntity.set(
      entityId,
      new Map(
        Array.from(chains, ([chainId, rows]) => {
          let chain: Map<number, AuthorNumber> | undefined
          return [chainId, () => (chain ??= readRows(rows))] as const
        }),
      ),
    )
  }
  return byEntity
}

/**
 * The chain to number an unobserved run from. Copies of an entity can be
 * numbered differently (5IK3's chain A has 107A to 107E where chain C has 108
 * to 111A), so it has to give the observed residues on both sides of the run
 * the numbers they already have: the chain the one before was read from, then
 * the one after's, then any copy.
 *
 * Undefined when no chain does and states a number for the whole run, as where
 * the two sides were read from copies that disagree, or in a file whose atoms
 * were renumbered and whose scheme was not. A chain that fits one side only
 * could repeat the number of the residue on the other.
 */
function chainForRun(
  run: number[],
  sides: (ObservedResidue & { seqId: number })[],
  chains: Map<string, ChainNumbers>,
) {
  const candidates = [
    ...sides.map(side => chains.get(side.chain)),
    ...chains.values(),
  ].filter(chain => chain !== undefined)
  const fits = (chain: ChainNumbers, side: (typeof sides)[number]) => {
    const stated = chain().get(side.seqId)
    return stated?.number === side.number && stated.insCode === side.insCode
  }
  const complete = (chain: ChainNumbers) => run.every(id => chain().has(id))
  return candidates.find(c => sides.every(side => fits(c, side)) && complete(c))
}

/**
 * Author numbering for every position of an entity. An observed residue has the
 * number on its atoms. An unobserved one has the number the file states for it,
 * which depositors choose either way: 1A3B letters the loop missing after 147
 * 147A to 147F, and 2BVX numbers the one missing after 148 as 149 to 149D.
 * Where the file does not say, fillAuthSeqIds and fillInsCodes infer it.
 */
function authorNumbers(
  seqIds: number[],
  observed: Map<number, ObservedResidue> | undefined,
  chains: Map<string, ChainNumbers> | undefined,
) {
  const inferred = fillInsCodes(
    seqIds,
    fillAuthSeqIds(
      seqIds,
      mapValues(observed, r => r.number),
    ),
    mapValues(observed, r => r.insCode),
  )
  if (!chains) {
    return inferred
  }
  const authSeqIds = [...inferred.authSeqIds]
  const authInsCodes = inferred.authInsCodes ?? seqIds.map(() => '')
  const sideAt = (pos: number) => {
    const seqId = seqIds[pos]
    const residue = seqId === undefined ? undefined : observed?.get(seqId)
    return residue ? [{ ...residue, seqId: seqId! }] : []
  }
  let start = 0
  while (start < seqIds.length) {
    let end = start
    while (end < seqIds.length && !observed?.has(seqIds[end]!)) {
      end++
    }
    if (end > start) {
      const run = seqIds.slice(start, end)
      const sides = [...sideAt(start - 1), ...sideAt(end)]
      const chain = chainForRun(run, sides, chains)
      if (chain) {
        for (const [i, id] of run.entries()) {
          const { number, insCode } = chain().get(id)!
          authSeqIds[start + i] = number
          authInsCodes[start + i] = insCode
        }
      }
    }
    start = end + 1
  }
  return {
    authSeqIds,
    ...(authInsCodes.some(c => c !== '') ? { authInsCodes } : {}),
  }
}

function mapValues<T, U>(
  map: Map<number, T> | undefined,
  valueOf: (value: T) => U,
) {
  return map && new Map(Array.from(map, ([k, v]) => [k, valueOf(v)] as const))
}

/**
 * One letter per position, so `seq[pos]` and `seqIds[pos]` name the same
 * residue. Molstar's `label` column is not that: it spells a residue with no
 * one-letter code by its component id (MSE, TPO, ACE) and an alternate site as
 * "(S|P)", which shifted every later position. `code` writes X for those; the
 * mmCIF canonical sequence then supplies the parent residue (MSE is M). A
 * chromophore it spells "TYG" is three letters for one position, so that one
 * stays X, and the residues on each side of it are read from their own end.
 */
export function oneLetterSequence(
  codes: ArrayLike<string>,
  canonical: string | undefined,
) {
  const letters = Array.from(codes)
  const extra = (canonical?.length ?? 0) - letters.length
  const wide = extra > 0 ? wideResidue(letters, canonical!) : undefined
  return letters
    .map((c, i) =>
      c !== 'X' || !canonical
        ? c
        : extra === 0 || (wide && i < wide.first)
          ? canonical[i]!
          : wide && i > wide.last
            ? canonical[i + extra]!
            : c,
    )
    .join('')
}

/**
 * The X that takes up every letter a longer canonical sequence has to spare:
 * the letters before it match from the start, those after it from the end. A
 * run of neighbouring X's can each fit, so the first and last that do.
 * Undefined when no single one explains the difference.
 */
function wideResidue(letters: string[], canonical: string) {
  const extra = canonical.length - letters.length
  const differs = (offset: number) => (c: string, i: number) =>
    c !== 'X' && c !== canonical[i + offset]
  const mismatch = letters.findIndex(differs(0))
  const from = Math.max(letters.findLastIndex(differs(extra)), 0)
  const to = mismatch === -1 ? letters.length - 1 : mismatch
  const first = letters.indexOf('X', from)
  return first === -1 || first > to
    ? undefined
    : { first, last: letters.lastIndexOf('X', to) }
}

export function extractEntities(model: StructureModel): Entity[] | undefined {
  const chains = chainsByEntity(model)
  const observed = observedResiduesByEntity(model)
  const deposited = depositedNumbersByEntity(model)
  const canonical = canonicalSequencesByEntity(model)
  const references = uniProtReferencesByEntity(model)
  return model.obj?.data.sequence.sequences.map(s => {
    const seqIds = Array.from(s.sequence.seqId.toArray())
    const seq = oneLetterSequence(
      s.sequence.code.toArray(),
      canonical.get(s.entityId),
    )
    const ref = references.get(s.entityId)
    const uniProt = ref?.length === seq.length ? ref.reference : undefined
    return {
      entityId: s.entityId,
      seq,
      seqIds,
      chains: chains.get(s.entityId) ?? [],
      ...(isNucleicAcid(model, s.entityId) ? { nucleicAcid: true } : {}),
      ...(observed
        ? authorNumbers(
            seqIds,
            observed.get(s.entityId),
            deposited.get(s.entityId),
          )
        : {}),
      ...(uniProt ? { uniProt } : {}),
    }
  })
}

/** A user-facing name for an entity: its chains when known, else its id. */
export function entityLabel(entity: Entity) {
  const chains =
    entity.chains.length > 0
      ? `Chain ${entity.chains.join('/')}`
      : `Entity ${entity.entityId}`
  return `${chains} (${entity.seq.length} ${entity.nucleicAcid ? 'nt' : 'aa'})`
}

/** The protein chains' sequences, for ranking isoforms against a structure.
 * DNA chains are left out, because their letters align as amino acids. */
export function extractStructureSequences(
  model: StructureModel,
): string[] | undefined {
  return extractEntities(model)
    ?.filter(e => !e.nucleicAcid)
    .map(e => e.seq)
}

/** The molstar `label_seq_id` of one 0-based structure position, or
 * undefined for a position the entity lacks or no position at all. */
export function labelSeqIdAt(
  entity: { seqIds: readonly number[] },
  pos: number | undefined,
) {
  return pos === undefined ? undefined : entity.seqIds[pos]
}

/**
 * The molstar `label_seq_id`s for a set of 0-based structure positions. Unknown
 * positions are dropped rather than guessed, so an out-of-range position paints
 * nothing instead of painting something wrong.
 */
export function toLabelSeqIds(
  entity: Entity | undefined,
  positions: Iterable<number>,
): number[] {
  if (!entity) {
    return []
  }
  const out: number[] = []
  for (const pos of positions) {
    const id = entity.seqIds[pos]
    if (id !== undefined) {
      out.push(id)
    }
  }
  return out
}

/** As toLabelSeqIds, for a half-open [start, end) structure-position range. */
export function rangeToLabelSeqIds(
  entity: Entity | undefined,
  range: { start: number; end: number } | undefined,
): number[] {
  if (!entity || !range) {
    return []
  }
  const start = Math.max(0, range.start)
  const end = Math.min(entity.seqIds.length, range.end)
  return end > start ? entity.seqIds.slice(start, end) : []
}

/** Reverse of `seqIds`: molstar's label_seq_id -> 0-based structure position. */
export function makeLabelSeqIdIndex(entity: Entity | undefined) {
  const index = new Map<number, number>()
  entity?.seqIds.forEach((id, pos) => {
    // first wins: duplicate ids (micro-heterogeneity) collapse to one residue
    if (!index.has(id)) {
      index.set(id, pos)
    }
  })
  return index
}
