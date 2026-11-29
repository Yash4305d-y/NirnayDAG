# NirnayDAG Corpus Benchmark Findings (Phase 2A.2 + 2B)

> Benchmark Executed: 2026-11-29T11:29:08.921Z  
> Runner Version: `1.0.0-phase6e`  
> Scope: Hard vs. Soft dependency edge classification and Data-Integrity Fixes across pinned open-source decision-record commits.

---

## 1. Executive Summary

NirnayDAG's parser and DAG engine were run against **7 open-source repositories** pinned to exact commit SHAs across `madr`, `rfc`, `kep`, `adr`, `nygard` formats.

- **Total Decision Files Found:** 1565
- **Parsed OK:** 1538 (100%) — *see definition below*
- **Total Graph Nodes:** 1538 (1538 unique IDs; 2 files with initial ID collisions before disambiguation)
- **Total Active Graph Edges:** 450 (0 dependency, 12 succession, 438 soft) — **no repository in the corpus declares machine-readable `depends_on` dependencies**
- **Total Isolated Nodes:** 1104
- **Unresolved References (Broken Links):** 98 (unvalidated) · **Unresolvable Prose References:** 2 · **Non-KEP `replaces`/`superseded-by` Values:** 1 (excluded from broken links / `broken-supersedes`)
- **`kep.yaml` Parse Failures:** 2 (fields recovered via fallback)
- **Repositories with Hard Cycles:** 0
- **Soft Mutual References:** 36 pair(s) (informational, non-failing)

> **Definition — "Parsed OK":** A non-empty file where `parseADRContent()` did not throw and returned a non-null `ParsedADR` object with a non-empty `frontmatter.id` (whether from frontmatter, filename fallback, or generated ID). **"Parsed OK" measures parser survival, not metadata extraction quality**—which is reported separately in the extraction-quality columns immediately next to it.

### Data Quality

In Phase 2A.1, `kubernetes/enhancements` had 708 markdown files, 689 of which were named `README.md` inside KEP subdirectories. All 689 received the fallback ID `"README"`, and `DAGEngine`'s `Map` silently overwrote colliding entries—collapsing 708 files down to 19 graph nodes while the corpus report counted `mappedAdrs.length` (708) instead of the engine's actual graph size. In Phase 2A.2, this was fixed in three ways: (1) `DAGEngine` now records duplicate IDs (with every file path involved) as a validation error and `ndag validate` fails on them rather than silently overwriting; (2) the corpus analyzer derives fallback IDs for generic filenames (`README.md`, `index.md`) from their parent directory name (e.g., `keps/sig-api/1027-api-unions/README.md` → `1027-api-unions`) and disambiguates any remaining collisions by appending the relative file path; and (3) `Nodes`, `Edges`, `Isolated Nodes`, and `Edge Density` are read directly from `DAGEngine`'s graph.

---

## 2. Benchmark Results & Extraction Quality

| Repository | Commit | Format | License | Files Found | Excluded | Decision Nodes | Nodes (Before → After) | Edges (Dependency / Succession / Soft) | Mutual Refs | Cycles | Resolved / Non-decision / Outside-scope / Ambiguous / Truly Broken | Truly Broken (Before → After) | Real Title % | Title Source (FM / H1 / Meta / KEP / Slug) | Status Found % | Status Source (FM / Sec / Line / KEP) |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| [backstage/backstage](https://github.com/backstage/backstage.git) | `b3ed969` | `madr` | Apache-2.0 | 17 | 2 | 15 | 17 → 15 | 0 / 0 / 4 | 1 | None | 4 / 0 / 0 / 0 / 0 | 0 → 0 | 100% | 100% / 0% / 0% / 0% / 0% | 0% | 0% / 0% / 0% / 0% |
| [adr/madr](https://github.com/adr/madr.git) | `ba75bb1` | `madr` | MIT | 21 | 2 | 19 | 21 → 19 | 0 / 0 / 2 | 1 | None | 2 / 0 / 0 / 0 / 0 | 0 → 0 | 100% | 0% / 100% / 0% / 0% / 0% | 10.5% | 5.3% / 0% / 5.3% / 0% |
| [rust-lang/rfcs](https://github.com/rust-lang/rfcs.git) | `f43d578` | `rfc` | MIT / Apache-2.0 | 654 | 9 | 645 | 654 → 645 | 0 / 0 / 20 | 0 | None | 24 / 4 / 2 / 0 / 7 | 21 → 7 | 75.3% | 0.2% / 6% / 69.1% / 0% / 24.7% | 0% | 0% / 0% / 0% / 0% |
| [kubernetes/enhancements](https://github.com/kubernetes/enhancements.git) | `cac930c` | `kep` | Apache-2.0 | 708 | 7 | 701 | 708 → 701 | 0 / 10 / 349 | 26 | None | 140 / 10 / 0 / 0 / 90 | 51 → 90 | 98.7% | 0% / 1% / 0% / 97.7% / 1.3% | 97.3% | 0% / 0% / 0% / 97.3% |
| [cosmos/cosmos-sdk](https://github.com/cosmos/cosmos-sdk.git) | `06a0152` | `adr` | Apache-2.0 | 65 | 3 | 62 | 65 → 62 | 0 / 2 / 39 | 4 | None | 88 / 0 / 5 / 0 / 1 | 1 → 1 | 100% | 0% / 100% / 0% / 0% / 0% | 95.2% | 0% / 95.2% / 0% / 0% |
| [JabRef/jabref](https://github.com/JabRef/jabref.git) | `d058450` | `madr` | MIT | 88 | 2 | 86 | 88 → 86 | 0 / 0 / 20 | 4 | None | 34 / 0 / 10 / 0 / 0 | 0 → 0 | 100% | 3.5% / 96.5% / 0% / 0% / 0% | 9.3% | 9.3% / 0% / 0% / 0% |
| [alphagov/govuk-design-system-architecture](https://github.com/alphagov/govuk-design-system-architecture.git) | `89854bd` | `nygard` | MIT | 12 | 2 | 10 | 12 → 10 | 0 / 0 / 4 | 0 | None | 5 / 0 / 0 / 0 / 0 | 0 → 0 | 100% | 0% / 100% / 0% / 0% / 0% | 100% | 0% / 0% / 100% / 0% |

*Column notes:*
- **Real Title %**: % of parsed files whose extracted title came from frontmatter, H1 heading, RFC metadata line, or `kep.yaml` (excludes filename slug and `'Untitled ADR'` fallbacks).
- **Title Source (FM / H1 / Meta / KEP / Slug)**: % breakdown by title source: YAML frontmatter (`FM`), first H1 heading (`H1`), RFC metadata line (`Meta`), `kep.yaml` (`KEP`), or filename slug (`Slug`).
- **Status Found %**: % of parsed files where `statusSource` is not `'default'` (i.e. extracted from frontmatter, `## Status` section, metadata line, or `kep.yaml`).
- **Status Source (FM / Sec / Line / KEP)**: % breakdown by status source: YAML frontmatter (`FM`), `## Status` section (`Sec`), metadata line (`Line`), or `kep.yaml` (`KEP`).
- **ID Source (FM / File / Gen)**: % of parsed files whose ID came from YAML frontmatter (`FM`), filename fallback (`File`), or random generation (`Gen`).
- **Duplicate IDs**: Count of parsed files whose initial ID collided with another file before relative-path disambiguation.
- **Unique IDs**: Count of distinct node IDs in `DAGEngine`'s graph after disambiguation.
- **Edges (Dependency / Succession / Soft)**: Active intra-repo edges split into dependency edges (frontmatter `depends_on` and aliases), succession edges (frontmatter `supersedes` / `superseded-by`, status prose `Superseded by` / `Supersedes` / `Replaced by`, and KEP `replaces` / `superseded-by`), and soft references (body markdown links, ID tokens, and KEP `see-also`).
- **Cycles / Mutual Refs**: Dependency and succession cycles fail `ndag validate`; soft mutual references are informational only.
- **Checkout Time (cached)**: Time to verify/checkout the pinned commit SHA from the local `.corpus/` cache (50–60 ms reflects cached local checkouts, not fresh network clones).

### Extraction Quality Before/After Comparison (Phase 2C-2b)

| Repository | Real Title % (Before → After) | Status Found % (Before → After) | Hard Edges (Before → After) |
| :--- | :---: | :---: | :---: |
| **backstage/backstage** | 100% → 100% | 0% → 0% | 0 → 0 |
| **adr/madr** | 100% → 100% | 4.8% → 10.5% | 0 → 0 |
| **rust-lang/rfcs** | 7.5% → 75.3% | 0% → 0% | 0 → 0 |
| **kubernetes/enhancements** | 97.9% → 98.7% | 0% → 97.3% | 0 → 0 |
| **cosmos/cosmos-sdk** | 100% → 100% | 0% → 95.2% | 0 → 0 |
| **JabRef/jabref** | 100% → 100% | 9.1% → 9.3% | 0 → 0 |
| **alphagov/govuk-design-system-architecture** | 100% → 100% | 0% → 100% | 0 → 0 |

### Link Resolution & Before/After Comparison (Phase 2C-1.1)

| Repository | Resolved Links | Non-Decision | Outside-Scope | Ambiguous | Truly Broken Links | Edges (Before → After) | Broken Links (Before → After) |
| :--- |:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **backstage/backstage** | 4 | 0 | 0 | 0 | 0 | 4 → 4 | 0 → 0 |
| **adr/madr** | 2 | 0 | 0 | 0 | 0 | 4 → 2 | 0 → 0 |
| **rust-lang/rfcs** | 24 | 4 | 2 | 0 | 7 | 12 → 20 | 21 → 7 |
| **kubernetes/enhancements** | 140 | 10 | 0 | 0 | 90 | 216 → 359 | 51 → 90 |
| **cosmos/cosmos-sdk** | 88 | 0 | 5 | 0 | 1 | 88 → 41 | 1 → 1 |
| **JabRef/jabref** | 34 | 0 | 10 | 0 | 0 | 25 → 20 | 0 → 0 |
| **alphagov/govuk-design-system-architecture** | 5 | 0 | 0 | 0 | 0 | 4 → 4 | 0 → 0 |

*Notes:*
- **Resolved Links**: Relative Markdown links and bare ID mentions resolved to a unique decision node in the same repository (creating soft edges).
- **Non-Decision**: Relative Markdown links whose target exists inside the analyzed folder (e.g., `PROCESS.md`, images, diagrams) but is not a decision node.
- **Outside-Scope**: Relative Markdown links whose target exists in the repository's full `git ls-tree` at the pinned commit, outside the analyzed decision folder.
- **Ambiguous**: Bare ID mentions (e.g., `[ADR-020]`) matching multiple decisions; no edge is created.
- **Truly Broken Links**: Targets absent from the full repository tree (plus unresolved hard/bare-ID references); external `http(s)` links are excluded.

### Lint Rules Breakdown (Phase 3)

| Repository | `accepted-depends-on-deprecated` | `superseded-without-successor` | `broken-supersedes` | `orphan` | Total Findings |
| :--- |:---:|:---:|:---:|:---:|:---:|
| **backstage/backstage** | 0 | 0 | 0 | 10 | 10 |
| **adr/madr** | 0 | 0 | 0 | 17 | 17 |
| **rust-lang/rfcs** | 0 | 0 | 0 | 610 | 610 |
| **kubernetes/enhancements** | 0 | 3 | 11 | 372 | 386 |
| **cosmos/cosmos-sdk** | 0 | 0 | 0 | 29 | 29 |
| **JabRef/jabref** | 0 | 1 | 0 | 62 | 63 |
| **alphagov/govuk-design-system-architecture** | 0 | 0 | 1 | 4 | 5 |
| **Total** | **0** | **4** | **12** | **1104** | **1120** |

*Notes:*
- Status-dependent rules (`accepted-depends-on-deprecated`, `superseded-without-successor`) skip nodes whose status is defaulted (no explicit `status`, `stage`, or `state` in frontmatter).
- Up to 5 concrete findings per rule (with file paths and reasons) are recorded in `results/evidence.json`.
- **Cosmos orphan jump (7 → 29):** Before Phase 6c, `docs/architecture/README.md` was parsed as a decision node; its `## ADR Table of Contents` (lines 41–45+) linked to 49 ADRs, giving 22 otherwise-unconnected ADRs an incoming soft edge. Excluding `README.md`, `PROCESS.md`, and `adr-template.md` as non-decision files (nodes 65 → 62, resolved links 137 → 88, edges 88 → 41) exposed the true ADR-to-ADR orphan count of 29.

### Hand-Verified Examples by Finding Class

1. **`superseded-without-successor`**: `kubernetes/enhancements` — `keps/sig-api-machinery/4153-declarative-validation/kep.yaml` line 7: `status: superseded` (no `superseded-by` field and no other KEP declares `replaces: 4153-declarative-validation`).
2. **`broken-supersedes`**: `kubernetes/enhancements` — `keps/sig-cli/2386-kustomize-subcommand-integration/kep.yaml`: `replaces: 0008-kustomize.md` (KEP path not found at the pinned commit; history unavailable in the shallow clone).
3. **`non-kep-value` (excluded from `broken-supersedes`)**: `kubernetes/enhancements` — `keps/sig-cli/2377-Kustomize/kep.yaml` line 20: `- kinflate # Old name for kustomize` under `replaces:` (historical project name, not a KEP ID or path).
4. **`orphan`**: `cosmos/cosmos-sdk` — `docs/architecture/adr-002-docs-structure.md` lines 1–86 (no `depends_on`, `supersedes`, `superseded-by`, or ADR-to-ADR body links).
5. **Broken link**: `rust-lang/rfcs` — `text/0019-opt-in-builtin-traits.md` line 263: `specification from [the original opt-in RFC](0003-opt-in-builtin-traits.md).` (`text/0003-opt-in-builtin-traits.md` does not exist at that commit).

### Reading These Numbers

#### What Each Metric Means
- **Parsed OK**: The file is non-empty and `parseADRContent()` returned a `ParsedADR` with a non-empty ID. It measures parser survival, not metadata completeness.
- **Edges (Dependency / Succession / Soft)**: Intra-repo edges only. *Dependency* = `depends_on` (hard); *Succession* = `supersedes` / `superseded-by` / KEP `replaces` / status prose; *Soft* = Markdown body links, bare `[ADR-XXX]` tokens, and KEP `see-also`.
- **Truly Broken Links**: Relative Markdown links and bare IDs that do not resolve to any decision node or any file in `git ls-files` at the pinned commit (external `http(s)` links, `not-a-file-link`, `unresolvable-prose`, and `non-kep-value` are excluded).
- **Orphans**: Decision nodes with zero incoming and zero outgoing edges (hard, succession, or soft) within the analyzed decision set.
- **Non-KEP Values**: `kep.yaml` `replaces` / `superseded-by` entries that are neither a KEP path/ID nor a URL (e.g., `kinflate`), reported separately and excluded from `broken-supersedes`.
- **`kep.yaml` Parse Failures**: Files where `js-yaml` 5 threw an error (e.g., `deficient indentation` on a column-0 closing `]`); fields are recovered via flow-collection normalization / line fallback and counted explicitly.

#### Tool Limitations vs. Repository Findings
- **Tool limitations**:
  - **Shallow clones (no git history)**: Unresolved KEP paths are labeled **KEP path not found at the pinned commit (history unavailable in the shallow clone)**—we do not claim whether a file was renamed or deleted.
  - **Status prose truncation**: In `alphagov` `ADR-001` (`Superseded by [006 - JavaScript browser compatibility](https://.../006-javascript-compatibility.md)`) and `kubernetes/enhancements` KEP `536-topology-aware-routing` (`replaced by [KEP 2433: Topology Aware`), the status-line extractor captured the Markdown link text instead of resolving the target slug, producing 1 false-positive `broken-supersedes` in each repo.
  - **Cross-repo / archive references**: `kep.yaml` entries pointing to `kubernetes/community` or `kubernetes/design-proposals-archive` cannot resolve inside `kubernetes/enhancements`.
- **Verified repository findings** (backed by hand-verified examples above):
  - None of the 7 benchmarked repos declare machine-readable `depends_on` edges (0 hard dependency edges).
  - Real `superseded-without-successor` gaps exist (e.g., KEP `4153-declarative-validation`).
  - Real broken relative links exist at pinned commits (e.g., `rust-lang/rfcs` `0019-opt-in-builtin-traits.md` → `0003-opt-in-builtin-traits.md`).

#### Explaining PR #14 & Phase 6e Deltas
1. **`kubernetes/enhancements` orphans (`357 → 375` in PR #14, now `372` in Phase 6e)**: In PR #14, sanitizing `kep.yaml` placeholders (`NA`, `none`, etc., commit `44083cf`) and excluding `unresolvable-prose` from edges (`85987ec`, `373 → 375`) removed fake outgoing edges to non-existent placeholder/prose targets, exposing nodes that had no real edges. In Phase 6e, `marked`'s lexer resolved additional reference-style body links, reducing orphans from `375 → 372`.
2. **`alphagov` `broken-supersedes` (`0 → 1` in PR #14)**: Commit `6957b50` added `parseStatusSuccession` for `## Status` prose. `ADR-001` has `Superseded by [006 - JavaScript browser compatibility](https://github.com/alphagov/govuk-design-system-architecture/blob/main/decision-records/006-javascript-compatibility.md)`; the extractor captured `"006 - JavaScript browser compatibility"` instead of `006-javascript-compatibility`, turning a previously ignored line into 1 `broken-supersedes` finding.
3. **All 12 baseline `broken-supersedes` in `kubernetes/enhancements`** (now 11 after reclassifying `kinflate`):
   - `2377-Kustomize` (`kinflate`): **Non-KEP value** (historical project name; excluded from `broken-supersedes` in Phase 6e).
   - `2386-kustomize-subcommand-integration` (`0008-kustomize.md`): **KEP path not found at the pinned commit (history unavailable in the shallow clone)**.
   - `1739-customization-with-patches` (`/keps/sig-cluster-lifecycle/kubeadm/20190722-Advanced-configurations-with-kubeadm-(Kustomize).md`): **KEP path not found at the pinned commit (history unavailable in the shallow clone)**.
   - `2133-kubelet-credential-providers` (`/keps/sig-cloud-provider/20191004-out-of-tree-credential-providers.md`): **KEP path not found at the pinned commit (history unavailable in the shallow clone)**.
   - `3570-cpumanager` (`kubernetes/enhancements/keps/sig-node/375-cpumanager/README.md`): **KEP path not found at the pinned commit (history unavailable in the shallow clone)**.
   - `6035-exec-session-identity` (`6090`): **KEP path not found at the pinned commit (history unavailable in the shallow clone)**.
   - `1495-volume-populators` (`/keps/sig-storage/20200120-generic-data-populators.md`): **KEP path not found at the pinned commit (history unavailable in the shallow clone)**.
   - `2392-cloud-controller-manager` (`contributors/design-proposals/cloud-provider/cloud-provider-refactoring.md`): **Cross-repo / design-proposal path** (outside `kubernetes/enhancements`).
   - `3570-cpumanager` (`kubernetes/community/contributors/design-proposals/node/cpu-manager.md`): **Cross-repo / design-proposal path** (outside `kubernetes/enhancements`).
   - `3573-device-plugin` (`kubernetes/design-proposals-archive/blob/main/resource-management/device-plugin.md`): **Cross-repo / design-proposal path** (outside `kubernetes/enhancements`).
   - `5365-ImageVolume-with-image-digest` (`/keps/sig-ccc/3456-replaced-kep`): **Template placeholder** copied from `NNNN-kep-template/kep.yaml`.
   - `536-topology-aware-routing` (`[KEP 2433: Topology Aware`): **Tool limitation** (status prose link truncation).

---

## 3. Observed Metrics

### Parse Failures Observed

No unhandled Markdown parse failures were recorded across the analyzed files.

- **`kep.yaml` Parse Failures:** 2 file(s) failed strict `js-yaml` parsing (e.g., `deficient indentation` on column-0 closing `]`) and were recovered via flow-collection normalization / line fallback.


### Graph Connectivity & Isolated Nodes
- Across the 7 repositories, measured edge density ranges from **0.031** to **0.661** edges per node, with **1104** of **1538** nodes having zero incoming and zero outgoing edges.

### Unresolved References (Broken Links)
- **98** dependency targets could not be matched to any parsed node ID in the same repository. Samples (up to 10 per repository, with source file path and raw link text) are recorded in `results/evidence.json`.

### Hard Cycles vs. Soft Mutual References
- The DAG engine flagged **0** repository(ies) with hard circular dependencies and **36** soft mutual reference pair(s) (see-also body links recorded in `results/evidence.json`).

---

## 4. Limitations

1. **Silent Parser Defaults:** `parseADRContent()` defaults missing `status` to `'accepted'` and missing `title` to `'Untitled ADR'`, and falls back to filename-derived IDs when frontmatter `id` is absent. Without separate extraction-quality metrics, `Parsed OK` alone overstates structured metadata coverage.
2. **Unvalidated Broken Links:** Broken links reflect raw parser/engine output and have not yet been manually verified as true positives vs. relative links to non-ADR files.
3. **Non-ADR Markdown Files:** Subfolders may contain index or template files (e.g., `README.md`, templates) that are included in `Files Found` and assigned fallback IDs.

---

## 5. Manual Validation

Review the raw evidence in `results/evidence.json` and check off each item once verified:

### Detected Cycles
- [ ] No cycles detected

### Broken Link Samples
- [ ] **rust-lang/rfcs** — Review sample of 7 of 7 broken link(s) in `results/evidence.json`
- [ ] **kubernetes/enhancements** — Review sample of 10 of 90 broken link(s) in `results/evidence.json`
- [ ] **cosmos/cosmos-sdk** — Review sample of 1 of 1 broken link(s) in `results/evidence.json`

---

## 6. Evaluated and Excluded Repositories

| Repository | License | Status | Reason |
| :--- | :--- | :---: | :--- |
| [python/peps](https://github.com/python/peps.git) | CC0-1.0 / Public Domain | **Dropped** | PEPs in python/peps are authored in reStructuredText (.rst) format (e.g. pep-0008.rst), not Markdown (.md or .mdx). NirnayDAG is designed for Markdown-based decision records and cannot parse .rst files without format changes. |
| [joelparkerhenderson/architecture-decision-record](https://github.com/joelparkerhenderson/architecture-decision-record.git) | MIT | **Dropped** | This repository is an educational compilation and template directory containing over 35,000 localized translation files and guides rather than an active engineering project's architectural decision record DAG. |

---

## 7. Licensing & Research Notice

All repositories listed are publicly hosted open-source projects analyzed under their respective open-source licenses for evaluation and research purposes. NirnayDAG benchmarks local clones and does not redistribute repository contents.
