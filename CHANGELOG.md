# Changelog

All notable changes to NirnayDAG are documented in this file based on the project's git history.

## [3.1.1] - 2026-12-04

### Fixed
- **Public TypeScript declaration leak**: Removed `getLayoutedGraph` (which imported types from devDependency `@xyflow/react`) from the public `src/index.ts` entry so `dist/index.d.ts` compiles cleanly for downstream consumers with `strict: true` and `skipLibCheck: false`.
- **Unified decision file discovery & `serve` default**: Unified `DEFAULT_INCLUDE_GLOBS` (`**/*.{md,mdx,markdown}`) and `parseBatchADRs` across CLI, MCP `list_adrs`, and `/api/adrs`, and updated `ndag serve` to default to `resolveAdrDirectory()` instead of `./docs/adr`.
- **MCP `initialize` capabilities**: Removed the unused `resources: {}` capability from the MCP server (no resource handlers were registered).
- **`DecisionNode` Deprecate button**: Wired `DecisionNode`'s simulation Deprecate/Restore button to the same `simulatedDeprecatedIds` state used by `SimulatorDock` in `NirnayCanvas`.

### Deprecated
- **`ndag blast --depth`**: Marked `--depth <number>` as deprecated and ignored; `ndag blast` still accepts the flag for backward compatibility and emits a one-line warning to stderr.

### Added
- **MCP Registry metadata**: Added `mcpName` (`io.github.Yash4305d-y/nirnay-dag`) to `package.json` and `server.json` for publishing to the official MCP Registry.
- **TypeScript consumer CI job**: Added `typescript-consumer-test` to `.github/workflows/ci.yml` to verify `import { DAGEngine } from 'nirnay-dag'` compiles from the packed tarball with `strict: true` and `skipLibCheck: false`.
- **README Related projects**: Added a `Related projects` section crediting `AdrMcp`.

## [3.1.0] - 2026-11-30

### Added
- **Terminal table fitting & `--compact` mode**: Added `createFittedTable` (`process.stdout.columns`, defaulting to `100` when not a TTY) with word-wrapping across `ndag blast` and `ndag lint`, plus `ndag blast --compact` for `key: value` output.
- **Zero-config ADR directory discovery**: Added `resolveAdrDirectory` (`explicit arg` > `ADR_DIR` > `CLAUDE_PROJECT_DIR` [MCP] > `cwd`) auto-discovering `docs/adr`, `docs/adrs`, `docs/decisions`, `adr`, `adrs`, `doc/adr`, `architecture/decisions`, and `decisions`. When no ADR directory is found, the MCP server starts cleanly and every tool returns searched paths and `ADR_DIR` setup instructions.
- **`ndag init` command**: Generates MCP configs for `claude-code`, `antigravity`, `cursor`, and `claude-desktop` (using `cmd /c npx` on Windows, omitting `ADR_DIR` for Claude Code when auto-discoverable, quoting paths with spaces, and supporting `--write` with `.bak` backup, secret-redacted diff, and confirmation / `--yes`).
- **`ndag doctor [dir]` command**: Checks Node.js `>= 20`, ADR directory discovery, ADR count parsed, DAG integrity (`WARN` on cycles or duplicate IDs), and performs an MCP stdio `initialize` + `tools/list` handshake.
- **Agent setup documentation & CI smoke test**: Added `docs/AGENTS.md` (per-client setup, global `ndag` install option, cold/warm start benchmarks, troubleshooting, and rules snippet) and extended `.github/workflows/ci.yml` install smoke tests to cover `ndag init`, `ndag doctor`, and the MCP handshake.

### Changed
- **MCP server instructions & tool descriptions**: Added usage timing guidance to `Server` instructions and all 6 MCP tool descriptions (e.g. calling `get_adrs_for_files` before editing files and `query_blast_radius` before changing/deprecating decisions) with `inputSchema`s unchanged.
- **Runtime dependency slimming**: Moved 11 bundled UI/unused packages (`@xyflow/react`, `clsx`, `framer-motion`, `html-to-image`, `lucide-react`, `ora`, `prompts`, `react-dom`, `reactflow`, `tailwind-merge`, `zustand`) from `dependencies` to `devDependencies`, reducing `--omit=dev` install size from 94.71 MB (277 packages) to 33.27 MB (188 packages).

## [3.0.0] - 2026-11-30

### Breaking Changes
- **Lint exit codes (`broken-supersedes` default severity)**: `DEFAULT_LINT_RULES['broken-supersedes'].severity` changed from `'error'` to `'warn'`, so `ndag lint` exits `0` instead of `1` when `broken-supersedes` is the only finding. *Migration:* Set `"rules": { "broken-supersedes": { "enabled": true, "severity": "error" } }` in `.nirnayrc.json` to restore failing exit codes.
- **Succession edges excluded from blast radius and risk**: `supersedes` and `superseded-by` are now tracked as `succession` edges rather than `hard` dependencies, so `getBlastRadius()`, `getDirectDependents()`, and risk scores no longer traverse them (exposed instead via `supersedes` / `supersededBy` fields and `getSupersedes()` / `getSupersededBy()`). *Migration:* Read `supersedes` / `supersededBy` for succession links, or use `depends_on` for hard dependencies.
- **`EdgeKind` and `StatusSource` type widening**: `EdgeKind` is now `'hard' | 'succession' | 'soft'` (was `'hard' | 'soft'`), and `StatusSource` is now `'frontmatter' | 'section' | 'line' | 'kep-yaml' | 'explicit' | 'default'` (was `'explicit' | 'default'`). *Migration:* Update exhaustive TypeScript switches/checks on `EdgeKind` and `StatusSource` to handle the new variants.
- **Default template exclusions**: `loadDecisionFileInputs` (used across CLI, MCP, `report`, and `serve`) now excludes `**/template*`, `**/_template*`, and `**/*.template.md` by default. *Migration:* Specify `"include"` globs in `.nirnayrc.json` to re-include template files if needed.
- **`orphan` lint rule**: Decisions connected only by `succession` edges (`supersedes` / `supersededBy`) are no longer flagged as `orphan`. *Migration:* No action needed unless you relied on succession-only nodes appearing in `orphan` findings.

### Added
- **Decision discovery & `.nirnayrc.json` globs**: Added `include` and `exclude` glob support in `.nirnayrc.json` with default template exclusions (`**/template*`, `**/_template*`, `**/*.template.md`), unified across CLI, MCP server, PR reports, and `ndag serve`; exported `decisionLoader` helpers and types from `src/index.ts`.
- **KEP `kep.yaml` support**: Parsed sibling `kep.yaml` metadata (`title`, `status`, `replaces`, `superseded-by`, `see-also`) alongside KEP `README.md` files, with flow-collection normalization / line fallback for `deficient indentation` (counted in `LintResult.kepYamlParseFailures`) and separate `non-kep-value` classification.
- **Multi-format title & status extraction**: Extracted `status` from YAML frontmatter, `## Status` sections, metadata lines, and `kep.yaml`, and `title` with precedence plus `titleSource` / `statusSource` tracking; parsed prose succession (`Superseded by`, `Supersedes`, `Replaced by`).
- **Succession edges & output fields**: Added `getSupersedes()`, `getSupersededBy()`, and `getSuccessionEdgeCount()` to `DAGEngine`, and surfaced `supersedes` / `supersededBy` in `ndag blast` (human & `--json`), `ndag why`, `query_blast_radius` MCP tool, `LintFinding`, `GoverningDecision`, and PR reports.
- **Granular link classifications**: Added `not-a-file-link`, `unresolvable-prose`, and `non-kep-value` to `LinkClassification` and excluded them from unresolved link and `broken-supersedes` counts.

### Changed
- **EdgeKind & succession semantics (breaking)**: `EdgeKind` is now `'hard' | 'succession' | 'soft'` (previously `'hard' | 'soft'`). `supersedes` and `superseded-by` are tracked as `succession` edges rather than `hard` dependency edges; `getBlastRadius()` and `getDirectDependents()` traverse `depends_on` (and optional `soft`) edges only, while succession cycles still fail `ndag validate`.
- **`broken-supersedes` default severity (breaking)**: Changed `DEFAULT_LINT_RULES['broken-supersedes'].severity` from `'error'` to `'warn'`, so `ndag lint` exits `0` instead of `1` when `broken-supersedes` is the only finding (unless overridden in `.nirnayrc.json`).
- **`marked` lexer link extraction**: Replaced regex-based body link extraction with `marked.lexer()`, skipping code blocks, inline code, and HTML while resolving reference-style Markdown links.
- **`orphan` rule**: Decisions connected by `succession` edges (`supersedes` / `supersededBy`) are no longer reported as orphans.

### Fixed
- Sanitized `kep.yaml` placeholders and wrapped URLs, resolved alias-token body links and double-paren URLs, and recovered from `kep.yaml` flow-collection parse errors with single-line warnings.
- Updated corpus benchmark runner, `docs/FINDINGS.md`, `results/corpus-results.json`, `results/evidence.json`, and `README.md`.

## [2.0.1] - 2026-11-28

### Fixed
- Read CLI `--version` dynamically from `package.json` instead of hardcoding `0.1.0`.
- Detect repository root (`.git` or `.nirnayrc.json`) from the ADR directory for `ndag lint` and `ndag why`, add `--root <path>` override, and skip `affects-no-match` / `deprecated-governs-code` with an info notice when no root is found.
- Normalize `package.json` `bin` paths and `repository.url` (`git+https://...`) to eliminate `npm publish` warnings, and remove unused `bin/ndag.js`.
- Strengthened CI tarball install smoke test to verify `node_modules/.bin/ndag`, `--version`, and out-of-repo `lint`/`why` execution.

## [2.0.0] - 2026-11-28

### Phase 4 — `affects` Glob Matching & `ndag why`
- Parsed and validated `affects` frontmatter globs in `adrParser`.
- Added `affects` glob matching and governing decision resolution (`getDecisionsForFiles`).
- Added `ndag why` CLI command to inspect governing decisions, ancestors, and deprecated flags for a file.
- Added `affects-no-match` and `deprecated-governs-code` linter rules.
- Added `get_adrs_for_files` MCP tool with path traversal protection (including Windows traversal rejection).
- Added "Decisions governing changed files" section to PR blast radius reports.

### Phase 3 — Risk Model v2 & ADR Linter
- Implemented graph-based Risk Model v2 using Brandes centrality and documented it in `docs/RISK_MODEL.md`.
- Added ADR lint rules engine, `.nirnayrc.json` config support, and `ndag lint` CLI command.
- Added `fast-check` property-based tests for DAG invariants and Risk Model v2.
- Integrated Risk Model v2 and lint results into CLI, MCP server, PR report, and README.
- Fixed `getDirectDependents` to exclude self-loops to match `getBlastRadius`.

### Phase 2c.1 — Link Resolution & Classification
- Unified fallback ID derivation and duplicate-ID disambiguation.
- Resolved relative markdown links by file path and classified links (including outside-scope targets against the git tree and ambiguous bare-ID aliases).

### Phase 2b — Edge Kinds
- Separated hard dependencies from soft references (`depends_on` / `supersedes` vs markdown body references) across the DAG engine, CLI (`ndag validate --strict-refs`, `ndag blast --include-soft`), and PR reports.

### Phase 2a — Corpus Benchmarking
- Added corpus runner and benchmark across 7 repositories, pinning corpus SHAs, splitting timing, and reporting extraction quality in `docs/FINDINGS.md` and `results/evidence.json`.
- Detected and reported duplicate ADR IDs in `DAGEngine` and `ndag validate`.

### Phase 1a–1c — Cleanup, Correctness & Packaging
- Extracted pure cycle path detection and handled PR report generation gracefully outside git repositories.
- Built core DAG engine, ADR parser, CLI (`ndag`), MCP server (`stdio`), PR blast radius reporter, and `ndag serve` local visualizer.
