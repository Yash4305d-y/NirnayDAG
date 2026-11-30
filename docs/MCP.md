# NirnayDAG MCP Server Reference

NirnayDAG exposes a stdio Model Context Protocol (MCP) server (`nirnay-dag mcp` / `ndag mcp`) that resolves your ADR directory via CLI arg, `ADR_DIR`, `CLAUDE_PROJECT_DIR`, or standard directories under `cwd`.

For client setup instructions, see [AGENTS.md](AGENTS.md).

---

## Tools

### `list_adrs`

List Architecture Decision Records (ADRs). Use when orienting yourself in a repository or discovering existing decisions by status or tag.

- **Inputs**:
  - `status` (`string`, optional) — Filter by status (e.g. `accepted`, `proposed`)
  - `tag` (`string`, optional) — Filter by tag
- **Output** (JSON array):
  ```json
  [
    {
      "id": "ADR-0001",
      "title": "Use PostgreSQL as the Primary Database",
      "status": "accepted",
      "tags": ["database"]
    }
  ]
  ```

---

### `get_adr_context`

Get full Markdown details including Context, Decision, Consequences, and Deciders.

- **Inputs**:
  - `id` (`string`, required) — ADR ID (e.g. `ADR-0001`)
- **Output** (JSON object):
  ```json
  {
    "id": "ADR-0001",
    "title": "...",
    "status": "accepted",
    "date": "2026-01-10",
    "tags": [],
    "deciders": [],
    "context": "...",
    "decision": "...",
    "consequences": { "positive": [], "negative": [] }
  }
  ```

---

### `query_blast_radius`

Query downstream cascading dependencies for an ADR before changing or deprecating a decision.

- **Inputs**:
  - `id` (`string`, required) — ADR ID
  - `includeSoft` (`boolean`, optional) — Include soft body references in blast radius
- **Output** (JSON object):
  ```json
  {
    "directDependents": ["ADR-0002"],
    "alsoReferencedBy": [],
    "supersedes": [],
    "supersededBy": [],
    "totalCascadingDownstream": ["ADR-0002", "ADR-0003"],
    "maxDepth": 2,
    "affectedSystems": { "untagged": ["ADR-0002", "ADR-0003"] },
    "riskModelVersion": "v2",
    "architectureRiskScore": 49,
    "riskLevel": "Medium",
    "riskBreakdown": { "...": "..." }
  }
  ```

---

### `validate_architecture`

Validate the DAG for cycles and retrieve topological order.

- **Inputs**: `{}` (none)
- **Output** (JSON object):
  ```json
  {
    "hasCycles": false,
    "cyclePath": [],
    "missingDependencies": [],
    "mutualReferences": [],
    "rootDecisions": ["ADR-0001"],
    "topologicalOrder": ["ADR-0001", "ADR-0002"]
  }
  ```

---

### `lint_architecture`

Run ADR lint rules (`accepted-depends-on-deprecated`, `superseded-without-successor`, `broken-supersedes`, `orphan`, `affects-no-match`, `deprecated-governs-code`).

- **Inputs**: `{}` (none)
- **Output**: Same JSON object shape as `ndag lint --json` (see [CLI.md](CLI.md#lint-options-dir)).

---

### `get_adrs_for_files`

Get architectural decisions (and their upstream hard-dependency ancestors) governing the given repo-relative file paths.

- **Inputs**:
  - `paths` (`string[]`, required) — Repo-relative file paths (rejects absolute paths, `..` traversal segments, null bytes, and symlinks)
- **Output** (JSON object):
  ```json
  {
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
            "ancestors": []
          }
        ]
      }
    ]
  }
  ```
