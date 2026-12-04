# NirnayDAG CLI Reference

Invoke via `npx nirnay-dag <command>` or globally via `ndag <command>` (`npm i -g nirnay-dag`).

Global options:
- `-V, --version` — output the version number
- `-h, --help` — display help for command

---

## `validate [options] [dir]`

Validate the ADR DAG structure (checks for cycles and duplicate IDs).

Options (from `ndag validate --help`):
- `--strict` — fail on warnings (default: `false`)
- `--strict-refs` — turn soft mutual references into warnings (default: `false`)
- `--json` — Outputs raw JSON
- `-d, --dir <path>` — Directory containing ADR markdown files
- `-h, --help` — display help for command

Exit codes:
- `0` — DAG is valid (and no warnings when `--strict` is set)
- `1` — Cycle detected, duplicate ID found, or warning encountered under `--strict`

Real `--json` output (valid graph, `examples/shop-api/docs/adr`):
```json
{
  "valid": true,
  "nodes": 6,
  "mutualReferences": []
}
```

---

## `blast [options] <adrId> [dir]`

Computes and prints the blast radius for an ADR.

Options (from `ndag blast --help`):
- `--json` — Outputs raw JSON
- `--compact` — Prints compact `key: value` lines instead of a table
- `--include-soft` — Include soft body references in blast radius (default: `false`)
- `--depth <number>` — *(Deprecated, ignored)* Previously documented as limiting traversal depth; full blast radius is always computed
- `-d, --dir <path>` — Directory containing ADR markdown files
- `-h, --help` — display help for command

Exit codes: `0` on success, `1` if the ADR directory or ID cannot be resolved.

Real `--json` output (`blast ADR-0001 ./docs/adr --json` in `examples/shop-api`):
```json
{
  "adrId": "ADR-0001",
  "directDependents": 3,
  "cascadeCount": 4,
  "alsoReferencedBy": [],
  "supersedes": [],
  "supersededBy": [],
  "depth": 2,
  "affectedSystems": {
    "untagged": [
      "ADR-0002",
      "ADR-0004",
      "ADR-0006",
      "ADR-0003"
    ]
  },
  "affectedSystemsCount": 1,
  "riskModelVersion": "v2",
  "riskScore": 49,
  "riskLevel": "Medium",
  "riskBreakdown": {
    "directDependentsCount": 3,
    "directDependentsWeight": 0.3,
    "directDependentsScore": 18,
    "cascadeCount": 4,
    "cascadeWeight": 0.35,
    "cascadeScore": 28,
    "depth": 2,
    "rawScore": 49,
    "totalNodes": 6,
    "directDependentsNormalized": 0.6,
    "cascadeFraction": 0.8,
    "longestDepthNormalized": 0.2,
    "longestDepthScore": 3,
    "betweennessCentrality": 0,
    "betweennessScore": 0,
    "betweennessMode": "exact",
    "weights": {
      "directDependents": 0.3,
      "cascadeFraction": 0.35,
      "longestDepth": 0.15,
      "betweennessCentrality": 0.2
    }
  }
}
```

---

## `lint [options] [dir]`

Run architecture decision lint rules.

Options (from `ndag lint --help`):
- `--json` — Outputs raw JSON
- `-d, --dir <path>` — Directory containing ADR markdown files
- `--root <path>` — Repository root directory override
- `-h, --help` — display help for command

Exit codes:
- `0` — No `error`-severity findings (`hasErrors: false`)
- `1` — One or more `error`-severity findings (`hasErrors: true`)

Real `--json` output (`lint ./docs/adr --json` in `examples/shop-api`):
```json
{
  "findings": [
    {
      "ruleId": "deprecated-governs-code",
      "severity": "warn",
      "message": "Deprecated decision ADR-0005 still governs existing files via affects.",
      "files": [
        "0005-store-sessions-in-mongodb.md"
      ],
      "nodeId": "ADR-0005",
      "supersededBy": [
        "ADR-0006"
      ]
    }
  ],
  "hasErrors": false,
  "summary": {
    "total": 1,
    "errors": 0,
    "warnings": 1,
    "infos": 0,
    "byRule": {
      "accepted-depends-on-deprecated": 0,
      "superseded-without-successor": 0,
      "broken-supersedes": 0,
      "orphan": 0,
      "affects-no-match": 0,
      "deprecated-governs-code": 1
    }
  },
  "appliedConfig": {
    "accepted-depends-on-deprecated": { "enabled": true, "severity": "error" },
    "superseded-without-successor": { "enabled": true, "severity": "warn" },
    "broken-supersedes": { "enabled": true, "severity": "warn" },
    "orphan": { "enabled": true, "severity": "info" },
    "affects-no-match": { "enabled": true, "severity": "warn" },
    "deprecated-governs-code": { "enabled": true, "severity": "warn" }
  },
  "kepYamlParseFailures": 0
}
```

---

## `why [options] <files...>`

Show architectural decisions governing one or more repo-relative files (via `affects` globs and upstream hard dependencies).

Options (from `ndag why --help`):
- `--json` — Outputs raw JSON
- `-d, --dir <path>` — Directory containing ADR markdown files
- `--root <path>` — Repository root directory override
- `-h, --help` — display help for command

Real `--json` output (`why src/payments/retry.ts ./docs/adr --json` in `examples/shop-api`):
```json
{
  "adrDir": "D:\\DEMO\\NirnayDAG\\examples\\shop-api\\docs\\adr",
  "results": [
    {
      "file": "src/payments/retry.ts",
      "decisions": [
        {
          "id": "ADR-0003",
          "title": "Retry Failed Payments with Exponential Backoff",
          "status": "accepted",
          "statusSource": "frontmatter",
          "matchingGlob": "src/payments/**",
          "isDeprecatedOrSuperseded": false,
          "ancestors": [
            {
              "id": "ADR-0002",
              "title": "Event-Driven Order Processing",
              "status": "accepted",
              "statusSource": "frontmatter"
            },
            {
              "id": "ADR-0001",
              "title": "Use PostgreSQL as the Primary Database",
              "status": "accepted",
              "statusSource": "frontmatter"
            }
          ]
        }
      ]
    }
  ]
}
```

---

## `init [options]`

Detect ADR directory and generate MCP config for AI coding agents.

Options (from `ndag init --help`):
- `--agent <agent>` — Target agent (`claude-code|antigravity|cursor|claude-desktop`)
- `-d, --dir <path>` — Directory containing ADR markdown files
- `--write` — Merge and write config to the agent config file (default: `false`)
- `-y, --yes` — Skip confirmation prompt when using `--write` (default: `false`)
- `-h, --help` — display help for command

---

## `doctor [options] [dir]`

Run environment, ADR corpus, DAG integrity, and MCP handshake diagnostics.

Options (from `ndag doctor --help`):
- `-d, --dir <path>` — Directory containing ADR markdown files
- `-h, --help` — display help for command

---

## `serve [options] [dir]`

Spins up the local web UI to visualize the interactive DAG canvas (binds to `127.0.0.1`).

Options (from `ndag serve --help`):
- `-p, --port <port>` — Port to run the server on (default: `"5173"`)
- `--open` — Automatically open browser
- `-d, --dir <path>` — Directory containing ADR markdown files
- `-h, --help` — display help for command

---

## `report [options] [dir]`

Generates `nirnay-pr-summary.md` directly from the terminal for CI workflows.

Options (from `ndag report --help`):
- `-d, --dir <path>` — Directory containing ADR markdown files
- `-h, --help` — display help for command

---

## `interactive|i [options] [dir]`

Launch interactive TUI session.

Options (from `ndag interactive --help`):
- `--json` — Outputs raw JSON instead of TUI
- `-d, --dir <path>` — Directory containing ADR markdown files
- `-h, --help` — display help for command

---

## `mcp [options]`

Starts the stdio MCP server for AI coding agents.

Options (from `ndag mcp --help`):
- `-h, --help` — display help for command
