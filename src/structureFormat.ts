/**
 * Which molstar trajectory parser a structure needs.
 *
 * A wrong choice fails either way. Parsing a PDB file as mmCIF throws
 * ("Unexpected token. Expected data_, loop_, or data name"). Parsing an mmCIF
 * as PDB succeeds and yields a model with zero polymer entities and thousands of
 * misread atoms, so the structure loads with no sequence, no alignment and no
 * genome mapping, and with no error.
 *
 * The two names are the subset of molstar's `BuiltInTrajectoryFormat` that a
 * structure file or URL can be, written out so nothing here imports molstar.
 */
export type StructureFormat = 'pdb' | 'mmcif'

// Only the PDB set is enumerated: mmCIF is the fallback (see below), so listing
// its extensions would be a second source of truth that could disagree.
// RCSB numbers an entry's biological assemblies 1TUP.pdb1, .pdb2 and up.
const PDB_EXTENSION = /^(?:pdb\d*|ent)$/

/** Trailing extension of a filename or URL, lowercased, ignoring any query or
 * fragment and any `.gz` wrapper (`…/pdb1tup.ent.gz` -> `ent`). */
export function structureFileExtension(nameOrUrl: string) {
  const path = nameOrUrl.split(/[?#]/)[0] ?? ''
  const name = path.split('/').pop() ?? ''
  const parts = name.toLowerCase().split('.')
  if (parts.at(-1) === 'gz') {
    parts.pop()
  }
  return parts.length > 1 ? (parts.at(-1) ?? '') : ''
}

/**
 * Format for a filename or URL. Unknown extensions fall back to mmCIF, which is
 * what AlphaFold and RCSB serve (`.cif`).
 */
export function structureFormatFromName(nameOrUrl: string): StructureFormat {
  return PDB_EXTENSION.test(structureFileExtension(nameOrUrl)) ? 'pdb' : 'mmcif'
}

/** Whether a URL points at a binary-encoded structure, which molstar must be
 * told to download as bytes rather than text. */
export function isBinaryStructureUrl(url: string) {
  return structureFileExtension(url) === 'bcif'
}

/**
 * Format for structure text with no filename, such as inline data, a pasted
 * file, or a PDB built by `caCoordsToPdb`. The content is more reliable than a
 * name, and here it is the only signal.
 *
 * mmCIF is line-oriented and its first meaningful line is a `data_` block
 * header (comments and blank lines may precede it); PDB has none.
 */
export function structureFormatFromContent(data: string): StructureFormat {
  // a data_ header can only appear in the first few lines; don't scan a 30MB
  // structure to find out
  for (const line of data.slice(0, 4096).split('\n')) {
    const trimmed = line.trim()
    if (trimmed !== '' && !trimmed.startsWith('#')) {
      return trimmed.toLowerCase().startsWith('data_') ? 'mmcif' : 'pdb'
    }
  }
  return 'pdb'
}
