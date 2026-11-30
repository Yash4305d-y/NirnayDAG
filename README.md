# NirnayDAG

An Architecture Decision Record (ADR) is a short Markdown note explaining an important technical choice your team made, like picking a database or messaging pattern. NirnayDAG turns those Markdown files into a dependency graph so you can catch circular dependencies, see what breaks before changing a decision, lint lifecycle rules, map decisions to code files, and query architecture context over MCP.

[![npm version](https://img.shields.io/npm/v/nirnay-dag)](https://www.npmjs.com/package/nirnay-dag)
[![CI](https://github.com/Yash4305d-y/NirnayDAG/actions/workflows/ci.yml/badge.svg)](https://github.com/Yash4305d-y/NirnayDAG/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

![NirnayDAG CLI Demo](https://raw.githubusercontent.com/Yash4305d-y/NirnayDAG/main/docs/hero.gif)

```markdown
<!-- adrs/0001-use-postgresql.md -->
---
id: ADR-0001
title: Use PostgreSQL
status: accepted
---
```

```markdown
<!-- adrs/0002-add-reporting-service.md -->
---
id: ADR-0002
title: Add reporting service
status: accepted
depends_on:
  - ADR-0001
---
```

```text
$ npx nirnay-dag blast ADR-0001 ./adrs
Direct Dependents: 1 | Cascade Count: 1 | Risk Score: 66.5/100 (High)
Cascading Impacts:
 - ADR-0002
```

## Try It in 60 Seconds

Requires **Node.js 20+**. Create an `adrs/` folder with the two Markdown files above, then validate the graph and check blast radius:

```bash
npx nirnay-dag validate ./adrs
npx nirnay-dag blast ADR-0001 ./adrs
```

```text
✅ Architecture DAG validated successfully.
   - Total ADRs: 2
   - Root Decisions: 1
   - Zero Cycles: Verified
```

Install globally if you want the short `ndag` command: `npm i -g nirnay-dag`.

## Core Concepts

- **Hard edge:** A machine-readable `depends_on` link in YAML frontmatter that represents a direct architectural dependency.
- **Succession edge:** A `supersedes`, `superseded-by`, KEP `replaces`, or `Superseded by` status link tracking which decision replaced another.
- **Soft edge:** A Markdown body link, bare `[ADR-XXX]` mention, or KEP `see-also` reference that shows prose context without creating a hard dependency.
- **Blast radius:** The set of downstream decisions that transitively depend on a given decision via hard edges (or soft edges with `--include-soft`).
- **Orphan:** A decision with no incoming or outgoing hard, succession, or soft edges.
- **Risk score:** A 0–100 topological score combining direct dependents, cascade fraction, depth, and betweenness centrality ([docs/RISK_MODEL.md](docs/RISK_MODEL.md)). The score is relative to graph size, so even a 2- or 3-decision graph can score `High`.

## Commands & Examples

Built-in examples live in [./docs/adr](./docs/adr), [./sample-adrs](./sample-adrs), and [./examples/lint-demo](./examples/lint-demo). In a fresh clone of this repository, build first (`npm ci && npm run build`) and run `node dist/cli.js ...` (or `npx nirnay-dag ...` once built).

### `validate` — Catch cycles and duplicate IDs

```bash
node dist/cli.js validate ./sample-adrs
```

```text
❌ Architecture DAG validation failed.
   Circular Dependency Detected!
   Cycle Path: ADR-0004 -> ADR-0006 -> ADR-0004
```

Exits with code `1` on cycles or duplicate IDs. Pass `--strict-refs --strict` to also fail on mutual soft references.

### `lint` — Enforce architecture lifecycle rules

```bash
node dist/cli.js lint ./examples/lint-demo
```

```text
Severity │ Rule                           │ Files                                │ Message
error    │ accepted-depends-on-deprecated │ 0002-api-layer.md, 0001-legacy-db.md │ Accepted decision ADR-0002 has a hard dependency on deprecated decision ADR-0001.

Summary: 1 error(s), 0 warning(s), 0 info(s)
```

Exits with code `1` when any rule has severity `error`. Built-in rules: `accepted-depends-on-deprecated`, `superseded-without-successor`, `broken-supersedes`, `orphan`, `affects-no-match`, and `deprecated-governs-code`.

### `why`, `serve`, and `report`

- `ndag why <file> [dir]` — Maps a source file to governing ADRs via `affects` globs:
  ```bash
  node dist/cli.js why src/core/dagEngine.ts ./docs/adr
  # ADR-0001 — Choose Kahn's Topological Sort and Dagre for Graph Engine [accepted] (glob: src/core/dagEngine.ts)
  ```
- `ndag serve [dir] --open` — Starts an interactive React Flow + Dagre graph UI on `http://127.0.0.1:5173` (loopback only).
- `ndag report [dir]` — Writes `nirnay-pr-summary.md` with DAG status, per-ADR risk, downstream dependents, `affects` matches, and lint results.

### MCP server — Query architecture from AI assistants

```json
{
  "mcpServers": {
    "nirnay-dag": {
      "command": "npx",
      "args": ["-y", "nirnay-dag", "mcp"],
      "env": {
        "ADR_DIR": "/abs/path/to/your-repo/docs/adr"
      }
    }
  }
}
```

Use an absolute path for `ADR_DIR`—relative paths resolve against the MCP client's working directory and are unreliable. Exposes 6 stdio tools: `list_adrs`, `get_adr_context`, `query_blast_radius`, `validate_architecture`, `lint_architecture`, and `get_adrs_for_files`. See [docs/ANTIGRAVITY_SETUP.md](docs/ANTIGRAVITY_SETUP.md).

## Use It in CI

Add a minimal GitHub Actions step to fail pull requests when a circular dependency or duplicate ADR ID is introduced:

```yaml
name: ADR Check
on: [pull_request]
jobs:
  validate-adrs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx nirnay-dag validate ./docs/adr
```

## Tested on Real Repositories

We ran NirnayDAG across 7 pinned open-source repositories ([results/corpus-results.json](results/corpus-results.json), [docs/FINDINGS.md](docs/FINDINGS.md)):

- **Scale & coverage:** 1,565 Markdown files found, **1,538** decision nodes after excluding 27 template/index files (`450` active edges, `1,104` isolated nodes).
- **Zero machine-readable dependencies:** None of the 7 repositories declared `depends_on` edges (`0` hard dependency edges, `12` succession edges, `438` soft body/KEP references).
- **Real parser bugs caught:** Benchmarking surfaced duplicate `README.md` IDs overwriting each other in KEP directories and regex-extracted prose/code-block links that only looked like dependencies—both now fixed and tested.

## Honest Limits

- Hard dependency edges require `depends_on` in YAML frontmatter (no NLP inference from prose).
- Sibling `kep.yaml` files are parsed alongside KEP `README.md` files; 2 `kep.yaml` files in `kubernetes/enhancements` with column-0 flow-sequence closing brackets trigger a single-line warning and recover via line fallback.
- `.nirnayrc.json` supports `rules` overrides (`enabled`, `severity`) plus `include` and `exclude` globs (templates like `**/template*` are excluded by default).

## Development

```bash
git clone https://github.com/Yash4305d-y/NirnayDAG.git
cd NirnayDAG
npm ci
npm run check
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [LICENSE](LICENSE) (MIT).
