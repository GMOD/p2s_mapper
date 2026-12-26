import { expect, test } from 'vitest'

import { parseAlphaFoldModels, pickAlphaFoldModel } from '../src/index.ts'

const model = (accession: string, sequence: string) => ({
  accession,
  url: `https://alphafold.ebi.ac.uk/files/AF-${accession}-F1-model_v6.cif`,
  sequence,
})

const isoforms = (...seqs: string[]) =>
  Object.fromEntries(seqs.map((seq, i) => [`tx${i}`, { seq }]))

test('reads the prediction API entries it can open, skipping the rest', () => {
  expect(
    parseAlphaFoldModels([
      {
        uniprotAccession: 'P04637-2',
        modelEntityId: 'AF-P04637-2-F1',
        cifUrl: 'https://alphafold.ebi.ac.uk/files/AF-P04637-2-F1-model_v6.cif',
        plddtDocUrl: 'https://alphafold.ebi.ac.uk/files/c.json',
        globalMetricValue: 75.1,
        amAnnotationsUrl:
          'https://alphafold.ebi.ac.uk/files/AF-P04637-2-F1-aa-substitutions.csv',
        sequence: 'MEEP',
        uniprotStart: 1,
        uniprotEnd: 4,
      },
      { uniprotAccession: 'P1' },
    ]),
  ).toEqual([
    {
      accession: 'P04637-2',
      entity: 'AF-P04637-2-F1',
      url: 'https://alphafold.ebi.ac.uk/files/AF-P04637-2-F1-model_v6.cif',
      confidenceUrl: 'https://alphafold.ebi.ac.uk/files/c.json',
      meanPlddt: 75.1,
      alphaMissenseUrl:
        'https://alphafold.ebi.ac.uk/files/AF-P04637-2-F1-aa-substitutions.csv',
      sequence: 'MEEP',
      start: 1,
      end: 4,
    },
  ])
  expect(parseAlphaFoldModels({ error: 'x' })).toEqual([])
})

test('opens the model folded from a transcript translation, canonical first', () => {
  const models = [model('P04637-2', 'MKL'), model('P04637', 'MKLAA')]
  expect(pickAlphaFoldModel(models, isoforms('MKL*'))?.accession).toBe(
    'P04637-2',
  )
  expect(
    pickAlphaFoldModel(models, isoforms('MKL*', 'MKLAA*'))?.accession,
  ).toBe('P04637')
})

test('without an exact model, the canonical one, else the longest isoform model', () => {
  expect(
    pickAlphaFoldModel(
      [model('P04637-2', 'MKL'), model('P04637', 'MKLAA')],
      isoforms('QQQ'),
    )?.accession,
  ).toBe('P04637')
  // dystrophin: fourteen isoform models, no canonical one
  expect(
    pickAlphaFoldModel(
      [model('P11532-9', 'MK'), model('P11532-2', 'MKLAAGG')],
      isoforms('QQQ'),
    )?.accession,
  ).toBe('P11532-2')
  expect(pickAlphaFoldModel([], undefined)).toBeUndefined()
})

test('of the models of a polyprotein, one per cleavage product, the longest', () => {
  expect(
    pickAlphaFoldModel(
      [
        model('P0DTD1', 'MKL'),
        model('P0DTD1', 'MKLAAGG'),
        model('P0DTD1', 'M'),
      ],
      isoforms('QQQ'),
    )?.sequence,
  ).toBe('MKLAAGG')
})
