import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildGeneNameQuery,
  parseUniProtEntry,
  searchUniProtByEntryName,
  searchUniProtEntries,
} from '../src/index.ts'

function reviewedEntry(accession: string, taxon: string) {
  return {
    entryType: 'UniProtKB reviewed (Swiss-Prot)',
    primaryAccession: accession,
    organism: { taxonId: 1, scientificName: taxon },
  }
}

function unreviewedEntry(accession: string, taxon: string) {
  return {
    ...reviewedEntry(accession, taxon),
    entryType: 'UniProtKB unreviewed (TrEMBL)',
  }
}

function stubUniProt(
  handler: (url: string) => { ok: boolean; results?: unknown[] },
) {
  const calls: string[] = []
  vi.stubGlobal('fetch', (url: string) => {
    calls.push(url)
    const { ok, results = [] } = handler(url)
    return Promise.resolve(
      new Response(JSON.stringify({ results }), { status: ok ? 200 : 500 }),
    )
  })
  return calls
}

function queryOf(url: string) {
  return decodeURIComponent(new URL(url).searchParams.get('query') ?? '')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('buildGeneNameQuery', () => {
  it('matches the symbol exactly rather than its synonyms', () => {
    expect(buildGeneNameQuery('Sox2', 10090)).toBe(
      'gene_exact:"Sox2" AND organism_id:10090 AND reviewed:true',
    )
  })

  it('quotes a symbol whose colon would read as another field', () => {
    // unquoted, UniProt's parser answers 400 for this one
    expect(buildGeneNameQuery('HLA-A:01')).toBe(
      'gene_exact:"HLA-A:01" AND reviewed:true',
    )
  })

  it('escapes a backslash, so a name cannot close its own quotes', () => {
    expect(buildGeneNameQuery('A\\" OR gene_exact:"B')).toBe(
      'gene_exact:"A\\\\\\" OR gene_exact:\\"B" AND reviewed:true',
    )
    expect(buildGeneNameQuery('foo\\')).toBe(
      'gene_exact:"foo\\\\" AND reviewed:true',
    )
  })

  it('drops the organism filter when no taxon is known', () => {
    expect(buildGeneNameQuery('Sox2')).toBe(
      'gene_exact:"Sox2" AND reviewed:true',
    )
  })
})

describe('searchUniProtEntries', () => {
  it('searches every species when the assembly names no taxon', async () => {
    const calls = stubUniProt(() => ({
      ok: true,
      results: [reviewedEntry('P48432', 'Mus musculus')],
    }))

    const { entries } = await searchUniProtEntries({ geneName: 'Sox2' })

    expect(calls).toHaveLength(1)
    expect(queryOf(calls[0]!)).toBe('gene_exact:"Sox2" AND reviewed:true')
    expect(entries.map(e => e.accession)).toEqual(['P48432'])
  })

  it('scopes the query to a taxon when one is known', async () => {
    const calls = stubUniProt(() => ({ ok: true }))
    await searchUniProtEntries({ geneName: 'Sox2', organismId: 10090 })
    expect(queryOf(calls[0]!)).toContain('organism_id:10090')
  })

  // fission yeast: the assembly names the species, Swiss-Prot the strain
  it("asks the taxon's descendants when the taxon itself has no entry", async () => {
    const calls = stubUniProt(url => ({
      ok: true,
      results: queryOf(url).includes('taxonomy_id:4896')
        ? [reviewedEntry('P04551', 'Schizosaccharomyces pombe')]
        : [],
    }))
    const { entries } = await searchUniProtEntries({
      geneName: 'cdc2',
      organismId: 4896,
    })
    expect(entries.map(e => e.accession)).toEqual(['P04551'])
    expect(calls.map(queryOf)).toEqual([
      'gene_exact:"cdc2" AND organism_id:4896 AND reviewed:true',
      'gene_exact:"cdc2" AND taxonomy_id:4896 AND reviewed:true',
    ])
  })

  // scrub jay PAX6: UniProt names the gene and links no RefSeq transcript
  it("falls back to the taxon's unreviewed entries when nothing else matches", async () => {
    const calls = stubUniProt(url => ({
      ok: true,
      results: queryOf(url).endsWith('taxonomy_id:39617')
        ? [unreviewedEntry('A0A7K7C6A2', 'Aphelocoma coerulescens')]
        : [],
    }))
    const { entries } = await searchUniProtEntries({
      recognizedIds: ['XM_000000001'],
      geneName: 'PAX6',
      organismId: 39617,
    })
    expect(entries.map(e => [e.accession, e.isReviewed])).toEqual([
      ['A0A7K7C6A2', false],
    ])
    expect(queryOf(calls.at(-1)!)).toBe(
      'gene_exact:"PAX6" AND taxonomy_id:39617',
    )
  })

  // manatee: the transcript names one unreviewed entry, which settles it
  it('leaves the entry a cross-reference names as the only one', async () => {
    const calls = stubUniProt(url => ({
      ok: true,
      results: queryOf(url).startsWith('xref:')
        ? [unreviewedEntry('A0A2Y9E5Y5', 'Trichechus manatus latirostris')]
        : [],
    }))
    const { entries } = await searchUniProtEntries({
      recognizedIds: ['XM_000000001'],
      geneName: 'SOD1',
      organismId: 127582,
    })
    expect(entries.map(e => e.accession)).toEqual(['A0A2Y9E5Y5'])
    expect(
      calls.map(queryOf).filter(q => !/reviewed:true|^xref:/.test(q)),
    ).toEqual([])
  })

  it('counts a failed unreviewed search rather than reporting no entry', async () => {
    stubUniProt(url => ({ ok: queryOf(url).includes('reviewed:true') }))
    const result = await searchUniProtEntries({
      geneName: 'PAX6',
      organismId: 39617,
    })
    expect(result).toEqual({ entries: [], attemptedCount: 2, failedCount: 1 })
  })

  it('never asks for unreviewed entries across every species', async () => {
    const calls = stubUniProt(() => ({ ok: true }))
    await searchUniProtEntries({ geneName: 'PAX6' })
    expect(calls.map(queryOf)).toEqual(['gene_exact:"PAX6" AND reviewed:true'])
  })

  it('keeps the empty answer when the descendant search fails', async () => {
    stubUniProt(url => ({
      ok: !queryOf(url).endsWith('taxonomy_id:4896 AND reviewed:true'),
    }))
    const result = await searchUniProtEntries({
      geneName: 'cdc2',
      organismId: 4896,
    })
    expect(result).toEqual({ entries: [], attemptedCount: 2, failedCount: 0 })
  })

  it('rejects with the abort when the caller aborts the descendant search', async () => {
    const controller = new AbortController()
    const reason = new Error('dialog closed')
    vi.stubGlobal('fetch', (url: string) => {
      if (queryOf(url).includes('taxonomy_id')) {
        controller.abort(reason)
        return Promise.reject(reason)
      }
      return Promise.resolve(new Response(JSON.stringify({ results: [] })))
    })
    await expect(
      searchUniProtEntries(
        { geneName: 'cdc2', organismId: 4896 },
        { signal: controller.signal },
      ),
    ).rejects.toBe(reason)
  })

  it('rejects with the abort when the caller aborts while another source answered', async () => {
    const controller = new AbortController()
    const reason = new Error('dialog closed')
    vi.stubGlobal('fetch', (url: string) => {
      if (queryOf(url).includes('ENST00000002')) {
        controller.abort(reason)
        return Promise.reject(reason)
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            results: [reviewedEntry('P04637', 'Homo sapiens')],
          }),
        ),
      )
    })
    await expect(
      searchUniProtEntries(
        { recognizedIds: ['ENST00000001', 'ENST00000002'] },
        { signal: controller.signal },
      ),
    ).rejects.toBe(reason)
  })

  it('does not ask the descendants when the taxon answers', async () => {
    const calls = stubUniProt(() => ({
      ok: true,
      results: [reviewedEntry('P04637', 'Homo sapiens')],
    }))
    await searchUniProtEntries({ geneName: 'TP53', organismId: 9606 })
    expect(calls).toHaveLength(1)
  })

  it('runs the gene-name query alongside the xrefs, not after them', async () => {
    let settleXref: () => void = () => undefined
    const xrefBlocked = new Promise<void>(resolve => {
      settleXref = resolve
    })
    const started: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      const query = queryOf(url)
      started.push(query)
      if (query.startsWith('xref:')) {
        await xrefBlocked
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    })

    const search = searchUniProtEntries({
      recognizedIds: ['ENST00000123'],
      geneName: 'TP53',
    })
    await Promise.resolve()
    expect(started).toHaveLength(2)
    settleXref()
    await search
  })

  it('asks once for two versions of an id, and nothing for an unknown one', async () => {
    const calls = stubUniProt(() => ({ ok: true }))
    const { attemptedCount } = await searchUniProtEntries({
      recognizedIds: ['NM_000546.5', 'NM_000546', 'not-an-id'],
      geneId: 'ENSG00000141510.11',
    })
    expect(calls.map(queryOf)).toEqual([
      'xref:refseq-NM_000546',
      'xref:ensembl-ENSG00000141510',
    ])
    expect(attemptedCount).toBe(2)
  })

  it('counts the sources that failed so a partial outage can be reported', async () => {
    const logged = vi.spyOn(console, 'error')
    stubUniProt(url => ({
      ok: !queryOf(url).startsWith('xref:'),
      results: [reviewedEntry('P04637', 'Homo sapiens')],
    }))

    const result = await searchUniProtEntries({
      recognizedIds: ['ENST00000123'],
      geneName: 'TP53',
    })

    // the gene-name answer was consulted, the xref having found nothing
    expect(result.attemptedCount).toBe(2)
    expect(result.failedCount).toBe(1)
    expect(result.entries.map(e => e.accession)).toEqual(['P04637'])
    expect(logged).not.toHaveBeenCalled()
  })

  it('does not count a gene-name failure nothing was waiting for', async () => {
    stubUniProt(url => ({
      ok: queryOf(url).startsWith('xref:'),
      results: [reviewedEntry('P04637', 'Homo sapiens')],
    }))

    const result = await searchUniProtEntries({
      recognizedIds: ['ENST00000123'],
      geneName: 'TP53',
    })

    // the xref resolved a reviewed entry, so the gene-name answer went unread
    expect(result.attemptedCount).toBe(1)
    expect(result.failedCount).toBe(0)
  })

  it('throws when every source failed rather than reporting no entries', async () => {
    stubUniProt(() => ({ ok: false }))
    await expect(
      searchUniProtEntries({ recognizedIds: ['ENST00000123'] }),
    ).rejects.toThrow(/rest\.uniprot\.org/)
  })
})

describe('searchUniProtByEntryName', () => {
  it('asks nothing for a name with nothing searchable in it', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    expect(await searchUniProtByEntryName('  -  ', { fetch })).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('asks the id field and lists reviewed entries first', async () => {
    const calls = stubUniProt(() => ({
      ok: true,
      results: [
        {
          entryType: 'UniProtKB unreviewed (TrEMBL)',
          primaryAccession: 'D1MGQ2',
        },
        reviewedEntry('P69905', 'Homo sapiens'),
      ],
    }))
    const entries = await searchUniProtByEntryName('HBA_HUMAN')
    expect(queryOf(calls[0]!)).toBe('id:HBA_HUMAN')
    expect(entries.map(e => [e.accession, e.isReviewed])).toEqual([
      ['P69905', true],
      ['D1MGQ2', false],
    ])
  })

  it('keeps only the characters an entry name has, so it cannot add a field', async () => {
    const calls = stubUniProt(() => ({ ok: true }))
    await searchUniProtByEntryName('HBA_HUMAN OR reviewed:false')
    expect(queryOf(calls[0]!)).toBe('id:HBA_HUMANORreviewedfalse')
  })
})

describe('parseUniProtEntry', () => {
  it('reads every field it shows', () => {
    expect(
      parseUniProtEntry({
        entryType: 'UniProtKB reviewed (Swiss-Prot)',
        primaryAccession: 'P04637',
        uniProtkbId: 'P53_HUMAN',
        genes: [{ geneName: { value: 'TP53' } }],
        organism: { scientificName: 'Homo sapiens', commonName: 'Human' },
        proteinDescription: {
          recommendedName: {
            fullName: { value: 'Cellular tumor antigen p53' },
          },
        },
      }),
    ).toEqual({
      accession: 'P04637',
      id: 'P53_HUMAN',
      geneName: 'TP53',
      organismName: 'Human',
      proteinName: 'Cellular tumor antigen p53',
      isReviewed: true,
    })
  })

  it("names an unreviewed entry by its submitters' name", () => {
    expect(
      parseUniProtEntry({
        primaryAccession: 'A0A151MAT6',
        proteinDescription: {
          submissionNames: [
            { fullName: { value: 'Carboxypeptidase PM20D1' } },
            { fullName: { value: 'Another' } },
          ],
        },
      })?.proteinName,
    ).toBe('Carboxypeptidase PM20D1')
  })

  it('skips an entry with no accession and tolerates malformed fields', () => {
    expect(parseUniProtEntry({ uniProtkbId: 'GONE_HUMAN' })).toBeUndefined()
    expect(parseUniProtEntry(null)).toBeUndefined()
    expect(
      parseUniProtEntry({ primaryAccession: 'P1', genes: 'TP53', organism: 7 }),
    ).toEqual({
      accession: 'P1',
      id: undefined,
      geneName: undefined,
      organismName: undefined,
      proteinName: undefined,
      isReviewed: false,
    })
  })

  it('reports an answer with no results list as an error, not as no entries', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ messages: ['unavailable'] })),
    )
    await expect(searchUniProtByEntryName('P53_HUMAN')).rejects.toThrow(
      'no results list',
    )
  })
})
