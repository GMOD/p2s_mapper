## [3.10.0](https://github.com/GMOD/p2s_mapper/compare/v3.9.0...v3.10.0) (2026-12-29)

### Bug Fixes

- A versioned id is searched in UniProt without its version, where NM_000546.5 from an older annotation found nothing, and an unreviewed entry is named by its submitters' name ([3cff0e0](https://github.com/GMOD/p2s_mapper/commit/3cff0e07633a6c01a22244f62fa5732837799c74))
- A rate limit is retried like a 5xx, where one 429 failed an RCSB lookup or ended a running Foldseek search ([7a66f42](https://github.com/GMOD/p2s_mapper/commit/7a66f42859149b673600ea4f405b2cc37f88d4d3))
- An entry summary asked by its extended PDB id is found by it, where RCSB's answer was keyed by the short id alone ([ac037e7](https://github.com/GMOD/p2s_mapper/commit/ac037e7e5e3ce322493f85bf823c66e05047ee32))
- A chromophore no longer leaves its chain's other modified residues as X ([592efbf](https://github.com/GMOD/p2s_mapper/commit/592efbf3da8fd44cb49888bedc8a2504c2743390))
- .pdb4 and later assemblies parse as PDB, a file label ignores the url's query and fragment, and a polyprotein's single-chain model is not labelled a complex ([a9fe147](https://github.com/GMOD/p2s_mapper/commit/a9fe1473326e694cf616741ae45763a1dcdde568))

### Documentation

- Api.md covers the retried rate limit, dropped id versions, extended PDB ids and AlphaFold labels ([99bb03a](https://github.com/GMOD/p2s_mapper/commit/99bb03a913c1b19bbd3c06f78d27f871ffe3a931))

### Features

- A structure from models.rcsb.org or files.wwpdb.org is known by its PDB id, where it loaded with no UniProt mapping ([97659a1](https://github.com/GMOD/p2s_mapper/commit/97659a16077304377de02a2eb246f7eec47fa13f))

## [3.9.0](https://github.com/GMOD/p2s_mapper/compare/v3.8.0...v3.9.0) (2026-12-27)

### Features

- A gene no other search finds is looked up by name among its species' unreviewed UniProt entries, where a scrub jay or alligator gene found nothing ([21c3bad](https://github.com/GMOD/p2s_mapper/commit/21c3bada473eaee9c99f8d643153887e59ab2daa))

## [3.8.0](https://github.com/GMOD/p2s_mapper/compare/v3.7.0...v3.8.0) (2026-12-26)

### Bug Fixes

- A UniProt position past a deleted loop or a chromophore lands on its own residue ([20506c0](https://github.com/GMOD/p2s_mapper/commit/20506c085bc89684e1e1b4e977f00577a033f29b))
- A region moves off RCSB's placement only for five more identical residues, where two or three by chance put a collagen peptide on another repeat ([da993a0](https://github.com/GMOD/p2s_mapper/commit/da993a00ffdb463c302b7617bbf435dd4fab9a62))

## [3.7.0](https://github.com/GMOD/p2s_mapper/compare/v3.6.1...v3.7.0) (2026-12-26)

### Features

- An AlphaFold model says which residues of its entry it covers, and of a polyprotein's models, one per cleavage product, the longest is picked, where P0DTD1 took whichever the listing put first ([f5764b7](https://github.com/GMOD/p2s_mapper/commit/f5764b777630387e44578029af574b038156f3b0))

## [3.6.1](https://github.com/GMOD/p2s_mapper/compare/v3.6.0...v3.6.1) (2026-12-26)

### Bug Fixes

- Number an unobserved residue as the file does, not by inference ([3d7e2e2](https://github.com/GMOD/p2s_mapper/commit/3d7e2e27ec016ac17361921551eb5470146f245a))

## [3.6.0](https://github.com/GMOD/p2s_mapper/compare/v3.5.0...v3.6.0) (2026-12-21)

### Features

- Tell residues 100, 100A and 100B apart by their insertion codes ([d137ee6](https://github.com/GMOD/p2s_mapper/commit/d137ee685feedf5050b00cb59c304cfa784902c2))

## [3.5.0](https://github.com/GMOD/p2s_mapper/compare/v3.4.0...v3.5.0) (2026-12-21)

### Bug Fixes

- Accept extended PDB ids, and open Foldseek AlphaFold hits at the current model version ([22785a6](https://github.com/GMOD/p2s_mapper/commit/22785a622abef25bfea927f6f3f025be3847f2d6))
- Keep a UniProt search's input inside its query, and an abort an abort ([042fc1a](https://github.com/GMOD/p2s_mapper/commit/042fc1abee978699be2b514ce0fce6cd9d9c6eca))
- Keep the caller's headers on POSTs, and let a Foldseek wait survive a failed poll and bound a hung one ([0f6460c](https://github.com/GMOD/p2s_mapper/commit/0f6460c0e38cc8d9ddf46d7946909cb8e7f86366))
- WithoutStopColumns drops a terminal stop that a global alignment set opposite a tag residue ([fc657e7](https://github.com/GMOD/p2s_mapper/commit/fc657e7e57b81fe933f475ca88c6b9c848fec9ed))
- Map a structure fragment of a protein too long to align, and stop ranking an unaligned isoform as a zero ([df405eb](https://github.com/GMOD/p2s_mapper/commit/df405eb6f6992d5c7bbbddcb9339d79ea13ed576))
- A Foldseek failure that lands after the budget keeps its own message ([45ec8a8](https://github.com/GMOD/p2s_mapper/commit/45ec8a81dded299d804cc22d58578e866567a365))
- Retry every RCSB lookup as fetchPdbEntry does, each attempt bounded ([b1638e0](https://github.com/GMOD/p2s_mapper/commit/b1638e032c5ae14395a90f07ee16e77ba43bea61))
- Foldseek keeps a database's good hits beside a malformed one, and checks what it sends and draws ([48c191f](https://github.com/GMOD/p2s_mapper/commit/48c191fd252fe88ef9a7f54d7df0fa41033226da))

### Refactoring

- Share the response-reading and accession helpers, encode ids in URLs ([0a9aa00](https://github.com/GMOD/p2s_mapper/commit/0a9aa00e7d10feaf01a1c2a9a6020b86749d7a0c))

## [3.4.0](https://github.com/GMOD/p2s_mapper/compare/v3.3.0...v3.4.0) (2026-12-19)

### Bug Fixes

- Foldseek's Swiss-Prot and Proteome databases are named afdb_swissprot and afdb_proteome, as search.foldseek.com now names them; it refused afdb-swissprot with HTTP 400 "selected databases are not valid", so every search on the default databases failed ([9500424](https://github.com/GMOD/p2s_mapper/commit/95004245b5ff3e5822a8b2e6e5d6e967ab7f8101))

### Chores

- Drop persisted checkout credentials and the publish job's cache ([f6d5727](https://github.com/GMOD/p2s_mapper/commit/f6d572782b9d899a44aff9f9974e8f12157fd631))

### Documentation

- Draw the README hero as one figure per theme: a structure holds only part of the protein ([671c8b6](https://github.com/GMOD/p2s_mapper/commit/671c8b6bd80e2e873b69dca70adeb448969af435))
- README intro no longer says every structure is partial, and the position note matches Pitfalls ([7ba3a16](https://github.com/GMOD/p2s_mapper/commit/7ba3a16b84280a7a9b49eb0964f5e15aac0f6b88))
- Lengthen the lab-added tail in the overview figure and put its label at the end ([8f8a31a](https://github.com/GMOD/p2s_mapper/commit/8f8a31a625613604f89de60c761571fd6cc370db))
- The overview figure is one light SVG that colors protein-coding sequence blue ([2149d20](https://github.com/GMOD/p2s_mapper/commit/2149d2085cb4fb0f476274b9c04b3fb39cc767a3))
- Shorten the README, add a figure to the chain and find-structure examples ([215e90b](https://github.com/GMOD/p2s_mapper/commit/215e90bce54df750b05f68157523ddd9807ae570))
- Simplify the chain-choice and find-structure figures ([b2fc951](https://github.com/GMOD/p2s_mapper/commit/b2fc95159ced094dcfefd43a989d343ce7bcde91))
- Drop the find-structure figure ([e3780c8](https://github.com/GMOD/p2s_mapper/commit/e3780c870f57ac9ce305cd9a7fa3d7edc16907c0))

### Other Changes

- Bump deps ([02ef260](https://github.com/GMOD/p2s_mapper/commit/02ef260c7aaaa3f347c6187c1cbeff8e941c96d1))
- Bump deps, drop unused dev deps and stale ignores ([6547554](https://github.com/GMOD/p2s_mapper/commit/654755423fecb1738d7f5a9fd244d9701bea0fdc))

## [3.3.0](https://github.com/GMOD/p2s_mapper/compare/v3.2.0...v3.3.0) (2026-11-05)

### Features

- Describe a list of PDB entries in one request: title, partner chains and ligands ([0eb41b8](https://github.com/GMOD/p2s_mapper/commit/0eb41b8f4d75e04fb46c93cd0960b1ce51315781))

## [3.2.0](https://github.com/GMOD/p2s_mapper/compare/v3.1.0...v3.2.0) (2026-11-05)

### Documentation

- A ResidueLocation's chains may leave the residue unobserved ([59c01bd](https://github.com/GMOD/p2s_mapper/commit/59c01bd385ff45a5a60f98a450be6d26ac110bac))

### Features

- List a protein's AlphaFold DB complexes and read each chain's UniProt entry from the model file ([4a5c4cf](https://github.com/GMOD/p2s_mapper/commit/4a5c4cff97225f24c9068d4a635b208bd45990e4))

## [3.1.0](https://github.com/GMOD/p2s_mapper/compare/v3.0.0...v3.1.0) (2026-11-04)

### Features

- Locate one residue in the structure's, transcript's and genome's numberings ([f876d29](https://github.com/GMOD/p2s_mapper/commit/f876d29099390d6a7aa62a86be27a53cac7ada2f))

## [3.0.0](https://github.com/GMOD/p2s_mapper/compare/v2.4.0...v3.0.0) (2026-11-03)

### Bug Fixes

- Exact matches past the DP limit, isoform lengths, Foldseek residue numbering ([0fda0b9](https://github.com/GMOD/p2s_mapper/commit/0fda0b9576573b493bc404ecf1f90b171f6997c9))
- LabelSeqIdAt takes a read-only seqIds ([8f77600](https://github.com/GMOD/p2s_mapper/commit/8f776007cec854f7dca5a9163327145b868e5de9))

### Documentation

- Draw the mapping residue by residue, from the package itself ([d31056e](https://github.com/GMOD/p2s_mapper/commit/d31056eafe0c6cc65dd4bfc91faef8cbf77f5014))
- Show the mapped residues on a 3D cartoon in the mapping figure ([495a068](https://github.com/GMOD/p2s_mapper/commit/495a068b59483da7cf379afb4bb0a007307b57bd))
- Give the mapping figure dark colours; drop the graphviz pipeline chart ([8689ff4](https://github.com/GMOD/p2s_mapper/commit/8689ff427de4765b54856ba359a2f7e4b593719b))
- Open the README with the plugin screenshot; point the FAQ at the figure ([10bcb81](https://github.com/GMOD/p2s_mapper/commit/10bcb819b5795c0cb220944df726b917220222a1))
- Plain black-and-white mapping figure; drop the helix cartoon ([1a31d64](https://github.com/GMOD/p2s_mapper/commit/1a31d64dbd78af864d9058552230fa43872b994e))
- Link domains2genome in See also ([62ae915](https://github.com/GMOD/p2s_mapper/commit/62ae9150ea961316ab762c7989ed53a8ea27eb82))

### Features

- **BREAKING** Take the protein3d plugin's generic helpers; drop single-range lookups ([b2e424d](https://github.com/GMOD/p2s_mapper/commit/b2e424dfabae331ca0fe2f07e4ea8d5657b1fd20))

### Other Changes

- Bump deps ([002aab4](https://github.com/GMOD/p2s_mapper/commit/002aab433f223f358486631622b8de76cb9dd9f9))

## [2.4.0](https://github.com/GMOD/p2s_mapper/compare/v2.3.0...v2.4.0) (2026-10-20)

### Features

- Keep AlphaFold's AlphaMissense url on each model ([87c0129](https://github.com/GMOD/p2s_mapper/commit/87c0129f1d7ef9995c45cb007aad7ce8c6997445))

### Other Changes

- Remove timeout's abort listener once it resolves ([9f6717b](https://github.com/GMOD/p2s_mapper/commit/9f6717bca514623a0ba62e7e399e40810f701d77))
- Stop a Foldseek wait as soon as the caller aborts ([3511c3d](https://github.com/GMOD/p2s_mapper/commit/3511c3d9ae1ea627ceab72f3c422296508625883))
- Escape ids in the RCSB GraphQL queries; share the JSON guards ([84e5ff9](https://github.com/GMOD/p2s_mapper/commit/84e5ff907c0719d5bcf64bb39c72a9ac7bdda68f))
- Skip pickStructureSequence's alignment when a chain matches exactly ([1b11222](https://github.com/GMOD/p2s_mapper/commit/1b112228ad004a7fa4d581dcc923392692440298))
- Let an abort of UniProt's descendant search reach the caller ([90c1fad](https://github.com/GMOD/p2s_mapper/commit/90c1faddf8f234b276ebc586fc53209558c8fef8))
- Share the residue walk; drop duplicated counting and padding helpers ([a17933a](https://github.com/GMOD/p2s_mapper/commit/a17933a464b9475978290d416bbaf1481f71223d))

## [2.3.0](https://github.com/GMOD/p2s_mapper/compare/v2.2.0...v2.3.0) (2026-10-15)

### Other Changes

- Split the Foldseek search into steps and keep every field of a hit ([725541b](https://github.com/GMOD/p2s_mapper/commit/725541b0d58d294fccde7c64f742a6fb1279ec54))

## [2.2.0](https://github.com/GMOD/p2s_mapper/compare/v2.1.0...v2.2.0) (2026-10-15)

### Other Changes

- Update README.md ([0bf5a2d](https://github.com/GMOD/p2s_mapper/commit/0bf5a2ddfa7982a29de0d965a7d37ddb0405fbca))
- Update README.md ([21d8a9d](https://github.com/GMOD/p2s_mapper/commit/21d8a9da502c711b7625646012ed636a4d7c5e9a))
- Rewrite AI-writing tropes in README and docs ([1d928e4](https://github.com/GMOD/p2s_mapper/commit/1d928e4e77cda284ec81e0b507851423ff47d882))
- Restore claims changed by the tropes rewrite ([ea8bccd](https://github.com/GMOD/p2s_mapper/commit/ea8bccd111038fc0a9cc83244140805046628b96))
- Fold short verdict sentences into their neighbours ([3fbeb14](https://github.com/GMOD/p2s_mapper/commit/3fbeb149a5f58aa6962d67e1bbb7a5473da32615))
- Restore wording the tropes rewrite changed without a trope ([6dc489f](https://github.com/GMOD/p2s_mapper/commit/6dc489fb8a981f1863fdbc21d1ed8a96fd0b9a54))
- Tighten README docs list and pipeline intro ([3bf4617](https://github.com/GMOD/p2s_mapper/commit/3bf461750e0960e431ce0e3a74543dc4c7bb2bf9))
- Add a Foldseek search, an entry-name search and label chains ([8a53fff](https://github.com/GMOD/p2s_mapper/commit/8a53fff87f2ce58f434daaba68766260f6758591))

## [2.1.0](https://github.com/GMOD/p2s_mapper/compare/v2.0.0...v2.1.0) (2026-10-11)

### Bug Fixes

- Stop searchUniProtEntries logging failed lookups to the console ([0a75861](https://github.com/GMOD/p2s_mapper/commit/0a75861eb0222ab944b8de81966ede1ec6b37c33))

### Documentation

- Turn the README intro into short bullets ([00a7a83](https://github.com/GMOD/p2s_mapper/commit/00a7a834cac41fae55604c2feded5480e40da7ee))
- Rewrite README and api.md prose that reads as generated ([2c72922](https://github.com/GMOD/p2s_mapper/commit/2c729225cc65462a55ba661e0345844e7e8e7fce))
- Second trope pass; sweep coordinates, pipeline and faq too ([9432a35](https://github.com/GMOD/p2s_mapper/commit/9432a351737e9867afb9c1018b2fa13d3dc3564f))
- Rewrite source comments that describe the JBrowse plugin ([61e07fd](https://github.com/GMOD/p2s_mapper/commit/61e07fd22befde5f74caaaafcf9b4030308a9068))

### Features

- Rename runLocalAlignment to alignSequences ([d4a853c](https://github.com/GMOD/p2s_mapper/commit/d4a853cf3c4a925b32ad9b40e934213705553127))

## [2.0.0](https://github.com/GMOD/p2s_mapper/compare/v1.4.0...v2.0.0) (2026-10-11)

### Bug Fixes

- Name the package as user agent outside a browser ([474b7b2](https://github.com/GMOD/p2s_mapper/commit/474b7b21abea96dce82a7d0d5a035bdc5c756e40))

### Documentation

- Rewrite README with usage; give api.md signatures, types and examples ([acf49b9](https://github.com/GMOD/p2s_mapper/commit/acf49b9155e6fde34439e0adecb480bbae6cfd82))

### Features

- **BREAKING** Read PDB entries and entry lists from RCSB instead of PDBe ([93f618a](https://github.com/GMOD/p2s_mapper/commit/93f618af1e80e1262256cceffa451a5c6a3579e9))

## [1.4.0](https://github.com/GMOD/p2s_mapper/compare/v1.3.0...v1.4.0) (2026-10-10)

### Features

- Search UniProt by NCBI GeneID; keep AlphaFold's model id and mean pLDDT ([50907c1](https://github.com/GMOD/p2s_mapper/commit/50907c167657735a8d8c6fd5b9c3408a51a15fa3))

## [1.3.0](https://github.com/GMOD/p2s_mapper/compare/v1.2.2...v1.3.0) (2026-10-10)

### Documentation

- Restructure README into bullets, add docs/ with pipeline and coordinate diagrams ([efa26d2](https://github.com/GMOD/p2s_mapper/commit/efa26d26956e03e79bfaf47f9ae1fb257f3f2869))
- Add FAQ on mapping trust, link g2p_mapper, plain-language flowchart ([c94c2d4](https://github.com/GMOD/p2s_mapper/commit/c94c2d4f1e49c3f42a4397b55258b1e1bde8243c))
- Split the pipeline flowchart into two lanes that meet at chain choice ([ca19a3c](https://github.com/GMOD/p2s_mapper/commit/ca19a3c462c7ea8bcf409377a4736cf07be87119))
- Replace pipeline flowchart with the two-side version, and correct SIFTS's role ([aa36a8e](https://github.com/GMOD/p2s_mapper/commit/aa36a8e3d670815b4eaacc68749e92f31cafc3bc))
- Restyle the pipeline flowchart after the other repos' dataflow charts ([976d736](https://github.com/GMOD/p2s_mapper/commit/976d7367f2adc12a12bfa2f202a2a1c9e4c8ab69))
- Cut the pipeline flowchart to the main path ([631f6af](https://github.com/GMOD/p2s_mapper/commit/631f6afb0abe83f0af5193cd88bde3cb9464bce2))
- Say what 'best match' means for chain choice ([94d7b76](https://github.com/GMOD/p2s_mapper/commit/94d7b76e3122b94266ebbedb6de892405d6315e4))

### Features

- Keep only shared stretches between two isoforms; ask 3D-Beacons unfiltered ([1a9f711](https://github.com/GMOD/p2s_mapper/commit/1a9f7111180047870f3905e0581e6e1a1de52020))

## [1.2.2](https://github.com/GMOD/p2s_mapper/compare/v1.2.1...v1.2.2) (2026-10-08)

### Bug Fixes

- Look up YP_ and AP_ RefSeq proteins, and keep an empty answer when the wider taxon search fails ([f8d35e4](https://github.com/GMOD/p2s_mapper/commit/f8d35e48b47c2e27870f8fa160cb406f9cfbd794))

## [1.2.1](https://github.com/GMOD/p2s_mapper/compare/v1.2.0...v1.2.1) (2026-10-08)

### Bug Fixes

- Search a taxon's descendants when the taxon itself has no entry ([d8f74a0](https://github.com/GMOD/p2s_mapper/commit/d8f74a0e2ad16c9e43118c80ed8ae2e81db505b9))

### Documentation

- Fix anti-AI writing tropes in README ([84005ab](https://github.com/GMOD/p2s_mapper/commit/84005ab112b33ec21fdfe9e0f8612954865e4713))

## [1.2.0](https://github.com/GMOD/p2s_mapper/compare/v1.1.0...v1.2.0) (2026-09-16)

### Bug Fixes

- Do not retry a 4xx, which repeats the same answer ([1a13936](https://github.com/GMOD/p2s_mapper/commit/1a13936ff7d1b22dedaa60076463375177aed79b))

## [1.1.0](https://github.com/GMOD/p2s_mapper/compare/v1.0.0...v1.1.0) (2026-09-16)

## [1.0.0](https://github.com/GMOD/p2s_mapper/compare/v1.0.0...v1.0.0) (2026-09-16)

### Chores

- Scaffold the package from g2p_mapper's toolchain ([ddf61ef](https://github.com/GMOD/p2s_mapper/commit/ddf61ef1aae98a33553403a70be5991e81b31b53))

### Documentation

- Say what the package does and which numbering each coordinate is in ([106c216](https://github.com/GMOD/p2s_mapper/commit/106c216b080545f9308810c023ea4fcc7757d6ae))

### Features

- Pairwise alignment, its quality statistics and the coordinate maps ([82fced7](https://github.com/GMOD/p2s_mapper/commit/82fced765f920d8843ad3f968d8588268e5117c2))
- Pick the chain a transcript maps to, by identity over the shorter sequence ([34045b4](https://github.com/GMOD/p2s_mapper/commit/34045b4498e65757504d785d9ad76f7821c040c1))
- SIFTS UniProt-to-structure mapping, with author numbering ([5c233b5](https://github.com/GMOD/p2s_mapper/commit/5c233b538bf3695610f6ec21e37369f7dda808ee))
- The AlphaFold, PDBe and UniProt lookups that find a structure ([17f9887](https://github.com/GMOD/p2s_mapper/commit/17f988767463a1387fda9ed0d3af19ed327875b1))
- Structure urls and format sniffing, and the package's exports ([4e9256e](https://github.com/GMOD/p2s_mapper/commit/4e9256e0b631c9934bb3d01c480fb00ebc1c1659))

### Tests

- Bring each moved module's tests and fixtures across ([ab5abe1](https://github.com/GMOD/p2s_mapper/commit/ab5abe16b559805e9511a4bcdd7ff26040788d07))
- Bring invertMap's tests over with it ([26f3ac9](https://github.com/GMOD/p2s_mapper/commit/26f3ac93559d68d2486dc6ea1b7a8d17c3f3fddf))

