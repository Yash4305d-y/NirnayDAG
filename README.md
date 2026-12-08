# NirnayDAG

Turn Markdown Architecture Decision Records (ADRs) into a dependency graph so you can catch circular dependencies, measure blast radius before changing a decision, enforce lifecycle rules, and give AI coding agents architecture context over MCP.

[![npm version](https://img.shields.io/npm/v/nirnay-dag)](https://www.npmjs.com/package/nirnay-dag)
[![CI](https://github.com/Yash4305d-y/NirnayDAG/actions/workflows/ci.yml/badge.svg)](https://github.com/Yash4305d-y/NirnayDAG/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**[NirnayDAG Website & Agent Setup](https://website-fq9qp6slz-yash-b29e.vercel.app/)**

![NirnayDAG CLI Demo](https://raw.githubusercontent.com/Yash4305d-y/NirnayDAG/main/docs/hero.gif)

## Try it in 60 seconds

Requires **Node.js 20+**. Create an `adrs/` folder with two ADR files:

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

Validate the DAG and inspect blast radius:

```bash
npx nirnay-dag validate ./adrs
```

```text
✅ Architecture DAG validated successfully.
   - Total ADRs: 2
   - Root Decisions: 1
   - Zero Cycles: Verified
```

```bash
npx nirnay-dag blast ADR-0001 ./adrs
```

```text
Direct Dependents: 1 | Cascade Count: 1 | Risk Score: 66.5/100 (High)
Cascading Impacts:
 - ADR-0002
```

Install globally for the short `ndag` command: `npm i -g nirnay-dag`.

## Connect your AI agent

Generate the MCP configuration for your repo:

```bash
npx nirnay-dag init --agent <client>
```

Add `--write` to write the config file (`--yes` skips confirmation), then run `npx nirnay-dag doctor` to verify the MCP handshake.

![NirnayDAG MCP in Antigravity](https://raw.githubusercontent.com/Yash4305d-y/NirnayDAG/main/docs/agent-demo.gif)

<details>
<summary>Google Antigravity (tested end-to-end)</summary>

Config path: `~/.gemini/config/mcp_config.json` (on Windows, `init` uses `"command": "cmd"`, `"args": ["/c", "npx", "-y", "nirnay-dag", "mcp"]`):

```json
{
  "mcpServers": {
    "nirnay-dag": {
      "command": "npx",
      "args": ["-y", "nirnay-dag", "mcp"],
      "env": {
        "ADR_DIR": "/absolute/path/to/docs/adr"
      }
    }
  }
}
```

</details>

Other clients (**Claude Code**, **Cursor**, **Claude Desktop**) are documented in [docs/AGENTS.md](docs/AGENTS.md) (*config verified against docs, not tested by the author*).

## Try it on a real project

Run NirnayDAG against `examples/shop-api` (a 6-ADR service with `affects` globs and a deprecated session store):

```bash
npx nirnay-dag why src/payments/retry.ts ./docs/adr
```

```text
src/payments/retry.ts
  ADR-0003 — Retry Failed Payments with Exponential Backoff [accepted] (glob: src/payments/**)
    Upstream constraints: ADR-0002 (accepted), ADR-0001 (accepted)
```

```bash
npx nirnay-dag blast ADR-0001 ./docs/adr
```

```text
Direct Dependents: 3 | Cascade Count: 4 | Max Depth: 2 | Risk Score: 49/100 (Medium)
Cascading Impacts:
 - ADR-0002
 - ADR-0004
 - ADR-0006
 - ADR-0003
```

```bash
npx nirnay-dag lint ./docs/adr
```

```text
warn │ deprecated-governs-code │ 0005-store-sessions-in-mongodb.md │ Deprecated decision ADR-0005 still governs existing files via affects.
Summary: 0 error(s), 1 warning(s), 0 info(s)
```

Then try these prompts in your connected AI agent:
- `"I want to change how payment retries work in src/payments/retry.ts. Before editing anything, check which architecture decisions govern it and what would be affected"`
- `"What about src/legacy-sessions/?"`

![NirnayDAG Serve UI](https://raw.githubusercontent.com/Yash4305d-y/NirnayDAG/main/docs/ui-demo.gif)

## Reference

- [CLI Reference](docs/CLI.md) — every command, flag, exit code, and `--json` output shape
- [MCP Server Reference](docs/MCP.md) — all 6 stdio tools (`list_adrs`, `get_adr_context`, `query_blast_radius`, `validate_architecture`, `lint_architecture`, `get_adrs_for_files`), inputs, and outputs
- [Configuration & Frontmatter](docs/CONFIG.md) — YAML frontmatter fields, `.nirnayrc.json` schema, and built-in lint rules
- [Agent Setup Guide](docs/AGENTS.md) — setup details, troubleshooting, and rules snippet
- [Risk Model](docs/RISK_MODEL.md) — 0–100 topological risk scoring formula

## Evidence

Tested across 7 pinned open-source repositories ([results/corpus-results.json](results/corpus-results.json), [docs/FINDINGS.md](docs/FINDINGS.md)):
- **1,565** Markdown files scanned (**1,538** decision nodes after excluding 27 template/index files; `450` active edges, `1,104` isolated nodes).
- **Zero** `depends_on` edges declared in the wild (`0` hard edges, `12` succession edges, `438` soft body/KEP references).
- Caught and fixed real parser bugs: duplicate `README.md` IDs in KEP directories and regex-extracted prose/code-block links.

## Honest limits

- Hard dependency edges require `depends_on` in YAML frontmatter (no NLP inference from prose).
- Two `kep.yaml` files in `kubernetes/enhancements` with column-0 flow-sequence brackets emit a single-line warning and recover via line fallback.
- Local web UI (`ndag serve`) binds to `127.0.0.1` only.

## Related projects

- **AdrMcp** — A .NET MCP server focused on authoring and searching ADRs. NirnayDAG focuses on computed analysis over existing ADR graphs (dependency validation, blast radius, topological risk scoring, linting, and file-governance queries).

## Built by Yash

Built by [Yash Vinay Kalyani](https://yashkalyani.vercel.app) · [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [LICENSE](LICENSE) (MIT)
