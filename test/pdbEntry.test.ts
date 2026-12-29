import { describe, expect, it, test, vi } from 'vitest'

import {
  chooseUniProtMappingForEntity,
  entityAlignmentsQuery,
  fetchLabelChains,
  fetchPdbEntry,
  fetchUniProtStructureMappings,
  labelChainsQuery,
  makeUniProtPositionMap,
  parseLabelChains,
  parsePdbEntry,
  pdbEntryQuery,
} from '../src/index.ts'

// Abridged live answers to `pdbEntryQuery` from https://data.rcsb.org/graphql

// p53 DNA-binding domain on DNA: two DNA entities, then the protein, whose
// SEQRES 1 is UniProt 94 on each of three chains.
const ENTRY_1TUP = {
  entry: {
    polymer_entities: [
      {
        rcsb_id: '1TUP_3',
        entity_poly: {
          type: 'polypeptide(L)',
          pdbx_seq_one_letter_code_can: 'SSSVPSQKTYQ',
        },
        rcsb_polymer_entity_container_identifiers: {
          auth_asym_ids: ['A', 'B', 'C'],
        },
        rcsb_polymer_entity_align: [
          {
            reference_database_name: 'UniProt',
            reference_database_accession: 'P04637',
            aligned_regions: [
              { entity_beg_seq_id: 1, ref_beg_seq_id: 94, length: 219 },
            ],
          },
        ],
        uniprots: [
          { rcsb_id: 'P04637', rcsb_uniprot_entry_name: ['P53_HUMAN'] },
        ],
      },
      {
        rcsb_id: '1TUP_1',
        entity_poly: {
          type: 'polydeoxyribonucleotide',
          pdbx_seq_one_letter_code_can: 'TTTCCTAGACTTGCCCAATTA',
        },
        rcsb_polymer_entity_container_identifiers: { auth_asym_ids: ['E'] },
        rcsb_polymer_entity_align: null,
        uniprots: null,
      },
      {
        rcsb_id: '1TUP_2',
        entity_poly: {
          type: 'polydeoxyribonucleotide',
          pdbx_seq_one_letter_code_can: 'TAATTGGGCAAGTCTAGGAAA',
        },
        rcsb_polymer_entity_container_identifiers: { auth_asym_ids: ['F'] },
        rcsb_polymer_entity_align: null,
        uniprots: null,
      },
    ],
  },
}

// Haemoglobin: a heteromer where each entity maps to a different accession,
// and numbers from the mature protein (UniProt 2 is SEQRES 1).
const ENTRY_4HHB = {
  entry: {
    polymer_entities: [
      {
        rcsb_id: '4HHB_1',
        entity_poly: {
          type: 'polypeptide(L)',
          pdbx_seq_one_letter_code_can: 'VLSPADKTNVKAAW',
        },
        rcsb_polymer_entity_container_identifiers: {
          auth_asym_ids: ['A', 'C'],
        },
        rcsb_polymer_entity_align: [
          {
            reference_database_name: 'UniProt',
            reference_database_accession: 'P69905',
            aligned_regions: [
              { entity_beg_seq_id: 1, ref_beg_seq_id: 2, length: 141 },
            ],
          },
        ],
        uniprots: [
          { rcsb_id: 'P69905', rcsb_uniprot_entry_name: ['HBA_HUMAN'] },
        ],
      },
      {
        rcsb_id: '4HHB_2',
        entity_poly: {
          type: 'polypeptide(L)',
          pdbx_seq_one_letter_code_can: 'VHLTPEEKSAVTALW',
        },
        rcsb_polymer_entity_container_identifiers: {
          auth_asym_ids: ['B', 'D'],
        },
        rcsb_polymer_entity_align: [
          {
            reference_database_name: 'UniProt',
            reference_database_accession: 'P68871',
            aligned_regions: [
              { entity_beg_seq_id: 1, ref_beg_seq_id: 2, length: 146 },
            ],
          },
        ],
        uniprots: [
          { rcsb_id: 'P68871', rcsb_uniprot_entry_name: ['HBB_HUMAN'] },
        ],
      },
    ],
  },
}

// β2-adrenergic receptor with T4 lysozyme spliced into ICL3: one entity, two
// accessions, the receptor in two regions around the lysozyme.
const ENTRY_2RH1 = {
  entry: {
    polymer_entities: [
      {
        rcsb_id: '2RH1_1',
        entity_poly: {
          type: 'polypeptide(L)',
          pdbx_seq_one_letter_code_can: 'DYKDDDDA',
        },
        rcsb_polymer_entity_container_identifiers: { auth_asym_ids: ['A'] },
        rcsb_polymer_entity_align: [
          {
            reference_database_name: 'UniProt',
            reference_database_accession: 'P07550',
            aligned_regions: [
              { entity_beg_seq_id: 8, ref_beg_seq_id: 1, length: 230 },
              { entity_beg_seq_id: 399, ref_beg_seq_id: 264, length: 102 },
            ],
          },
          {
            reference_database_name: 'UniProt',
            reference_database_accession: 'P00720',
            aligned_regions: [
              { entity_beg_seq_id: 238, ref_beg_seq_id: 2, length: 161 },
            ],
          },
        ],
        uniprots: [
          { rcsb_id: 'P00720', rcsb_uniprot_entry_name: ['ENLYS_BPT4'] },
          { rcsb_id: 'P07550', rcsb_uniprot_entry_name: ['ADRB2_HUMAN'] },
        ],
      },
    ],
  },
}

test('the query names the entry in uppercase, as RCSB keys it', () => {
  expect(pdbEntryQuery('1tup')).toContain('entry(entry_id: "1TUP")')
})

test('a quote in an id stays inside the string literal', () => {
  expect(pdbEntryQuery('1t") { x } #')).toContain(
    String.raw`entry(entry_id: "1T\") { X } #")`,
  )
  expect(labelChainsQuery('a"b')).toContain(String.raw`entry_id: "A\"B"`)
  expect(entityAlignmentsQuery('P0"')).toContain(String.raw`queryId: "P0\""`)
})

test('parses the alignment into 0-based structure positions, one segment per chain', () => {
  const { mappings, proteinSequences } = parsePdbEntry(ENTRY_1TUP)!
  expect(proteinSequences).toEqual(['SSSVPSQKTYQ'])
  const [mapping, ...rest] = mappings
  expect(rest).toEqual([])
  expect(mapping?.accession).toBe('P04637')
  expect(mapping?.name).toBe('P53_HUMAN')
  expect(mapping?.segments).toEqual(
    ['A', 'B', 'C'].map(chainId => ({
      entityId: '3',
      chainId,
      unpStart: 94,
      unpEnd: 312,
      structStart: 0,
      structEnd: 218,
    })),
  )
})

test('a fusion lists both accessions, the receptor in two regions', () => {
  const { mappings } = parsePdbEntry(ENTRY_2RH1)!
  expect(mappings.map(m => [m.accession, m.name])).toEqual([
    ['P07550', 'ADRB2_HUMAN'],
    ['P00720', 'ENLYS_BPT4'],
  ])
  expect(mappings[0]?.segments.map(s => [s.structStart, s.structEnd])).toEqual([
    [7, 236],
    [398, 499],
  ])
  expect(mappings[1]?.segments).toEqual([
    {
      entityId: '1',
      chainId: 'A',
      unpStart: 2,
      unpEnd: 162,
      structStart: 237,
      structEnd: 397,
    },
  ])
})

// GFP: CRO is one residue where UniProt has S65, Y66 and G67, and RCSB aligns
// the entity in one region regardless
const GFP_SEQUENCE =
  '(MSE)SKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLVTTF(CRO)VQCFSRYPDH(MSE)KRHDFFKSA(MSE)PEGYVQERTIFFKDDGNYKTRAEVKFEGDTLVNRIELKGIDFKEDGNILGHKLEYNYNSHNVYI(MSE)ADKQKNGIKVNFKIRHNIEDGSVQLADHYQQNTPIGDGPVLLPDNHYLSTQSALSKDPNEKRDH(MSE)VLLEFVTAAGITHG(MSE)DELYK'

test.each([
  ['its parents', { mon_nstd_parent_comp_id: ['THR', 'TYR', 'GLY'] }],
  // the azido chromophore LKE of 6SM0 names no parent
  ['its letters', { mon_nstd_parent_comp_id: null, one_letter_code: 'TYG' }],
])(
  'a chromophore counts as the residues it was made of, by %s',
  (_, chromophore) => {
    const { mappings } = parsePdbEntry({
      entry: {
        polymer_entities: [
          {
            rcsb_id: '1EMA_1',
            entity_poly: {
              type: 'polypeptide(L)',
              pdbx_seq_one_letter_code: GFP_SEQUENCE,
            },
            chem_comp_nstd_monomers: [
              { chem_comp: { id: 'CRO', ...chromophore } },
              {
                chem_comp: {
                  id: 'MSE',
                  mon_nstd_parent_comp_id: ['MET'],
                  one_letter_code: 'M',
                },
              },
            ],
            rcsb_polymer_entity_container_identifiers: { auth_asym_ids: ['A'] },
            rcsb_polymer_entity_align: [
              {
                reference_database_name: 'UniProt',
                reference_database_accession: 'P42212',
                aligned_regions: [
                  { entity_beg_seq_id: 1, ref_beg_seq_id: 1, length: 236 },
                ],
              },
            ],
          },
        ],
      },
    })!
    const toStructure = makeUniProtPositionMap(
      chooseUniProtMappingForEntity(mappings, { entityId: '1', chains: ['A'] })!
        .segments,
    )
    expect([64, 65, 66, 67, 68].map(toStructure)).toEqual([63, 64, 64, 64, 65])
    // the proton relay's E222 and the last residue, K238
    expect(toStructure(222)).toBe(219)
    expect(toStructure(238)).toBe(235)
    expect(toStructure(239)).toBeUndefined()
  },
)

// U2AF65 with the linker between its RNA-binding domains cut out, residues
// 238-257: SIFTS says UniProt 148-336 is SEQRES 6-174, and RCSB one stretch of
// 169 residues from 148
const U2AF2_3VAM =
  'GPLGSARRLYVGNIPFGITEEAMMDFFNAQMRLGGLTQAPGNPVLAVQINQDKNFAFLEFRSVDETTQAMAFDGIIFQGQSLKIRRPHDYQPLPGAHKLFIGGLPNYLNDDQVKELLTSFGPLKAFNLVKDSATGLSKGYAFCEYVDINVTDQAIAGLNGMQLGDKKLLVQRAS'
const U2AF2_P26368 =
  'MSDFDEFERQLNENKQERDKENRHRKRSHSRSRSRDRKRRSRSRDRRNRDQRSASRDRRRRSKPLTRGAKEEHGGLIRSPRHEKKKKVRKYWDVPPPGFEHITPMQYKAMQAAGQIPATALLPTMTPDGLAVTPTPVPVVGSQMTRQARRLYVGNIPFGITEEAMMDFFNAQMRLGGLTQAPGNPVLAVQINQDKNFAFLEFRSVDETTQAMAFDGIIFQGQSLKIRRPHDYQPLPGMSENPSVYVPGVVSTVVPDSAHKLFIGGLPNYLNDDQVKELLTSFGPLKAFNLVKDSATGLSKGYAFCEYVDINVTDQAIAGLNGMQLGDKKLLVQRASVGAKNATLVSPPSTINQTPVTLQVPGLMSSQVQMGGHPTEVLCLMNMVLPEELLDDEEYEEIVEDVRDECSKYGLVKSIEIPRPVDGVEVPGCGKIFVEFTSVFDCQKAMQGLTGRKFANRVVVTKYCDPDSYHRRDFW'

const entryOn = (
  sequence: string,
  uniProt = U2AF2_P26368,
  region = { entity_beg_seq_id: 6, ref_beg_seq_id: 148, length: 169 },
) => ({
  entry: {
    polymer_entities: [
      {
        rcsb_id: '3VAM_1',
        entity_poly: {
          type: 'polypeptide(L)',
          pdbx_seq_one_letter_code: sequence,
        },
        rcsb_polymer_entity_align: [
          {
            reference_database_name: 'UniProt',
            reference_database_accession: 'P26368',
            aligned_regions: [region],
          },
        ],
        uniprots: [
          {
            rcsb_id: 'P26368',
            rcsb_uniprot_protein: { sequence: uniProt },
          },
        ],
      },
    ],
  },
})

test('a region over a deleted loop is split at the deletion', () => {
  const { mappings } = parsePdbEntry(entryOn(U2AF2_3VAM))!
  expect(mappings[0]?.segments).toEqual([
    {
      entityId: '1',
      unpStart: 148,
      unpEnd: 237,
      structStart: 5,
      structEnd: 94,
    },
    {
      entityId: '1',
      unpStart: 258,
      unpEnd: 336,
      structStart: 95,
      structEnd: 173,
    },
  ])
})

// 6HG7's collagen peptide moved to another repeat of its protein for two more
// identical residues
test('a region stays put where another repeat matches it a little better', () => {
  const peptide = 'GPPGPAGFAGPPGADGQPGAKGEQGEAGQK'
  const mutate = (count: number) =>
    peptide.replaceAll(/./g, (aa, i: number) =>
      i % 4 === 1 && i < 4 * count ? 'W' : aa,
    )
  const { mappings } = parsePdbEntry(
    entryOn(peptide, `${mutate(7)}MSTNEYLRHI${mutate(3)}`, {
      entity_beg_seq_id: 1,
      ref_beg_seq_id: 1,
      length: peptide.length,
    }),
  )!
  expect(mappings[0]?.segments).toEqual([
    { entityId: '1', unpStart: 1, unpEnd: 30, structStart: 0, structEnd: 29 },
  ])
})

test('a region unlike its UniProt sequence stays where RCSB puts it', () => {
  const { mappings } = parsePdbEntry(entryOn('A'.repeat(174)))!
  expect(mappings[0]?.segments).toEqual([
    {
      entityId: '1',
      unpStart: 148,
      unpEnd: 316,
      structStart: 5,
      structEnd: 173,
    },
  ])
})

test('a heteromer maps each entity to its own accession', () => {
  const { mappings, proteinSequences } = parsePdbEntry(ENTRY_4HHB)!
  expect(proteinSequences).toEqual(['VLSPADKTNVKAAW', 'VHLTPEEKSAVTALW'])
  const entity = (entityId: string, chains: string[]) => ({ entityId, chains })
  expect(
    chooseUniProtMappingForEntity(mappings, entity('1', ['A', 'C']))?.accession,
  ).toBe('P69905')
  expect(
    chooseUniProtMappingForEntity(mappings, entity('2', ['B', 'D']))?.accession,
  ).toBe('P68871')
  // Mol* numbers a PDB-format file's entities per chain: 4HHB.pdb's chain B
  // can be entity 3, which the mmCIF has none of. The chain id still names it.
  expect(
    chooseUniProtMappingForEntity(mappings, entity('3', ['B']))?.accession,
  ).toBe('P68871')
})

test('an entry nothing aligns to UniProt has no mappings; an unknown entry is undefined', () => {
  expect(
    parsePdbEntry({
      entry: {
        polymer_entities: [
          {
            rcsb_id: '1BNA_1',
            entity_poly: {
              type: 'polydeoxyribonucleotide',
              pdbx_seq_one_letter_code_can: 'CGCGAATTCGCG',
            },
            rcsb_polymer_entity_container_identifiers: {
              auth_asym_ids: ['A', 'B'],
            },
            rcsb_polymer_entity_align: null,
            uniprots: null,
          },
        ],
      },
    }),
  ).toEqual({ mappings: [], proteinSequences: [] })
  expect(parsePdbEntry({ entry: null })).toBeUndefined()
  expect(parsePdbEntry(undefined)).toBeUndefined()
})

test('a malformed region is skipped and the good one survives', () => {
  const entry = parsePdbEntry({
    entry: {
      polymer_entities: [
        {
          rcsb_id: '1ABC_1',
          rcsb_polymer_entity_align: [
            {
              reference_database_name: 'UniProt',
              reference_database_accession: 'P1',
              aligned_regions: [
                { entity_beg_seq_id: 1, ref_beg_seq_id: 1 },
                { entity_beg_seq_id: 1, ref_beg_seq_id: 5, length: 2 },
              ],
            },
            {
              reference_database_name: 'GenBank',
              reference_database_accession: 'X1',
              aligned_regions: [
                { entity_beg_seq_id: 1, ref_beg_seq_id: 1, length: 9 },
              ],
            },
          ],
        },
      ],
    },
  })
  expect(entry?.mappings).toEqual([
    {
      accession: 'P1',
      name: undefined,
      segments: [
        { entityId: '1', unpStart: 5, unpEnd: 6, structStart: 0, structEnd: 1 },
      ],
    },
  ])
})

// The retry policy. `fetchPdbEntry` retries twice at 1s and 3s because one
// dropped request would leave a fusion construct mapped onto its partner for
// the rest of a session — but an entry RCSB does not have cannot appear on a
// retry, and waiting 4s to repeat the answer costs a caller four seconds of
// "resolving" for a structure that will never resolve.
describe('fetchPdbEntry', () => {
  const graphql = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status })
  const sentBody = (init: RequestInit | undefined): unknown =>
    JSON.parse(typeof init?.body === 'string' ? init.body : '{}')

  it('posts the query to RCSB and reads the entry', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(graphql(200, { data: ENTRY_1TUP }))
    const mappings = await fetchUniProtStructureMappings('1tup', { fetch })
    expect(mappings.map(m => m.accession)).toEqual(['P04637'])
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('https://data.rcsb.org/graphql')
    expect(init?.method).toBe('POST')
    expect(sentBody(init)).toMatchObject({ query: pdbEntryQuery('1tup') })
  })

  it('does not retry an entry RCSB has none of, and says so as a 404', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(graphql(200, { data: { entry: null } }))
    await expect(fetchPdbEntry('9zzz', { fetch })).rejects.toThrow(
      /no entry 9ZZZ/,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('does not retry a 4xx either', async () => {
    const fetch = vi.fn().mockResolvedValue(graphql(400, {}))
    await expect(fetchPdbEntry('nonsense', { fetch })).rejects.toThrow()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('a GraphQL error in a 200 body is a failure that names the host', async () => {
    const fetch = vi.fn().mockResolvedValue(
      graphql(200, {
        errors: [{ message: 'Validation error' }],
      }),
    )
    await expect(fetchPdbEntry('1tup', { fetch })).rejects.toThrow(
      /data\.rcsb\.org: Validation error/,
    )
  })

  it('still retries a 500, which may not be the same answer twice', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(graphql(500, {}))
      .mockResolvedValueOnce(graphql(200, { data: ENTRY_1TUP }))
    const entry = await fetchPdbEntry('1tup', { fetch })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(entry.proteinSequences).toEqual(['SSSVPSQKTYQ'])
  })

  it('retries a rate limit', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(graphql(429, {}))
      .mockResolvedValueOnce(graphql(200, { data: ENTRY_1TUP }))
    await fetchPdbEntry('1tup', { fetch })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('gives up after two retries', async () => {
    const fetch = vi.fn().mockResolvedValue(graphql(503, {}))
    await expect(fetchPdbEntry('1tup', { fetch })).rejects.toThrow()
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('does not retry once the caller has aborted', async () => {
    const controller = new AbortController()
    const fetch = vi.fn().mockImplementation(() => {
      controller.abort()
      return Promise.resolve(graphql(500, {}))
    })
    await expect(
      fetchPdbEntry('1tup', { fetch, signal: controller.signal }),
    ).rejects.toThrow()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

// Abridged live answer to `labelChainsQuery` for 1HZH, an antibody whose author
// chains H, K, L and M are label chains A, B, C and D
const LABEL_CHAINS_1HZH = {
  entry: {
    polymer_entities: [
      {
        rcsb_polymer_entity_container_identifiers: {
          asym_ids: ['A', 'B'],
          auth_asym_ids: ['H', 'K'],
        },
      },
      {
        rcsb_polymer_entity_container_identifiers: {
          asym_ids: ['C', 'D'],
          auth_asym_ids: ['L', 'M'],
        },
      },
    ],
  },
}

describe('label chains', () => {
  it('asks for both id lists of every entity, for an upper-cased id', () => {
    const query = labelChainsQuery('1hzh')
    expect(query).toContain('entry_id: "1HZH"')
    expect(query).toContain('asym_ids auth_asym_ids')
  })

  it('maps each author chain to its label id through the parallel lists', () => {
    expect([...parseLabelChains(LABEL_CHAINS_1HZH)]).toEqual([
      ['H', 'A'],
      ['K', 'B'],
      ['L', 'C'],
      ['M', 'D'],
    ])
  })

  it('skips an entity whose two lists differ in length', () => {
    const map = parseLabelChains({
      entry: {
        polymer_entities: [
          {
            rcsb_polymer_entity_container_identifiers: {
              asym_ids: ['A'],
              auth_asym_ids: ['H', 'K'],
            },
          },
        ],
      },
    })
    expect(map.size).toBe(0)
  })

  it('is empty for an entry RCSB does not know', () => {
    expect(parseLabelChains({ entry: null }).size).toBe(0)
    expect(parseLabelChains(undefined).size).toBe(0)
  })

  it('fetches and parses through the caller’s fetch', async () => {
    const fetch = (() =>
      Promise.resolve(
        new Response(JSON.stringify({ data: LABEL_CHAINS_1HZH })),
      )) as typeof globalThis.fetch
    expect((await fetchLabelChains('1HZH', { fetch })).get('L')).toBe('C')
  })
})

// wwPDB issues only extended ids from 2027-07-21; the entity number follows
// the last underscore
test('an extended entry id still numbers its entities', () => {
  const entry = parsePdbEntry({
    entry: {
      polymer_entities: [2, 1].map(n => ({
        rcsb_id: `PDB_00009ZZZ_${n}`,
        entity_poly: {
          type: 'polypeptide(L)',
          pdbx_seq_one_letter_code_can: n === 1 ? 'MEEP' : 'GSHM',
        },
        rcsb_polymer_entity_align: [
          {
            reference_database_name: 'UniProt',
            reference_database_accession: `P${n}`,
            aligned_regions: [
              { entity_beg_seq_id: 1, ref_beg_seq_id: 1, length: 4 },
            ],
          },
        ],
      })),
    },
  })
  expect(entry?.proteinSequences).toEqual(['MEEP', 'GSHM'])
  expect(entry?.mappings.map(m => m.segments[0]?.entityId)).toEqual(['1', '2'])
})

test("a GraphQL request keeps the caller's headers beside its content type", async () => {
  let sent = new Headers()
  await fetchLabelChains('1tup', {
    headers: { authorization: 'Bearer t' },
    fetch: ((_url: string, init?: RequestInit) => {
      sent = new Headers(init?.headers)
      return Promise.resolve(new Response(JSON.stringify({ data: {} })))
    }) as typeof globalThis.fetch,
  })
  expect(sent.get('authorization')).toBe('Bearer t')
  expect(sent.get('content-type')).toBe('application/json')
})
