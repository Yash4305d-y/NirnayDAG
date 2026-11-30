# NirnayDAG Configuration & Frontmatter Reference

## ADR YAML Frontmatter

Supported fields in ADR Markdown frontmatter (`src/core/types.ts`):

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique decision identifier (e.g. `ADR-0001`) |
| `title` | `string` | Short decision title |
| `status` | `proposed \| accepted \| deprecated \| superseded \| rejected` | Lifecycle status |
| `date` | `string` | Decision date (e.g. `2026-01-10`) |
| `deciders` | `string[]` | Authors or decision owners |
| `tags` | `string[]` | System/domain tags used in `blast` affected-systems grouping |
| `depends_on` | `string[]` | Hard architectural dependencies (creates directed DAG edges) |
| `supersedes` | `string[]` | Decision IDs replaced by this ADR (succession edges) |
| `superseded_by` | `string[]` | Decision IDs that replace this ADR (`superseded-by` also supported) |
| `conflicts_with` | `string[]` | Conflicting ADR IDs |
| `affects` | `string[]` | Repo-relative glob patterns mapping code files to this ADR |

Example:
```markdown
---
id: ADR-0003
title: Retry Failed Payments with Exponential Backoff
status: accepted
date: 2026-01-20
depends_on:
  - ADR-0002
affects:
  - src/payments/**
---
```

---

## `.nirnayrc.json`

NirnayDAG looks for `.nirnayrc.json` in the ADR directory, its parent directory, the detected repo root, and `process.cwd()`.

| Key | Type | Default / Notes |
| --- | --- | --- |
| `version` | `string` | Optional config version |
| `adrsDir` | `string` | Optional ADR directory path |
| `include` | `string[]` | Defaults to `["**/*.{md,mdx}"]` |
| `exclude` | `string[]` | Defaults to `["**/template*", "**/_template*", "**/*.template.md"]` |
| `rules` | `object` | Per-rule overrides (`boolean`, `"off"`, `"error" \| "warn" \| "info"`, or `{ enabled, severity }`) |

### Built-in Lint Rules & Defaults

| Rule ID | Default Enabled | Default Severity |
| --- | --- | --- |
| `accepted-depends-on-deprecated` | `true` | `error` |
| `superseded-without-successor` | `true` | `warn` |
| `broken-supersedes` | `true` | `warn` |
| `orphan` | `true` | `info` |
| `affects-no-match` | `true` | `warn` |
| `deprecated-governs-code` | `true` | `warn` |

Example `.nirnayrc.json`:
```json
{
  "include": ["**/*.{md,mdx}"],
  "exclude": ["**/template*", "**/_template*"],
  "rules": {
    "orphan": "off",
    "deprecated-governs-code": { "enabled": true, "severity": "error" }
  }
}
```
