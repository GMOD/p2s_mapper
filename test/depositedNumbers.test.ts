import fs from 'node:fs'
import path from 'node:path'

import { expect, test } from 'vitest'

import { extractEntities, residueLabel, residuePosition } from '../src/index.ts'
import { mmCifModel } from './fixtures/mmCifModel.ts'

function fixture(name: string) {
  return fs.readFileSync(
    path.join(import.meta.dirname, 'fixtures', name),
    'utf8',
  )
}

function entityOf(text: string, modelNumber?: string) {
  return extractEntities(mmCifModel(text, modelNumber))![0]!
}

function labels(text: string, modelNumber?: string) {
  const entity = entityOf(text, modelNumber)
  return Array.from(entity.seq, (_, pos) => residueLabel(entity, pos)).join(' ')
}

/** Drops the lines of a chain's atoms, or of every scheme row */
const withoutAtoms = (text: string, chain: string) =>
  text.replaceAll(new RegExp(`^ATOM .* ${chain} +1\\n`, 'gm'), '')
const withoutScheme = (text: string) =>
  text.replace(/loop_\n_pdbx_poly_seq_scheme[\s\S]*?#\n/, '')

interface Copy {
  /** the scheme's label of each residue; '?' for one it states no number for */
  scheme?: string
  /** the label on each residue's atoms; '-' for a residue with none */
  atoms?: string
}

const splitLabel = (label: string) => {
  const [, number, code] = /^(-?\d+)([A-Z])?$/.exec(label) ?? []
  return [number ?? '?', code ?? '.'] as const
}

/** An mmCIF of one entity whose chains are numbered as given */
function mmCif(copies: Record<string, Copy>, modelNumber = '1') {
  const all = Object.entries(copies)
  const words = (text = '') => text.split(' ').filter(Boolean)
  const length = Math.max(
    ...all.map(([, c]) => words(c.scheme ?? c.atoms).length),
  )
  const scheme = all.flatMap(([chain, c]) =>
    words(c.scheme).map((label, i) => {
      const [number, code] = splitLabel(label)
      return `1 ${i + 1} ${number} ${chain} ${code}`
    }),
  )
  const atoms = all.flatMap(([chain, c]) =>
    words(c.atoms).flatMap((label, i) => {
      const [number, code] = splitLabel(label)
      return label === '-'
        ? []
        : [
            `${chain} 1 ${i + 1} ${code === '.' ? '?' : code} ${number} ${chain} ${modelNumber}`,
          ]
    }),
  )
  return `loop_
_entity_poly_seq.entity_id
_entity_poly_seq.num
${Array.from({ length }, (_, i) => `1 ${i + 1}`).join('\n')}
#
loop_
_pdbx_poly_seq_scheme.entity_id
_pdbx_poly_seq_scheme.seq_id
_pdbx_poly_seq_scheme.pdb_seq_num
_pdbx_poly_seq_scheme.pdb_strand_id
_pdbx_poly_seq_scheme.pdb_ins_code
${scheme.join('\n')}
#
loop_
_atom_site.label_asym_id
_atom_site.label_entity_id
_atom_site.label_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.auth_seq_id
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
${atoms.join('\n')}
#
`
}

test('a missing thrombin loop has the numbers 1A3B was deposited with', () => {
  expect(labels(fixture('1a3b-heavy-loop.cif'))).toBe(
    '144 145 146 147 147A 147B 147C 147D 147E 147F 149E 150 151 152',
  )
})

test("1A3B's light chain starts 1H, lettered back towards residue 1", () => {
  expect(labels(fixture('1a3b-light-start.cif'))).toBe(
    '1H 1G 1F 1E 1D 1C 1B 1A 1 2 3 4',
  )
})

test('a missing Kabat CDR3 has the numbers 3IDI was deposited with', () => {
  expect(labels(fixture('3idi-heavy-cdr3.cif'))).toBe(
    '97 98 99 100 100A 100B 100C 100D 100E 100F 100G 100H 100I 100J 100K',
  )
})

test('5IK3 reads a residue chain A lacks from chain C, which numbers it apart', () => {
  expect(labels(fixture('5ik3-heavy-cdr3.cif'))).toBe(
    '105 106 107 108 109 110 111 111A 112A 112 113 114',
  )
})

test('no missing residue of 5IK3 chain A alone takes the number of residue 112', () => {
  const chainA = withoutAtoms(fixture('5ik3-heavy-cdr3.cif'), 'C')
  expect(labels(chainA)).toBe(
    '105 106 107 107A 107B 107C 107D 107E 112A 112 113 114',
  )
  expect(residuePosition(entityOf(chainA), 112)).toBe(9)
})

test('a file without pdbx_poly_seq_scheme has its missing residues inferred', () => {
  expect(labels(withoutScheme(fixture('1a3b-heavy-loop.cif')))).toBe(
    '144 145 146 147 147A 147B 147C 147D 147E 147F 149E 150 151 152',
  )
  expect(labels(withoutScheme(fixture('3idi-heavy-cdr3.cif')))).toBe(
    '97 98 99 99A 99B 99C 99D 99E 99F 99G 99H 99I 100I 100J 100K',
  )
})

test('missing termini, and an insertion no observed residue has, are read from the file', () => {
  const entity = entityOf(
    mmCif({
      A: { scheme: '-2 -1 1 2 2A 3 9 10', atoms: '- - 1 2 - 3 - -' },
    }),
  )
  expect(entity.authSeqIds).toEqual([-2, -1, 1, 2, 2, 3, 9, 10])
  expect(entity.authInsCodes).toEqual(['', '', '', '', 'A', '', '', ''])
})

test('authInsCodes stays absent when the file states no insertion code', () => {
  expect(
    entityOf(mmCif({ A: { scheme: '1 2 5', atoms: '1 - 5' } })),
  ).not.toHaveProperty('authInsCodes')
})

test('an entity with no observed residue is numbered by its first chain', () => {
  expect(labels(mmCif({ A: { scheme: '50 51 51A' } }))).toBe('50 51 51A')
})

test('a gap takes the numbering of the chain its neighbours were read from', () => {
  // B comes first in the scheme and disagrees; A is the chain with atoms
  expect(
    labels(
      mmCif({
        B: { scheme: '10 11 12 13' },
        A: { scheme: '10 10A 10B 13', atoms: '10 - - 13' },
      }),
    ),
  ).toBe('10 10A 10B 13')
})

test('neighbours read from two chains: the chain that fits both numbers the gap', () => {
  expect(
    labels(
      mmCif({
        A: { scheme: '10 11 12 20', atoms: '10 - - -' },
        B: { scheme: '10 10A 10B 13', atoms: '- - - 13' },
      }),
    ),
  ).toBe('10 10A 10B 13')
})

test('a gap between chains that disagree is inferred', () => {
  expect(
    labels(
      mmCif({
        A: { scheme: '10 10A 10B 11', atoms: '10 - - -' },
        B: { scheme: '110 111 112 113', atoms: '- - - 113' },
      }),
    ),
  ).toBe('10 11 12 113')
})

test('a chain that fits one side only does not repeat the number on the other', () => {
  expect(
    labels(
      mmCif({
        A: { scheme: '10 12 13 14', atoms: '10 - - -' },
        B: { scheme: '9 11 12 13', atoms: '- - - 13' },
      }),
    ),
  ).toBe('10 11 12 13')
})

test('a chain the scheme does not name is numbered by a copy that agrees with it', () => {
  // a file can name the copies of chain A in its atoms alone
  expect(
    labels(
      mmCif({
        A: { scheme: '10 10A 10B 13' },
        'A-2': { atoms: '10 - - 13' },
      }),
    ),
  ).toBe('10 10A 10B 13')
})

test('atoms renumbered apart from the scheme are inferred, not mixed with it', () => {
  expect(
    labels(mmCif({ A: { scheme: '10 10A 10B 13', atoms: '110 - - 113' } })),
  ).toBe('110 111 112 113')
})

test('a gap the scheme leaves a number out of is inferred whole', () => {
  expect(
    labels(mmCif({ A: { scheme: '10 10A ? 13', atoms: '10 - - 13' } })),
  ).toBe('10 11 12 13')
})

test('each model of a file is numbered by its own observed residues', () => {
  const second = mmCif({ A: { atoms: '10 10A - 13' } }, '2')
    .split('_atom_site.pdbx_PDB_model_num\n')[1]!
    .replace('#\n', '')
  const text = mmCif({
    A: { scheme: '10 10A 10B 13', atoms: '10 - - 13' },
  }).replace(/#\n$/, `${second}#\n`)
  expect(labels(text, '1')).toBe('10 10A 10B 13')
  expect(labels(text, '2')).toBe('10 10A 10B 13')
})
