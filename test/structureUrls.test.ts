import { expect, test } from 'vitest'

import {
  getAlphaFoldStructureUrl,
  getPdbIdFromUrl,
  getPdbStructureUrl,
  getConfidenceUrlFromTarget,
  getStructureUrlFromTarget,
  getUniprotIdFromAlphaFoldTarget,
  isPdbId,
  parsePdbEntityId,
  rcsbEntryUrl,
  resolveStructureUrl,
  structureDisplayLabel,
} from '../src/index.ts'

test('a PDB ID is four characters beginning with a digit', () => {
  expect(isPdbId('1TUP')).toBe(true)
  expect(isPdbId('6zio')).toBe(true)
})

test('a prefix on the way to a PDB ID is not one, so it never reaches a fetch', () => {
  expect(isPdbId('1TU')).toBe(false)
  expect(isPdbId('1TUPX')).toBe(false)
  expect(isPdbId('0TUP')).toBe(false)
  expect(isPdbId('ATUP')).toBe(false)
  expect(isPdbId('')).toBe(false)
})

// wwPDB issues only the extended form from 2027-07-21
test('an extended PDB id is a PDB id', () => {
  expect(isPdbId('pdb_00001tup')).toBe(true)
  expect(isPdbId('PDB_00001TUP')).toBe(true)
  expect(isPdbId('pdb_0001tup')).toBe(false)
  expect(isPdbId('pdb_00001tup_1')).toBe(false)
})

test('an RCSB entity id splits on its last underscore', () => {
  expect(parsePdbEntityId('1TUP_3')).toEqual({ pdbId: '1tup', entity: 3 })
  expect(parsePdbEntityId('PDB_00001TUP_12')).toEqual({
    pdbId: 'pdb_00001tup',
    entity: 12,
  })
  expect(parsePdbEntityId('AF_AFP04637F1_1')).toBeUndefined()
  expect(parsePdbEntityId('1TUP')).toBeUndefined()
})

test('the RCSB entry page is uppercase', () => {
  expect(rcsbEntryUrl('1tup')).toBe('https://www.rcsb.org/structure/1TUP')
})

// target names as a live Foldseek search for p53 returned them
test('a Foldseek pdb100 hit opens its RCSB entry, not a CA trace', () => {
  expect(getStructureUrlFromTarget('8f2h-assembly1.cif.gz_A', 'pdb100')).toBe(
    getPdbStructureUrl('8f2h'),
  )
  expect(getStructureUrlFromTarget('1tup_A', 'pdb100')).toBe(
    getPdbStructureUrl('1tup'),
  )
  expect(
    getStructureUrlFromTarget('AF-P04637-F1-model_v6 Cellular tumor', 'afdb'),
  ).toBe('https://alphafold.ebi.ac.uk/files/AF-P04637-F1-model_v6.cif')
  expect(getStructureUrlFromTarget('MGYP000123_A', 'mgnify')).toBeUndefined()
  expect(
    getStructureUrlFromTarget('pdb_00001tup-assembly1.cif.gz_A', 'pdb100'),
  ).toBe(getPdbStructureUrl('pdb_00001tup'))
})

// AlphaFold DB serves only its current version; an older database's hit
// would otherwise open a 404
test('an AlphaFold hit from an older release opens the current model', () => {
  expect(getStructureUrlFromTarget('AF-P04637-F1-model_v4 p53', 'afdb50')).toBe(
    'https://alphafold.ebi.ac.uk/files/AF-P04637-F1-model_v6.cif',
  )
  expect(getConfidenceUrlFromTarget('AF-P04637-F1-model_v4')).toBe(
    'https://alphafold.ebi.ac.uk/files/AF-P04637-F1-confidence_v6.json',
  )
})

test('an AlphaFold isoform model keeps its isoform in the accession', () => {
  expect(getUniprotIdFromAlphaFoldTarget('AF-P04637-2-F1-model_v6')).toBe(
    'P04637-2',
  )
  expect(
    getUniprotIdFromAlphaFoldTarget(
      'https://alphafold.ebi.ac.uk/files/AF-P16442-F1-model_v6.cif',
    ),
  ).toBe('P16442')
})

test('recognizes pdb archive urls', () => {
  expect(getPdbIdFromUrl(getPdbStructureUrl('1TUP'))).toBe('1tup')
  expect(getPdbIdFromUrl('https://files.rcsb.org/download/4hhb.cif')).toBe(
    '4hhb',
  )
  expect(
    getPdbIdFromUrl('https://files.rcsb.org/download/pdb1tup.ent.gz'),
  ).toBe('1tup')
  expect(
    getPdbIdFromUrl(
      'https://www.ebi.ac.uk/pdbe/entry-files/download/1tup_updated.cif',
    ),
  ).toBe('1tup')
  expect(
    getPdbIdFromUrl('https://files.rcsb.org/download/pdb_00001tup.cif'),
  ).toBe('pdb_00001tup')
})

test('recognizes the binary and wwPDB copies of the archive', () => {
  for (const url of [
    'https://models.rcsb.org/1tup.bcif',
    'https://files.wwpdb.org/pub/pdb/data/structures/divided/mmCIF/tu/1tup.cif.gz',
    'https://files.wwpdb.org/pub/pdb/data/structures/divided/pdb/tu/pdb1tup.ent.gz',
  ]) {
    expect(getPdbIdFromUrl(url)).toBe('1tup')
  }
})

test('ignores non-pdb urls', () => {
  // an alphafold model is handled by its own uniprot-id parser
  expect(getPdbIdFromUrl(getAlphaFoldStructureUrl('P04637'))).toBeUndefined()
  // a user file that merely looks like a pdb id must not inherit annotations
  expect(getPdbIdFromUrl('https://example.com/data/1tup.cif')).toBeUndefined()
  expect(
    getPdbIdFromUrl('https://files.rcsb.org/download/mymodel.cif'),
  ).toBeUndefined()
  // pdb ids never start with 0
  expect(
    getPdbIdFromUrl('https://files.rcsb.org/download/0abc.cif'),
  ).toBeUndefined()
  expect(getPdbIdFromUrl('not a url')).toBeUndefined()
})

test('resolveStructureUrl: an explicit url wins over any shorthand', () => {
  expect(
    resolveStructureUrl({ url: 'https://e.com/x.cif', pdbId: '1TUP' }),
  ).toBe('https://e.com/x.cif')
})

test('resolveStructureUrl: inline data suppresses the shorthand', () => {
  // a structure supplied as data has no url, and must not acquire one
  expect(
    resolveStructureUrl({ data: 'ATOM...', pdbId: '1TUP' }),
  ).toBeUndefined()
})

test('resolveStructureUrl: pdbId resolves to the RCSB mmCIF', () => {
  expect(resolveStructureUrl({ pdbId: '1TUP' })).toBe(
    getPdbStructureUrl('1TUP'),
  )
})

// An accession names whichever files AlphaFold DB holds for it, so the loader
// asks the prediction API; a url spelled here would pin the F1 fragment of one
// model version.
test('resolveStructureUrl leaves a uniprotId for the loader to resolve', () => {
  expect(resolveStructureUrl({ uniprotId: 'P04637' })).toBeUndefined()
  // and an accession still outranks a pdbId, as the short launch form documents
  expect(
    resolveStructureUrl({ uniprotId: 'P04637', pdbId: '1TUP' }),
  ).toBeUndefined()
})

test('resolveStructureUrl is idempotent over an already-resolved spec', () => {
  const once = resolveStructureUrl({ pdbId: '1TUP' })
  expect(resolveStructureUrl({ url: once })).toBe(once)
})

test('resolveStructureUrl: nothing to go on yields undefined', () => {
  expect(resolveStructureUrl({})).toBeUndefined()
})

test('structureDisplayLabel names a structure by its id, else its file', () => {
  expect(structureDisplayLabel({ url: getPdbStructureUrl('1TUP') })).toBe(
    '1TUP',
  )
  expect(
    structureDisplayLabel({ url: getAlphaFoldStructureUrl('P04637') }),
  ).toBe('AlphaFold P04637')
  expect(
    structureDisplayLabel({ url: 'https://e.com/models/ranked_0.pdb?x=1' }),
  ).toBe('ranked_0.pdb')
  expect(
    structureDisplayLabel({ url: 'https://e.com/m.cif?sig=a/b#c/d' }),
  ).toBe('m.cif')
  expect(structureDisplayLabel({ data: 'ATOM...' })).toBe('Uploaded structure')
  // named before its file is known, so the header reads the same either way
  expect(structureDisplayLabel({ uniprotId: 'P04637' })).toBe(
    'AlphaFold P04637',
  )
  expect(structureDisplayLabel({})).toBe('')
})
