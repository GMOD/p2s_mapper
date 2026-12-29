// Structure URL builders and target parsers, with no dependencies.

const ALPHAFOLD_VERSION = 'v6'

// UniProt endpoints. rest.* is the machine API, serving the features as GFF
// and the sequence as FASTA; www.*/entry is the entry page for people.
export function uniprotGffUrl(uniprotId: string) {
  return `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(uniprotId)}.gff`
}

export function uniprotFastaUrl(uniprotId: string) {
  return `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(uniprotId)}.fasta`
}

export function uniprotEntryUrl(uniprotId: string) {
  return `https://www.uniprot.org/uniprotkb/${encodeURIComponent(uniprotId)}/entry`
}

/**
 * The guessed filename of an accession's canonical AlphaFold model. A guess:
 * the F1 fragment does not exist past the length cap and the version moves, so
 * this is the last resort when the prediction API cannot be reached. Ask
 * `fetchAlphaFoldModels` for the real files.
 */
export function getAlphaFoldStructureUrl(
  uniprotId: string,
  version = ALPHAFOLD_VERSION,
) {
  return `https://alphafold.ebi.ac.uk/files/AF-${encodeURIComponent(uniprotId)}-F1-model_${version}.cif`
}

export function getPdbStructureUrl(pdbId: string) {
  return `https://files.rcsb.org/download/${encodeURIComponent(pdbId)}.cif`
}

// A PDB id is four characters, the first a digit (1TUP, 6ZIO), or the
// extended form `pdb_` and eight characters (pdb_00001tup), the only form
// wwPDB issues from 2027-07-21. RCSB already answers an existing entry by
// either, and names it by the short form while it has one.
const PDB_ID = '(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})'
const PDB_ID_ONLY = new RegExp(`^${PDB_ID}$`, 'i')
const PDB_ENTITY_ID = new RegExp(`^(${PDB_ID})_(\\d+)$`, 'i')
const PDB_ARCHIVE_FILE = new RegExp(
  `^(?:pdb)?(${PDB_ID})(?:_updated)?\\.(?:cif|bcif|pdb|ent)(?:\\.gz)?$`,
  'i',
)
// Foldseek names a pdb100 hit by the assembly file and chain it searched
const FOLDSEEK_PDB_TARGET = new RegExp(`^(${PDB_ID})(?:[-_.]|$)`, 'i')

/** Whether a string is a PDB id, short or extended. Checked before a typed one
 * reaches a fetch, so three characters on the way to four are not a 404
 * apiece. */
export function isPdbId(value: string) {
  return PDB_ID_ONLY.test(value)
}

/**
 * The entry and entity number of an RCSB polymer entity id, `1TUP_3` or
 * `PDB_00001TUP_3`, the entry lowercased. Undefined for anything else, such
 * as RCSB's computed models (`AF_AFP04637F1_1`). Split on the last `_`, since
 * an extended entry id holds one of its own.
 */
export function parsePdbEntityId(rcsbId: string) {
  const match = PDB_ENTITY_ID.exec(rcsbId)
  return match
    ? { pdbId: match[1]!.toLowerCase(), entity: Number(match[2]) }
    : undefined
}

export function rcsbEntryUrl(pdbId: string) {
  return `https://www.rcsb.org/structure/${encodeURIComponent(pdbId.toUpperCase())}`
}

/**
 * Resolve the `{ pdbId }` shorthand to a structure URL, so a hand-written config
 * or a short launch URL needs no RCSB filename. An explicit `url` (or inline
 * `data`) always wins, and resolving an already-resolved spec returns the same
 * url.
 *
 * `uniprotId` and `alphaFoldComplexId` resolve to no url and still outrank a
 * `pdbId`. AlphaFold DB's files change (an isoform model, several fragments, a
 * new model version), so the caller keeps the id and asks
 * `fetchAlphaFoldModels` or `fetchAlphaFoldComplexModel` which file to open.
 */
export function resolveStructureUrl({
  url,
  data,
  uniprotId,
  alphaFoldComplexId,
  pdbId,
}: {
  url?: string
  data?: string
  uniprotId?: string
  alphaFoldComplexId?: string
  pdbId?: string
}) {
  if (url !== undefined || data !== undefined) {
    return url
  }
  return uniprotId !== undefined ||
    alphaFoldComplexId !== undefined ||
    pdbId === undefined
    ? undefined
    : getPdbStructureUrl(pdbId)
}

// Hosts that serve the PDB archive, so a 4-character filename there really is
// that PDB entry. Restricted deliberately: a user-uploaded model happening to be
// named 1abc.cif must not pick up 1ABC's UniProt annotations.
const PDB_ARCHIVE_HOSTS = [
  'files.rcsb.org',
  'models.rcsb.org',
  'files.wwpdb.org',
  'www.ebi.ac.uk',
  'ftp.ebi.ac.uk',
]

/**
 * The PDB id of a structure URL from the PDB archive, lowercased, or undefined
 * for any other URL. Accepts the filename forms those hosts serve, e.g.
 * `1TUP.cif`, `pdb1tup.ent.gz`, `1tup_updated.cif`, `pdb_00001tup.cif`.
 */
export function getPdbIdFromUrl(url: string) {
  const { host, file } = (() => {
    try {
      const parsed = new URL(url)
      return { host: parsed.hostname, file: parsed.pathname.split('/').pop() }
    } catch {
      return { host: undefined, file: undefined }
    }
  })()
  if (host === undefined || !PDB_ARCHIVE_HOSTS.includes(host)) {
    return undefined
  }
  const match = PDB_ARCHIVE_FILE.exec(file ?? '')
  return match?.[1]?.toLowerCase()
}

// Foldseek targets may contain a description after the ID separated by a
// space, e.g. "AF-P16442-F1-model_v6 Histo-blood group ABO transferase".
function extractTargetId(target: string) {
  return target.split(' ')[0]!
}

/** The accession of an AlphaFold model id or url, with its isoform suffix:
 * `AF-P16442-F1-model_v6` gives P16442, `AF-P04637-2-F1-model_v6` P04637-2. */
export function getUniprotIdFromAlphaFoldTarget(target: string) {
  const match = /AF-([A-Z0-9]+(?:-\d+)?)-F\d+/.exec(extractTargetId(target))
  return match?.[1]
}

// AlphaFold DB's /files/ serves only its current model version: since v6 the
// v1-v5 files of P04637 answer 404 (measured 2026-12-20). A Foldseek database
// built from an older release names its hits by that release, so the file is
// asked at the current version, which is what the fragment is published as.
const ALPHAFOLD_MODEL_VERSION = /-model_v\d+/

// Foldseek names a pdb100 hit by the assembly file and chain it searched,
// `8f2h-assembly1.cif.gz_A`; the entry id is what precedes the assembly.
export function getStructureUrlFromTarget(target: string, db: string) {
  const targetId = extractTargetId(target)
  if (targetId.startsWith('AF-')) {
    const current = targetId.replace(
      ALPHAFOLD_MODEL_VERSION,
      `-model_${ALPHAFOLD_VERSION}`,
    )
    return `https://alphafold.ebi.ac.uk/files/${current}.cif`
  }
  const pdbId =
    db === 'pdb100' ? FOLDSEEK_PDB_TARGET.exec(targetId)?.[1] : undefined
  return pdbId ? getPdbStructureUrl(pdbId) : undefined
}

export function getConfidenceUrlFromTarget(target: string) {
  const targetId = extractTargetId(target)
  if (targetId.startsWith('AF-')) {
    const confidenceId = targetId.replace(
      ALPHAFOLD_MODEL_VERSION,
      `-confidence_${ALPHAFOLD_VERSION}`,
    )
    return `https://alphafold.ebi.ac.uk/files/${confidenceId}.json`
  }
  return undefined
}

/** Whether a string is an AlphaFold DB complex's model id, AF- and digits
 * alone. A monomer's id names its accession, AF-P04637-F1, except that the
 * models of a polyprotein's cleavage products (P0DTD1's) have ids like a
 * complex's. */
export function isAlphaFoldComplexId(value: string) {
  return /^AF-\d+$/.test(value)
}

/**
 * The model id of an AlphaFold DB complex's file url, or of the id itself:
 * `…/AF-0000000066211449-model_v1.cif` gives AF-0000000066211449. Undefined
 * for anything else, a monomer's file included.
 */
export function getAlphaFoldComplexId(target: string) {
  const file = target.split(/[?#]/, 1)[0]?.split('/').pop() ?? ''
  return /^(AF-\d+)(?:-model_v\d+\.(?:cif|bcif|pdb)(?:\.gz)?)?$/.exec(file)?.[1]
}

/**
 * The name to show for a structure: its PDB id, its AlphaFold accession or
 * complex id, else the file's name. Use it wherever a structure is named, so
 * each place shows the same name.
 */
export function structureDisplayLabel({
  url,
  data,
  uniprotId,
  alphaFoldComplexId,
}: {
  url?: string
  data?: string
  uniprotId?: string
  alphaFoldComplexId?: string
}) {
  if (url === undefined) {
    return data !== undefined
      ? 'Uploaded structure'
      : alphaFoldComplexId
        ? `AlphaFold complex ${alphaFoldComplexId}`
        : uniprotId
          ? `AlphaFold ${uniprotId}`
          : ''
  }
  const complexId = getAlphaFoldComplexId(url)
  if (complexId) {
    // a polyprotein's single-chain models have ids of this form too
    return `AlphaFold ${complexId}`
  }
  const pdbId = getPdbIdFromUrl(url)
  if (pdbId) {
    return pdbId.toUpperCase()
  }
  const urlAccession = getUniprotIdFromAlphaFoldTarget(url)
  if (urlAccession) {
    return `AlphaFold ${urlAccession}`
  }
  const name = url.split(/[?#]/, 1)[0]?.split('/').pop()
  return name === undefined || name === '' ? url : name
}
