import { describe, expect, it } from 'vitest'

import { buildUniProtXrefQuery, isRecognizedDatabaseId } from '../src/index.ts'

describe('NCBI Gene ids', () => {
  it('searches the GeneID cross-reference NCBI GFFs carry', () => {
    expect(buildUniProtXrefQuery('GeneID:7157')).toBe('xref:geneid-7157')
    expect(isRecognizedDatabaseId('GeneID:7157x')).toBe(false)
  })
})

describe('RefSeq protein accessions', () => {
  it('recognises the proteins of one genome, organelle and viral included', () => {
    for (const id of [
      'NP_417179',
      'XP_011522345',
      'YP_009724389',
      'AP_000001',
    ]) {
      expect(buildUniProtXrefQuery(id)).toBe(`xref:refseq-${id}`)
    }
  })

  // one WP_ sequence is every strain's copy, so it names no single entry
  it('leaves out the non-redundant WP_ accessions', () => {
    expect(isRecognizedDatabaseId('WP_000135199')).toBe(false)
  })
})

describe('the whole id', () => {
  // the id goes into the query unquoted
  it('rejects trailing text, which would read as query syntax', () => {
    expect(
      buildUniProtXrefQuery('ENSG00000141510 OR reviewed:false'),
    ).toBeUndefined()
    expect(isRecognizedDatabaseId('NM_000546abc')).toBe(false)
    expect(isRecognizedDatabaseId('HGNC:11998x')).toBe(false)
  })

  it('accepts a versioned id', () => {
    expect(isRecognizedDatabaseId('ENST00000269305.8')).toBe(true)
    expect(isRecognizedDatabaseId('NM_000546.6')).toBe(true)
    expect(isRecognizedDatabaseId('CCDS11118.1')).toBe(true)
  })

  // UniProt answers NM_000546 and NM_000546.6, its current version, but
  // nothing for NM_000546.5
  it('searches a versioned id without its version', () => {
    expect(buildUniProtXrefQuery('NM_000546.5')).toBe('xref:refseq-NM_000546')
    expect(buildUniProtXrefQuery('ENST00000269305.4')).toBe(
      'xref:ensembl-ENST00000269305',
    )
    expect(buildUniProtXrefQuery('CCDS11118.1')).toBe('xref:ccds-CCDS11118')
  })
})
