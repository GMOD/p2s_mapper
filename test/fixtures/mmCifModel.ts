import type { StructureModel } from '../../src/index.ts'

type Category = Record<string, string[]>

/** Reads the mmCIF subset the fixtures are written in: a category is a loop
 * with one row per line, or one `_name value` pair per line. */
function parseCategories(text: string) {
  const categories = new Map<string, Category>()
  let loop: string[][] | undefined
  const column = (name: string) => {
    const [category, field] = name.slice(1).split('.') as [string, string]
    const columns = categories.get(category) ?? {}
    categories.set(category, columns)
    return (columns[field] ??= [])
  }
  for (const line of text.split('\n')) {
    const tokens = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(
      m => m[1] ?? m[2]!,
    )
    const [first, second] = tokens
    if (first === 'loop_') {
      loop = []
    } else if (first === '#') {
      loop = undefined
    } else if (first?.startsWith('_')) {
      if (loop) {
        loop.push(column(first))
      } else {
        column(first).push(second!)
      }
    } else if (loop) {
      for (const [i, values] of loop.entries()) {
        values.push(tokens[i]!)
      }
    }
  }
  return categories
}

const missing = (value: string) => value === '?' || value === '.'

/** The parts of a Mol* model extractEntities reads, built as Mol* does from an
 * mmCIF with one atom per residue. Mol* gives a `?` or `.` as ''. */
export function mmCifModel(text: string, modelNumber = '1'): StructureModel {
  const categories = parseCategories(text)
  const polySeq = categories.get('entity_poly_seq')!
  const atoms = categories.get('atom_site') ?? {}
  const inModel = (atoms.pdbx_PDB_model_num ?? []).flatMap((n, i) =>
    n === modelNumber ? [i] : [],
  )
  const atomColumn = (name: string) =>
    inModel.map(i => (missing(atoms[name]![i]!) ? '' : atoms[name]![i]!))
  const asymIds = atomColumn('label_asym_id')
  const chainStarts = asymIds.flatMap((id, i) =>
    id === asymIds[i - 1] ? [] : [i],
  )
  const col = <T>(values: T[]) => ({
    rowCount: values.length,
    value: (row: number) => values[row]!,
  })
  const ofChains = (name: string) => {
    const values = atomColumn(name)
    return col(chainStarts.map(i => values[i]!))
  }
  return {
    obj: {
      data: {
        sourceData: {
          data: {
            frame: {
              categories: Object.fromEntries(
                Array.from(categories, ([name, fields]) => [
                  name,
                  {
                    rowCount: Object.values(fields)[0]!.length,
                    getField: (field: string) => {
                      const values = fields[field]
                      return (
                        values && {
                          str: (row: number) =>
                            missing(values[row]!) ? '' : values[row]!,
                        }
                      )
                    },
                  },
                ]),
              ),
            },
          },
        },
        sequence: {
          sequences: [...new Set(polySeq.entity_id)].map(entityId => {
            const seqIds = polySeq.num!.flatMap((num, i) =>
              polySeq.entity_id![i] === entityId ? [Number(num)] : [],
            )
            return {
              entityId,
              sequence: {
                code: { toArray: () => seqIds.map(() => 'G') },
                seqId: { toArray: () => seqIds },
              },
            }
          }),
        },
        atomicHierarchy: {
          chains: {
            label_entity_id: ofChains('label_entity_id'),
            auth_asym_id: ofChains('auth_asym_id'),
          },
          residues: {
            label_seq_id: col(atomColumn('label_seq_id').map(Number)),
            auth_seq_id: col(atomColumn('auth_seq_id').map(Number)),
            pdbx_PDB_ins_code: col(atomColumn('pdbx_PDB_ins_code')),
          },
          residueAtomSegments: {
            offsets: inModel.map((_, i) => i),
            count: inModel.length,
          },
          chainAtomSegments: {
            index: inModel.map(
              (_, i) => chainStarts.filter(start => start <= i).length - 1,
            ),
          },
        },
      },
    },
  }
}
