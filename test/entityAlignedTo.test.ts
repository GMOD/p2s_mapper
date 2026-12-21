import { expect, test } from 'vitest'

import {
  alignSequences,
  entityAlignedTo,
  makeCoordinateMapper,
  transcriptPos,
  withoutStopColumns,
} from '../src/index.ts'

const alignment = (transcriptRow: string, structureRow: string) => ({
  consensus: '',
  alns: [
    { id: 'a', seq: transcriptRow },
    { id: 'b', seq: structureRow },
  ] as const,
})

const entity = (entityId: string, seq: string, nucleicAcid?: boolean) => ({
  entityId,
  seq,
  seqIds: [],
  chains: [],
  ...(nucleicAcid ? { nucleicAcid } : {}),
})

test('the preferred entity wins among chains of one sequence', () => {
  const entities = [entity('1', 'MKAA'), entity('2', 'MKAA')]
  expect(
    entityAlignedTo(alignment('MKAA', 'MKAA'), 'MKAA*', entities, '2'),
  ).toEqual({ entityId: '2' })
  expect(entityAlignedTo(alignment('MKAA', 'MKAA'), 'MKAA', entities)).toEqual({
    entityId: '1',
  })
})

test('a protein chain wins over a nucleic-acid chain of the same letters', () => {
  const entities = [entity('1', 'ACGT', true), entity('2', 'ACGT')]
  expect(entityAlignedTo(alignment('ACGT', 'ACGT'), 'ACGT', entities)).toEqual({
    entityId: '2',
  })
})

test('names the row that does not fit', () => {
  const entities = [entity('1', 'MKAA')]
  const problem = (r: { entityId: string } | { problem: string }) =>
    'problem' in r ? r.problem : undefined
  expect(
    problem(entityAlignedTo(alignment('MKA-', 'MKAA'), 'MKAAV', entities)),
  ).toContain("not this transcript's translation")
  expect(
    problem(entityAlignedTo(alignment('MKA', 'MKAA'), 'MKA', entities)),
  ).toContain('same length')
})

test('a stop codon aligned to a gap at the end is not a residue', () => {
  expect(
    entityAlignedTo(alignment('MKAA*', 'MKAA-'), 'MKAA*', [
      entity('1', 'MKAA'),
    ]),
  ).toEqual({ entityId: '1' })
})

test('every terminal stop column goes, and an interior stop stays', () => {
  const pa = withoutStopColumns(alignment('MK*AA**', 'MKQAA--'))
  expect(pa.alns.map(r => r.seq)).toEqual(['MK*AA', 'MKQAA'])
  const untouched = alignment('MKAA', 'MKAA')
  expect(withoutStopColumns(untouched)).toBe(untouched)
})

// global alignment sets the stop opposite the tag's first residue, since a
// mismatch (-4) costs less than opening a second gap (-10)
test('a stop codon aligned to a C-terminal tag residue is not a residue either', () => {
  const transcript =
    'MEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDP*'
  const chain = `${transcript.slice(0, -1)}LEHHHHHH`
  const supplied = alignSequences(transcript, chain, 'needleman_wunsch')
  expect(supplied.alns[0].seq.endsWith('*')).toBe(true)
  expect(supplied.alns[1].seq.endsWith('H')).toBe(true)
  expect(entityAlignedTo(supplied, transcript, [entity('1', chain)])).toEqual({
    entityId: '1',
  })
  const pa = withoutStopColumns(supplied)
  expect(pa.alns[0].seq.replaceAll('-', '')).toBe(transcript.slice(0, -1))
  expect(pa.alns[1].seq).toBe(supplied.alns[1].seq)
  expect(pa.consensus).toHaveLength(pa.alns[0].seq.length)
  // the stop no longer maps onto the tag
  expect(
    makeCoordinateMapper(pa).transcriptToStructure(transcriptPos(58)),
  ).toBeUndefined()
})
