import fs from 'fs-extra';
import path from 'path';
import { execSync } from 'child_process';
import { parseBatchADRs } from './adrParser.js';
import { loadDecisionFileInputs } from './decisionLoader.js';
import { validateAndComputeDAG, type DAGValidationResult } from './dagEngine.js';
import { calculateGraphRisk, computeBetweennessCentrality } from './risk.js';
import { lintArchitecture, loadNirnayConfig, type LintResult } from './linter.js';
import { getGoverningDecisionsForFiles } from './affects.js';
import type { ParsedADR } from './types.js';

export interface ReportOptions {
  adrDir?: string;
  outputFile?: string;
  baseRef?: string;
  mockChangedFiles?: string[];
  cwd?: string;
}

export interface ReportResult {
  markdown: string;
  summaryFile: string;
  changedCount: number;
  totalCount: number;
  validationResult: DAGValidationResult;
  changedAdrs: ParsedADR[];
  lintResult?: LintResult;
}

export async function generatePRReport(options: ReportOptions = {}): Promise<ReportResult> {
  const cwd = options.cwd || process.cwd();
  const adrDir = options.adrDir || process.env.ADR_DIR || './docs/adr';
  const fullPath = path.isAbsolute(adrDir) ? adrDir : path.resolve(cwd, adrDir);
  const summaryFile = options.outputFile
    ? (path.isAbsolute(options.outputFile) ? options.outputFile : path.resolve(cwd, options.outputFile))
    : path.resolve(cwd, 'nirnay-pr-summary.md');

  // 1. Git Diff & Change Detection
  const baseRef = options.baseRef || process.env.GITHUB_BASE_REF || 'origin/main';
  let changedFilesList: string[] = [];

  if (options.mockChangedFiles && options.mockChangedFiles.length > 0) {
    changedFilesList = options.mockChangedFiles;
  } else if (process.env.MOCK_CHANGED_FILES) {
    changedFilesList = process.env.MOCK_CHANGED_FILES.split(',');
  } else {
    try {
      const diffOut = execSync(`git diff --name-only ${baseRef}...HEAD`, {
        encoding: 'utf-8',
        cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      changedFilesList = diffOut.split('\n').filter(Boolean);
    } catch (e: any) {
      const rawErr = (typeof e.stderr === 'string' ? e.stderr : e.stderr?.toString('utf-8')) || e.message || '';
      const lines = rawErr.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
      const firstErrorLine = lines.find((line: string) => {
        const lower = line.toLowerCase();
        return (
          !lower.startsWith('command failed') &&
          !lower.startsWith('usage:') &&
          !lower.startsWith("use '--'") &&
          !lower.startsWith('diff output format options')
        );
      }) || '';
      const details = firstErrorLine ? ` (${firstErrorLine})` : '';
      console.warn(`⚠️ Could not detect changed files via git${details}. Proceeding with all ADRs for report.`);
    }
  }

  // 2. Parse ADRs
  if (!fs.existsSync(fullPath)) {
    console.warn(`Directory not found: ${fullPath}`);
    const notFoundMd = `*ADR directory not found.*`;
    await fs.writeFile(summaryFile, notFoundMd, 'utf-8');
    return {
      markdown: notFoundMd,
      summaryFile,
      changedCount: 0,
      totalCount: 0,
      validationResult: { isValid: false, hasCycle: false, missingDependencies: [], duplicateIds: [], topologicalOrder: [] },
      changedAdrs: [],
    };
  }

  const { files: fileData } = await loadDecisionFileInputs(fullPath);
  const parsedADRs = parseBatchADRs(fileData, { baseDir: fullPath });
  const { validationResult, engine, mappedAdrs } = validateAndComputeDAG(parsedADRs);
  const betweenness = computeBetweennessCentrality(engine);
  const lintConfig = await loadNirnayConfig(fullPath);
  const lintResult = lintArchitecture(mappedAdrs, engine, lintConfig, { repoRoot: cwd });

  // Identify changed ADRs
  let changedAdrs = parsedADRs;
  if (changedFilesList.length > 0) {
    changedAdrs = parsedADRs.filter((_adr, idx) => {
      const fileObj = fileData[idx];
      return changedFilesList.some(
        (cf) =>
          fileObj.absPath.endsWith(cf.replace(/\\/g, '/')) ||
          cf.replace(/\\/g, '/').endsWith(fileObj.name)
      );
    });
  }

  // 3. Generate Markdown PR Comment
  let md = `# Architecture Decision Graph (ADR) Blast Radius\n\n`;

  if (!validationResult.isValid) {
    md += `> [!CAUTION]\n`;
    md += `> **Architecture DAG Validation Failed!**\n`;
    if (validationResult.hasCycle && validationResult.cyclePath) {
      md += `> \n> **Circular Dependency Detected:**\n`;
      md += `> \`${validationResult.cyclePath.join(' -> ')}\`\n`;
    }
    if (validationResult.missingDependencies.length > 0) {
      md += `> \n> **Broken Links Detected:**\n`;
      validationResult.missingDependencies.forEach((dep) => {
        md += `> - ${dep.adrId} requires missing parent ${dep.missingId}\n`;
      });
    }
    md += `\n`;
  } else {
    md += `> [!NOTE]\n> **Architecture DAG Validated Successfully** (0 Cycles, ${parsedADRs.length} Total ADRs)\n\n`;
  }

  if (changedAdrs.length === 0) {
    md += `*No ADR files were modified in this PR.*\n`;
  } else {
    md += `### Modified ADRs Impact Analysis\n\n`;
    md += `| ADR ID | Title | Status | Cascade Count | Max Depth | Affected Systems | Risk Level |\n`;
    md += `|--------|-------|--------|---------------|-----------|------------------|------------|\n`;

    const impactDetails: { id: string; title: string; downstream: string[]; softRefs: string[]; supersedes: string[]; supersededBy: string[] }[] = [];

    changedAdrs.forEach((adr) => {
      const id = adr.frontmatter.id;
      const title = adr.frontmatter.title || 'Untitled';
      const status = adr.frontmatter.status;

      const downstreamIds = engine.getBlastRadius(id);
      const softRefs = engine.getSoftDependents(id);
      const supersedes = engine.getSupersedes(id);
      const supersededBy = engine.getSupersededBy(id);
      const maxDepth = engine.getDepth(id);
      const affectedSystems = engine.getAffectedSystems(id);
      const affectedSummary = Object.keys(affectedSystems).join(', ') || 'None';
      const risk = calculateGraphRisk(engine, id, undefined, betweenness);

      const riskLevel =
        risk.level === 'High' ? '🔴 High' : risk.level === 'Medium' ? '🟡 Medium' : '🟢 Low';

      md += `| **${id}** | ${title} | ${status} | ${downstreamIds.length} | ${maxDepth} | ${affectedSummary} | ${riskLevel} (${risk.score}) |\n`;

      if (downstreamIds.length > 0 || softRefs.length > 0 || supersedes.length > 0 || supersededBy.length > 0) {
        impactDetails.push({ id, title, downstream: downstreamIds, softRefs, supersedes, supersededBy });
      }
    });

    if (impactDetails.length > 0) {
      md += `\n### Downstream Impact Details\n\n`;
      impactDetails.forEach((detail) => {
        md += `<details>\n`;
        md += `<summary><strong>${detail.id} (${detail.title})</strong> cascades to ${detail.downstream.length} decisions</summary>\n\n`;
        if (detail.downstream.length > 0) {
          md += `**Hard Dependents:**\n- ` + detail.downstream.join('\n- ') + `\n\n`;
        }
        if (detail.softRefs.length > 0) {
          md += `**Also Referenced By (soft):**\n- ` + detail.softRefs.join('\n- ') + `\n\n`;
        }
        if (detail.supersedes.length > 0) {
          md += `**Supersedes:**\n- ` + detail.supersedes.join('\n- ') + `\n\n`;
        }
        if (detail.supersededBy.length > 0) {
          md += `**Superseded By:**\n- ` + detail.supersededBy.join('\n- ') + `\n\n`;
        }
        md += `</details>\n`;
      });
    }

    if (validationResult.mutualReferences && validationResult.mutualReferences.length > 0) {
      md += `\n### Mutual References (Informational)\n\n`;
      validationResult.mutualReferences.forEach((m) => {
        md += `- ${m.pair[0]} <-> ${m.pair[1]} (soft body references)\n`;
      });
    }
  }

  md += `\n### Decisions governing changed files\n\n`;
  if (changedFilesList.length === 0) {
    md += `*No changed files detected to map against \`affects\` globs.*\n`;
  } else {
    const governing = getGoverningDecisionsForFiles(changedFilesList, mappedAdrs, engine);
    const governedFiles = governing.filter((g) => g.decisions.length > 0);
    if (governedFiles.length === 0) {
      md += `*No changed files match any ADR \`affects\` globs.*\n`;
    } else {
      md += `| File | Governing Decision | Status | Matched Glob | Upstream Constraints |\n`;
      md += `|------|--------------------|--------|--------------|----------------------|\n`;
      for (const item of governedFiles) {
        for (const dec of item.decisions) {
          const statusLabel = dec.isDeprecatedOrSuperseded ? `⚠️ ${dec.status}` : dec.status;
          const ancestors =
            dec.ancestors.length > 0
              ? dec.ancestors.map((a) => `${a.id} (${a.status})`).join(', ')
              : 'None';
          md += `| \`${item.file}\` | **${dec.id}** (${dec.title}) | ${statusLabel} | \`${dec.matchingGlob}\` | ${ancestors} |\n`;
        }
      }
    }
  }

  md += `\n### Architecture Lint Results\n\n`;
  if (lintResult.findings.length === 0) {
    md += `✅ No lint issues found (${mappedAdrs.length} ADRs checked).\n`;
  } else {
    md += `Summary: **${lintResult.summary.errors}** error(s), **${lintResult.summary.warnings}** warning(s), **${lintResult.summary.infos}** info(s).\n\n`;
    md += `| Severity | Rule | Files | Message |\n`;
    md += `|----------|------|-------|---------|\n`;
    for (const f of lintResult.findings.slice(0, 25)) {
      md += `| ${f.severity} | \`${f.ruleId}\` | ${f.files.join(', ')} | ${f.message} |\n`;
    }
  }

  await fs.writeFile(summaryFile, md, 'utf-8');
  console.log(`Successfully wrote PR blast radius summary to ${summaryFile}`);

  return {
    markdown: md,
    summaryFile,
    changedCount: changedAdrs.length,
    totalCount: parsedADRs.length,
    validationResult,
    changedAdrs,
    lintResult,
  };
}
