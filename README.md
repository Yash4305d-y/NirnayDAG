# NirnayDAG

Turns Markdown Architecture Decision Records (ADRs) into a dependency graph so you can detect cycles, compute blast radius, lint rules, map decisions to files, and expose architecture context over MCP.

[![npm version](https://img.shields.io/npm/v/nirnay-dag)](https://www.npmjs.com/package/nirnay-dag)
[![CI](https://github.com/Yash4305d-y/NirnayDAG/actions/workflows/ci.yml/badge.svg)](https://github.com/Yash4305d-y/NirnayDAG/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

Try it now against your own ADR folder (or clone this repo to try the built-in `./docs/adr` and `./sample-adrs` examples, which are not bundled in the npm package):

```bash
# Against your own ADR directory:
npx nirnay-dag validate ./path/to/your-adrs

# Or clone this repository to run on the included ADRs:
git clone https://github.com/Yash4305d-y/NirnayDAG.git && cd NirnayDAG
npx nirnay-dag validate ./docs/adr
npx nirnay-dag blast ADR-0001 ./docs/adr
npx nirnay-dag serve ./docs/adr --open
```

## Why

Architecture Decision Records are usually plain Markdown documents, not queryable data. Because dependencies live in prose or unvalidated headers, teams cannot reliably ask "what breaks if we change this decision?" or "which decisions govern this file?" before editing code or reviewing a pull request. NirnayDAG parses Markdown ADRs into a Directed Acyclic Graph (DAG) so those checks run locally, in CI, and inside AI coding assistants.

## Features

> **Examples folder:** [./sample-adrs](./sample-adrs) contains 6 sample ADRs, including `0006-cycle-test-case.md` to demonstrate cycle detection (`ADR-0004 -> ADR-0006 -> ADR-0004`) and `0005-legacy-auth-system.md` as an orphan decision.

### `validate` — Check for cycles, missing dependencies, and duplicate IDs

```bash
npx nirnay-dag validate ./docs/adr
```

```text
✅ Architecture DAG validated successfully.
   - Total ADRs: 3
   - Root Decisions: 1
   - Zero Cycles: Verified
```

Pass `--strict-refs --strict` to fail on soft mutual references between body links.

### `blast` — Measure downstream impact and risk score

```bash
npx nirnay-dag blast ADR-0001 ./docs/adr
```

```text
ADR ID                    │ ADR-0001
Direct Dependents         │ 2
Also Referenced By (soft) │ 0
Supersedes                │ None
Superseded By             │ None
Cascade Count             │ 2
Max Depth                 │ 1
Affected Systems          │ untagged (2)
Risk Score                │ 66.5/100 (High)

Cascading Impacts:
 - ADR-0002
 - ADR-0003
```

Pass `--include-soft` to include body-link references in the traversal. The 0–100 risk score is a documented topological heuristic computed from hard edges only; see [docs/RISK_MODEL.md](docs/RISK_MODEL.md).

### `lint` — Enforce architecture lifecycle rules

```bash
npx nirnay-dag lint ./sample-adrs
```

```text
Severity │ Rule   │ Files                      │ Message
info     │ orphan │ 0005-legacy-auth-system.md │ Decision ADR-0005 has no incoming or outgoing edges (orphan).

Summary: 0 error(s), 0 warning(s), 1 info(s)
```

Built-in rules: `accepted-depends-on-deprecated`, `superseded-without-successor`, `broken-supersedes`, `orphan`, `affects-no-match`, and `deprecated-governs-code`.

### `why` — Map repo files to governing ADRs

```bash
npx nirnay-dag why src/core/dagEngine.ts ./docs/adr
```

```text
src/core/dagEngine.ts
  ADR-0001 — Choose Kahn's Topological Sort and Dagre for Graph Engine [accepted] (glob: src/core/dagEngine.ts)
```

### `serve` — Interactive web graph UI

```bash
npx nirnay-dag serve ./docs/adr --open
```

```text
🚀 NirnayDAG server running at http://127.0.0.1:5173
📁 Serving ADRs from: <repo>/docs/adr
```

Binds to `127.0.0.1` (loopback only) and serves a React Flow + Dagre graph canvas.

### `report` — Generate a PR Markdown summary

```bash
npx nirnay-dag report ./docs/adr
```

```text
Successfully wrote PR blast radius summary to <repo>/nirnay-pr-summary.md
```

Writes `nirnay-pr-summary.md` with DAG status, per-ADR risk table, downstream dependents, `affects` matches, and lint results.

### MCP server — Query architecture from AI assistants

Add to your Antigravity, Claude Desktop, or Cursor MCP configuration:

```json
{
  "mcpServers": {
    "nirnay-dag": {
      "command": "npx",
      "args": ["-y", "nirnay-dag", "mcp"],
      "env": {
        "ADR_DIR": "./docs/adr"
      }
    }
  }
}
```

Exposes 6 stdio tools: `list_adrs`, `get_adr_context`, `query_blast_radius`, `validate_architecture`, `lint_architecture`, and `get_adrs_for_files`. See [docs/ANTIGRAVITY_SETUP.md](docs/ANTIGRAVITY_SETUP.md) for workspace setup.

## Frontmatter Reference & Formats

NirnayDAG parses Markdown files (`*.md`, `*.mdx`) across MADR, Nygard, RFC, and KEP Markdown directory layouts (`README.md` / `index.md` derive fallback IDs from their parent directory).

```markdown
---
id: ADR-0002
title: Event-Driven Message Broker
status: accepted        # proposed | accepted | deprecated | superseded
depends_on:
  - ADR-0001
supersedes: []
tags:
  - messaging
affects:
  - "src/events/**"
---
```

**Honest limits:**
- Sibling `kep.yaml` files are parsed alongside KEP `README.md` files (with flow-collection normalization / line fallback for `deficient indentation`; 2 files in `kubernetes/enhancements` trigger a single-line warning and recover via fallback).
- Hard dependency edges require `depends_on` in YAML frontmatter. Succession edges come from `supersedes` / `superseded-by` frontmatter, `Superseded by` / `Supersedes` / `Replaced by` status prose, or KEP `replaces` / `superseded-by`. Body Markdown links (extracted via `marked`), `[ADR-XXX]` tokens, and KEP `see-also` are tracked as **soft** references.
- `.nirnayrc.json` supports `rules` overrides (enable/disable and `error`/`warn`/`info` severity) as well as `include` and `exclude` globs.

## Tested on Real Repositories

Evaluated against 7 pinned open-source repositories (1,565 files found; 1,538 decision nodes after excluding 27 template/index files); exact figures from [results/corpus-results.json](results/corpus-results.json) and [docs/FINDINGS.md](docs/FINDINGS.md):

| Repository | Decision Nodes | Status Found % | Title Found % |
| :--- | :---: | :---: | :---: |
| `backstage/backstage` | 15 | 0% | 100% |
| `adr/madr` | 19 | 10.5% | 100% |
| `rust-lang/rfcs` | 645 | 0% | 75.3% |
| `kubernetes/enhancements` | 701 | 97.3% | 98.7% |
| `cosmos/cosmos-sdk` | 62 | 95.2% | 100% |
| `JabRef/jabref` | 86 | 9.3% | 100% |
| `alphagov/govuk-design-system-architecture` | 10 | 100% | 100% |

What the benchmark found:
- **Duplicate ID collisions:** 2 files collided before relative-path disambiguation.
- **Link classification:** Across 1,538 decision nodes, NirnayDAG found 297 resolved links, 14 non-decision links, 17 outside-scope links, and 98 unresolved link targets (targets absent from the shallow/pinned git tree at the evaluated commit, with 2 unresolvable prose references and 1 non-KEP `replaces` value reported separately). Switching from regex link extraction to `marked.lexer()` extracted reference-style links (`[text][ref]`) while skipping code blocks/inline code: total soft edges increased `423 -> 438` (`rust-lang/rfcs` `8 -> 20`, `kubernetes/enhancements` `345 -> 349`, `adr/madr` `3 -> 2`), and `kubernetes/enhancements` unresolved link targets increased `88 -> 90` from newly extracted reference-style links whose targets are absent in the pinned shallow tree.
- **Zero `depends_on` edges:** All 7 repositories had `0` hard `depends_on` edges, `12` succession edges, and `438` soft edges, leaving 1,104 of 1,538 nodes isolated.

## How It Works

```mermaid
flowchart LR
  Files["Markdown ADRs"] --> Parser["ADR Parser (YAML + Body Links)"]
  Parser --> Engine["Graph Engine (Kahn's + Closure)"]
  Engine --> Rules["Lint Rules, Risk v2 & Affects"]
  Rules --> Interfaces["CLI / Web UI / PR Report / MCP"]
```

Architecture decisions for NirnayDAG itself live in [docs/adr/](docs/adr/):
- [0001-dag-graph-engine.md](docs/adr/0001-dag-graph-engine.md)
- [0002-mcp-assistant-protocol.md](docs/adr/0002-mcp-assistant-protocol.md)
- [0003-hybrid-ingestion-strategy.md](docs/adr/0003-hybrid-ingestion-strategy.md)

## Development

```bash
git clone https://github.com/Yash4305d-y/NirnayDAG.git
cd NirnayDAG
npm ci
npm run check
```

`npm run check` runs TypeScript type-checking, Oxlint, Vite + tsup builds, and Vitest. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).
