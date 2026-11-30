# Shop API — NirnayDAG Example

A minimal, zero-dependency TypeScript project demonstrating **decision-to-code linking** (`affects` globs), **dependency DAG validation**, **architecture linting**, and **AI agent MCP queries** with NirnayDAG.

## Architecture Overview

`docs/adr/` contains 6 frontmatter ADRs:

| ADR | Title | Status | Links & Code Scope |
| --- | --- | --- | --- |
| `ADR-0001` | Use PostgreSQL as the Primary Database | `accepted` | `tags: [database]` |
| `ADR-0002` | Event-Driven Order Processing | `accepted` | `depends_on: [ADR-0001]`, `affects: ["src/orders/**"]` |
| `ADR-0003` | Retry Failed Payments with Exponential Backoff | `accepted` | `depends_on: [ADR-0002]`, `affects: ["src/payments/**"]` |
| `ADR-0004` | Cache the Product Catalog in Redis | `accepted` | `depends_on: [ADR-0001]`, `affects: ["src/catalog/**"]` |
| `ADR-0005` | Store Sessions in MongoDB | `deprecated` | `superseded_by: [ADR-0006]`, `affects: ["src/legacy-sessions/**"]` |
| `ADR-0006` | Store Sessions in PostgreSQL | `accepted` | `depends_on: [ADR-0001]`, `supersedes: [ADR-0005]`, `affects: ["src/sessions/**"]` |

## CLI Commands

Run these from `examples/shop-api/` (or pass `docs/adr` from the repo root):

```bash
# Validate the ADR dependency graph (no cycles, no broken links)
npx nirnay-dag validate

# Lint ADR health and code-to-decision links
npx nirnay-dag lint

# Find which decisions govern a specific source file
npx nirnay-dag why src/payments/retry.ts

# Compute the downstream blast radius of changing ADR-0001
npx nirnay-dag blast ADR-0001
```

### Sample Outputs

`validate`:

```text
✅ Architecture DAG validated successfully.
   - Total ADRs: 6
   - Root Decisions: 2
   - Zero Cycles: Verified
```

`lint`:

```text
┌──────────┬──────────────────────┬──────────────────┬─────────────────────────────────────────────┐
│ Severity │ Rule                 │ Files            │ Message                                     │
├──────────┼──────────────────────┼──────────────────┼─────────────────────────────────────────────┤
│ warn     │ deprecated-governs-… │ 0005-store-sess… │ Deprecated decision ADR-0005 still governs  │
│          │                      │                  │ existing files via affects.                 │
└──────────┴──────────────────────┴──────────────────┴─────────────────────────────────────────────┘

Summary: 0 error(s), 1 warning(s), 0 info(s)
```

`why src/payments/retry.ts`:

```text
src/payments/retry.ts
  ADR-0003 — Retry Failed Payments with Exponential Backoff [accepted] (glob: src/payments/**)
    Upstream constraints: ADR-0002 (accepted), ADR-0001 (accepted)
```

`blast ADR-0001`:

```text
Cascading Impacts:
 - ADR-0002
 - ADR-0004
 - ADR-0006
 - ADR-0003
```

## Prompts to Try with an AI Agent

Configure your AI coding assistant with `npx nirnay-dag init` inside `examples/shop-api/`, then try these prompts:

### 1. Check constraints before editing a file
> "I want to refactor `src/payments/retry.ts` to remove exponential backoff and throw immediately on error. Check our architectural decisions first and tell me if that's allowed."

**Expected MCP tool calls:**
1. `get_adrs_for_files` with `{ "paths": ["src/payments/retry.ts"] }` — returns `ADR-0003` plus upstream ancestors `ADR-0002` and `ADR-0001`.
2. `get_adr_context` with `{ "id": "ADR-0003" }` — reads the full decision and consequences explaining why exponential backoff and idempotency are required.

### 2. Assess blast radius before changing core infrastructure
> "We're considering migrating away from PostgreSQL (`ADR-0001`). What is the blast radius across our decisions and codebase?"

**Expected MCP tool calls:**
1. `query_blast_radius` with `{ "id": "ADR-0001" }` — reports 3 direct dependents (`ADR-0002`, `ADR-0004`, `ADR-0006`) and 4 cascading impacts (`ADR-0002`, `ADR-0004`, `ADR-0006`, `ADR-0003`).
2. `get_adr_context` for impacted ADRs (e.g. `ADR-0002`, `ADR-0004`, `ADR-0006`) to summarize affected subsystems.

### 3. Audit ADR health and find deprecated code
> "Audit the Shop API architecture for any stale or deprecated decisions that still govern active source files."

**Expected MCP tool calls:**
1. `validate_architecture` — confirms the 6-ADR DAG has zero cycles.
2. `lint_architecture` — surfaces the `deprecated-governs-code` warning on `ADR-0005` (`src/legacy-sessions/**`).
3. `get_adr_context` with `{ "id": "ADR-0005" }` and/or `{ "id": "ADR-0006" }` — confirms `ADR-0005` is superseded by `ADR-0006`.
