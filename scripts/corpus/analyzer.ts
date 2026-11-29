import path from 'path';
import fs from 'fs-extra';
import * as yaml from 'js-yaml';
import { listDecisionFiles, readSiblingKepYaml } from '../../src/core/decisionLoader.js';
import {
  parseADRContent,
  applyKepMetadata,
  deriveFallbackId,
  disambiguateDuplicateIds,
  resolveBatchLinks,
} from '../../src/core/adrParser.js';
export { deriveFallbackId };
import { validateAndComputeDAG } from '../../src/core/dagEngine.js';
import { lintArchitecture, type LintRuleId } from '../../src/core/linter.js';
import type { ParsedADR } from '../../src/core/types.js';
import type {
  FileParseFailure,
  FailureReasonCount,
  ExtractionQualityMetrics,
  ExtractionSampleEvidence,
  CycleEdgeEvidence,
  BrokenLinkEvidence,
  MutualReferenceEvidence,
  LintFindingEvidence,
  RepoLintSummary,
} from './types.js';

export interface DecisionFileInput {
  relativePath: string;
  content: string;
  kepYamlContent?: string;
}

export interface AnalysisEvidence {
  extractionSamples: ExtractionSampleEvidence[];
  cycles: Array<{
    cyclePath: string[];
    edges: CycleEdgeEvidence[];
  }>;
  mutualReferences: MutualReferenceEvidence[];
  brokenLinks: BrokenLinkEvidence[];
  lintFindings: Record<string, LintFindingEvidence[]>;
}

export interface AnalysisOutcome {
  filesFound: number;
  filesParsedOK: number;
  parseRatePercent: number;
  parseFailuresCount: number;
  parseFailures: FileParseFailure[];
  topFailureReasons: FailureReasonCount[];
  extractionQuality: ExtractionQualityMetrics;
  duplicateIdsCount: number;
  uniqueIdsCount: number;
  nodes: number;
  edges: number;
  hardEdges: number;
  successionEdges: number;
  softEdges: number;
  edgeDensity: number;
  isolatedNodes: number;
  cyclesFound: boolean;
  cyclePath?: string[];
  mutualReferencesCount: number;
  mutualReferences: Array<{ pair: [string, string] }>;
  resolvedLinks: number;
  nonDecisionLinks: number;
  outsideScopeLinks: number;
  ambiguousLinks: number;
  externalLinks: number;
  notAFileLinks: number;
  unresolvableProseLinks: number;
  brokenLinks: number;
  missingDependencies: Array<{ adrId: string; missingId: string }>;
  lintSummary: RepoLintSummary;
  evidence: AnalysisEvidence;
}

export function aggregateFailureReasons(failures: FileParseFailure[]): FailureReasonCount[] {
  const counts = new Map<string, number>();
  for (const failure of failures) {
    const raw = failure.reason || 'Unknown parse error';
    // Normalize common error prefixes
    const normalized = raw.split('\n')[0].trim();
    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);
}

function extractRawFrontmatter(content: string): {
  data: Record<string, unknown> | null;
  bodyContent: string;
} {
  const fmRegex = /^---\r?\n([\s\S]*?)\r?\n---/;
  const fmMatch = content.match(fmRegex);
  if (!fmMatch) {
    return { data: null, bodyContent: content };
  }
  const bodyContent = content.slice(fmMatch[0].length).trim();
  try {
    const parsedYaml = yaml.load(fmMatch[1]);
    if (typeof parsedYaml === 'object' && parsedYaml !== null) {
      return { data: parsedYaml as Record<string, unknown>, bodyContent };
    }
  } catch {
    // Ignore YAML parse errors here; adrParser handles them
  }
  return { data: null, bodyContent };
}

export function findRawLinkText(content: string, targetId: string): string {
  const { data, bodyContent } = extractRawFrontmatter(content);

  if (data) {
    const depKeys = ['depends_on', 'depends-on', 'dependencies', 'requires'] as const;
    for (const key of depKeys) {
      const val = data[key];
      if (val !== undefined && val !== null) {
        const items = Array.isArray(val) ? val : [val];
        for (const item of items) {
          if (String(item) === targetId) {
            return `frontmatter ${key}: ${String(item)}`;
          }
        }
      }
    }
  }

  if (bodyContent) {
    const linkRegex = /(?:\[ADR-[\w-]+\]|\(\.\/[\w-]+[^)]*\))/g;
    const matches = bodyContent.match(linkRegex);
    if (matches) {
      for (const m of matches) {
        if (m.startsWith('[ADR-') && m.substring(1, m.length - 1) === targetId) {
          return m;
        }
        if (m.startsWith('(./')) {
          const numMatch = m.match(/\(\.\/([^/.)]+)/);
          if (numMatch && `ADR-${numMatch[1]}` === targetId) {
            return m;
          }
        }
      }
    }
  }

  return `unresolved-source (${targetId})`;
}

function toPercent(count: number, total: number): number {
  return total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;
}

export function analyzeDecisionFiles(
  files: DecisionFileInput[],
  options?: { repoDir?: string; repoFiles?: string[]; analyzedFolders?: string[] }
): AnalysisOutcome {
  const filesFound = files.length;
  const parsedADRs: ParsedADR[] = [];
  const parseFailures: FileParseFailure[] = [];
  const idToRecord = new Map<string, { relativePath: string; content: string }>();

  let realTitleCount = 0;
  let statusFoundCount = 0;
  let statusFromFrontmatterCount = 0;
  let statusFromSectionCount = 0;
  let statusFromLineCount = 0;
  let statusFromKepYamlCount = 0;
  let titleFromFrontmatterCount = 0;
  let titleFromHeadingCount = 0;
  let titleFromMetadataLineCount = 0;
  let titleFromKepYamlCount = 0;
  let titleFromSlugCount = 0;
  let idFromFrontmatterCount = 0;
  let idFromFilenameCount = 0;
  let idGeneratedCount = 0;

  for (const file of files) {
    try {
      if (!file.content || file.content.trim().length === 0) {
        throw new Error('File content is empty or contains only whitespace');
      }

      const fallbackId = deriveFallbackId(file.relativePath);
      const parsed = parseADRContent(file.content, fallbackId);

      if (!parsed || !parsed.frontmatter || !parsed.frontmatter.id) {
        throw new Error('Parser returned incomplete ADR structure');
      }

      parsed.filePath = file.relativePath;
      if (file.kepYamlContent) {
        applyKepMetadata(parsed, file.kepYamlContent);
      }

      const { data: rawFm } = extractRawFrontmatter(file.content);

      if (
        parsed.titleSource &&
        parsed.titleSource !== 'slug' &&
        parsed.titleSource !== 'default' &&
        parsed.frontmatter.title !== 'Untitled ADR'
      ) {
        realTitleCount++;
      }

      if (parsed.titleSource === 'frontmatter') titleFromFrontmatterCount++;
      else if (parsed.titleSource === 'heading') titleFromHeadingCount++;
      else if (parsed.titleSource === 'metadata-line') titleFromMetadataLineCount++;
      else if (parsed.titleSource === 'kep-yaml') titleFromKepYamlCount++;
      else if (parsed.titleSource === 'slug') titleFromSlugCount++;

      if (parsed.statusSource && parsed.statusSource !== 'default') {
        statusFoundCount++;
      }

      if (parsed.statusSource === 'frontmatter') statusFromFrontmatterCount++;
      else if (parsed.statusSource === 'section') statusFromSectionCount++;
      else if (parsed.statusSource === 'line') statusFromLineCount++;
      else if (parsed.statusSource === 'kep-yaml') statusFromKepYamlCount++;

      if (rawFm && rawFm.id !== undefined && String(rawFm.id) === parsed.frontmatter.id) {
        idFromFrontmatterCount++;
      } else if (parsed.frontmatter.id === fallbackId) {
        idFromFilenameCount++;
      } else {
        idGeneratedCount++;
      }

      parsedADRs.push(parsed);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      parseFailures.push({
        file: file.relativePath,
        reason: errorMessage,
      });
    }
  }

  const filesParsedOK = parsedADRs.length;
  const parseFailuresCount = parseFailures.length;
  const parseRatePercent = toPercent(filesParsedOK, filesFound);
  const topFailureReasons = aggregateFailureReasons(parseFailures);

  const extractionQuality: ExtractionQualityMetrics = {
    realTitleCount,
    realTitlePercent: toPercent(realTitleCount, filesParsedOK),
    statusFoundCount,
    statusFoundPercent: toPercent(statusFoundCount, filesParsedOK),
    statusFromFrontmatterPercent: toPercent(statusFromFrontmatterCount, filesParsedOK),
    statusFromSectionPercent: toPercent(statusFromSectionCount, filesParsedOK),
    statusFromLinePercent: toPercent(statusFromLineCount, filesParsedOK),
    statusFromKepYamlPercent: toPercent(statusFromKepYamlCount, filesParsedOK),
    titleFromFrontmatterPercent: toPercent(titleFromFrontmatterCount, filesParsedOK),
    titleFromHeadingPercent: toPercent(titleFromHeadingCount, filesParsedOK),
    titleFromMetadataLinePercent: toPercent(titleFromMetadataLineCount, filesParsedOK),
    titleFromKepYamlPercent: toPercent(titleFromKepYamlCount, filesParsedOK),
    titleFromSlugPercent: toPercent(titleFromSlugCount, filesParsedOK),
    idFromFrontmatterCount,
    idFromFrontmatterPercent: toPercent(idFromFrontmatterCount, filesParsedOK),
    idFromFilenameCount,
    idFromFilenamePercent: toPercent(idFromFilenameCount, filesParsedOK),
    idGeneratedCount,
    idGeneratedPercent: toPercent(idGeneratedCount, filesParsedOK),
    edgeSourceBreakdownSupported: true,
  };

  if (parsedADRs.length === 0) {
    return {
      filesFound,
      filesParsedOK: 0,
      parseRatePercent: 0,
      parseFailuresCount,
      parseFailures,
      topFailureReasons,
      extractionQuality,
      duplicateIdsCount: 0,
      uniqueIdsCount: 0,
      nodes: 0,
      edges: 0,
      hardEdges: 0,
      successionEdges: 0,
      softEdges: 0,
      edgeDensity: 0,
      isolatedNodes: 0,
      cyclesFound: false,
      mutualReferencesCount: 0,
      mutualReferences: [],
      resolvedLinks: 0,
      nonDecisionLinks: 0,
      outsideScopeLinks: 0,
      ambiguousLinks: 0,
      externalLinks: 0,
      notAFileLinks: 0,
      unresolvableProseLinks: 0,
      nonKepValuesCount: 0,
      kepYamlParseFailures: 0,
      brokenLinks: 0,
      missingDependencies: [],
      lintSummary: {
        total: 0,
        errors: 0,
        warnings: 0,
        infos: 0,
        byRule: {
          'accepted-depends-on-deprecated': 0,
          'superseded-without-successor': 0,
          'broken-supersedes': 0,
          orphan: 0,
        },
      },
      evidence: { extractionSamples: [], cycles: [], mutualReferences: [], brokenLinks: [], lintFindings: {} },
    };
  }

  // Disambiguate colliding IDs in core, resolve relative links by path, then index final IDs -> record
  const { duplicateIdsCount } = disambiguateDuplicateIds(parsedADRs);
  resolveBatchLinks(parsedADRs, {
    baseDir: options?.repoDir,
    repoFiles: options?.repoFiles,
    analyzedFolders: options?.analyzedFolders,
  });

  let resolvedLinks = 0;
  let nonDecisionLinks = 0;
  let outsideScopeLinks = 0;
  let ambiguousLinks = 0;
  let externalLinks = 0;
  let notAFileLinks = 0;
  let unresolvableProseLinks = 0;
  let nonKepValuesCount = 0;
  const kepYamlParseFailures = parsedADRs.filter((a) => Boolean(a.kepYamlParseFailure)).length;
  const adrById = new Map<string, ParsedADR>();

  for (const adr of parsedADRs) {
    adrById.set(adr.frontmatter.id, adr);
    idToRecord.set(adr.frontmatter.id, {
      relativePath: adr.filePath || 'unknown',
      content: adr.rawContent,
    });
    for (const link of adr.links || []) {
      if (link.classification === 'resolved') resolvedLinks++;
      else if (link.classification === 'non-decision') nonDecisionLinks++;
      else if (link.classification === 'outside-scope') outsideScopeLinks++;
      else if (link.classification === 'ambiguous') ambiguousLinks++;
      else if (link.classification === 'external') externalLinks++;
      else if (link.classification === 'not-a-file-link') notAFileLinks++;
      else if (link.classification === 'unresolvable-prose') unresolvableProseLinks++;
      else if (link.classification === 'non-kep-value') nonKepValuesCount++;
    }
  }

  const { validationResult, engine, mappedAdrs } = validateAndComputeDAG(parsedADRs);
  const lintResult = lintArchitecture(mappedAdrs, engine);
  const lintFindingsEvidence: Record<string, LintFindingEvidence[]> = {};
  const ruleIds: LintRuleId[] = [
    'accepted-depends-on-deprecated',
    'superseded-without-successor',
    'broken-supersedes',
    'orphan',
  ];
  for (const ruleId of ruleIds) {
    const matches = lintResult.findings
      .filter((f) => f.ruleId === ruleId)
      .slice(0, 5)
      .map((f) => ({
        ruleId: f.ruleId,
        severity: f.severity,
        nodeId: f.nodeId,
        files: f.files,
        reason: f.message,
      }));
    if (matches.length > 0) {
      lintFindingsEvidence[ruleId] = matches;
    }
  }
  const nodes = engine.getNodeCount();
  const uniqueIdsCount = nodes;

  let hardEdgesCount = 0;
  let softEdgesCount = 0;
  let isolatedNodesCount = 0;

  for (const id of engine.getNodeIds()) {
    const hardDeps = engine.getDirectDependencies(id);
    const hardDependents = engine.getDirectDependents(id);
    const allDeps = engine.getDirectDependencies(id, { includeSoft: true });
    const allDependents = engine.getDirectDependents(id, { includeSoft: true });
    const softDependents = engine.getSoftDependents(id);
    const supersedes = engine.getSupersedes(id);
    const supersededBy = engine.getSupersededBy(id);

    hardEdgesCount += hardDependents.length;
    softEdgesCount += softDependents.length;

    if (
      allDeps.length === 0 &&
      allDependents.length === 0 &&
      hardDeps.length === 0 &&
      supersedes.length === 0 &&
      supersededBy.length === 0
    ) {
      isolatedNodesCount++;
    }
  }

  const successionEdgesCount = engine.getSuccessionEdgeCount();
  const totalEdges = hardEdgesCount + successionEdgesCount + softEdgesCount;
  const edgeDensity = nodes > 0 ? Number((totalEdges / nodes).toFixed(3)) : 0;
  const allMissing = [
    ...validationResult.missingDependencies,
    ...(validationResult.missingSoftReferences || []),
  ];
  const brokenLinks = allMissing.length;

  const cycleEvidence: AnalysisEvidence['cycles'] = [];
  if (validationResult.hasCycle && validationResult.cyclePath && validationResult.cyclePath.length >= 2) {
    const edges: CycleEdgeEvidence[] = [];
    for (let i = 0; i < validationResult.cyclePath.length - 1; i++) {
      // DAGEngine adjacencyList maps dependency -> dependent, so cyclePath[i] is depended on by cyclePath[i+1]
      const dependencyId = validationResult.cyclePath[i];
      const dependentId = validationResult.cyclePath[i + 1];
      const dependentRecord = idToRecord.get(dependentId);
      const dependencyRecord = idToRecord.get(dependencyId);
      const rawLinkText = dependentRecord
        ? findRawLinkText(dependentRecord.content, dependencyId)
        : `unresolved-source (${dependencyId})`;

      edges.push({
        dependentId,
        dependentFile: dependentRecord?.relativePath || 'unknown',
        dependencyId,
        dependencyFile: dependencyRecord?.relativePath || 'unknown',
        rawLinkText,
      });
    }
    cycleEvidence.push({
      cyclePath: validationResult.cyclePath,
      edges,
    });
  }

  const mutualRefs = validationResult.mutualReferences || [];
  const mutualRefEvidence: MutualReferenceEvidence[] = mutualRefs.map(({ pair }) => {
    const [idA, idB] = pair;
    const recA = idToRecord.get(idA);
    const recB = idToRecord.get(idB);
    const adrA = adrById.get(idA);
    const adrB = adrById.get(idB);
    const edgeAB = adrA?.edges?.find((e) => e.targetId === idB && e.rawText)?.rawText;
    const edgeBA = adrB?.edges?.find((e) => e.targetId === idA && e.rawText)?.rawText;
    return {
      pair,
      edges: [
        {
          dependentId: idA,
          dependentFile: recA?.relativePath || 'unknown',
          dependencyId: idB,
          dependencyFile: recB?.relativePath || 'unknown',
          rawLinkText: edgeAB || (recA ? findRawLinkText(recA.content, idB) : `unresolved-source (${idB})`),
        },
        {
          dependentId: idB,
          dependentFile: recB?.relativePath || 'unknown',
          dependencyId: idA,
          dependencyFile: recA?.relativePath || 'unknown',
          rawLinkText: edgeBA || (recB ? findRawLinkText(recB.content, idA) : `unresolved-source (${idA})`),
        },
      ],
    };
  });

  const brokenLinkEvidence: BrokenLinkEvidence[] = allMissing
    .slice(0, 10)
    .map(({ adrId, missingId }) => {
      const sourceRecord = idToRecord.get(adrId);
      const sourceAdr = adrById.get(adrId);
      const edgeMatch = sourceAdr?.edges?.find((e) => e.targetId === missingId && e.rawText);
      const rawLinkText = edgeMatch?.rawText
        ? edgeMatch.rawText
        : sourceRecord
          ? findRawLinkText(sourceRecord.content, missingId)
          : `unresolved-source (${missingId})`;
      return {
        sourceId: adrId,
        sourceFile: sourceRecord?.relativePath || 'unknown',
        missingId,
        rawLinkText,
      };
    });

  const sampleIndices = parsedADRs.length <= 3
    ? parsedADRs.map((_, idx) => idx)
    : [0, Math.floor(parsedADRs.length / 2), parsedADRs.length - 1];
  const extractionSamples: ExtractionSampleEvidence[] = sampleIndices.map((idx) => {
    const adr = parsedADRs[idx];
    return {
      file: adr.filePath || 'unknown',
      id: adr.frontmatter.id,
      title: adr.frontmatter.title,
      titleSource: adr.titleSource ?? 'default',
      status: adr.frontmatter.status,
      statusSource: adr.statusSource ?? 'default',
      ...(adr.frontmatter.tags && adr.frontmatter.tags.length > 0 ? { tags: adr.frontmatter.tags } : {}),
    };
  });

  return {
    filesFound,
    filesParsedOK,
    parseRatePercent,
    parseFailuresCount,
    parseFailures,
    topFailureReasons,
    extractionQuality,
    duplicateIdsCount,
    uniqueIdsCount,
    nodes,
    edges: totalEdges,
    hardEdges: hardEdgesCount,
    successionEdges: successionEdgesCount,
    softEdges: softEdgesCount,
    edgeDensity,
    isolatedNodes: isolatedNodesCount,
    cyclesFound: validationResult.hasCycle,
    cyclePath: validationResult.cyclePath,
    mutualReferencesCount: mutualRefs.length,
    mutualReferences: mutualRefs,
    resolvedLinks,
    nonDecisionLinks,
    outsideScopeLinks,
    ambiguousLinks,
    externalLinks,
    notAFileLinks,
    unresolvableProseLinks,
    nonKepValuesCount,
    kepYamlParseFailures,
    brokenLinks,
    missingDependencies: allMissing,
    lintSummary: lintResult.summary,
    evidence: {
      extractionSamples,
      cycles: cycleEvidence,
      mutualReferences: mutualRefEvidence,
      brokenLinks: brokenLinkEvidence,
      lintFindings: lintFindingsEvidence,
    },
  };
}

export async function readDirectoryDecisionFilesWithExclusions(
  repoRoot: string,
  subfolders: string[],
  options?: { include?: string[]; exclude?: string[] }
): Promise<{ files: DecisionFileInput[]; excludedFiles: string[] }> {
  const allFiles: DecisionFileInput[] = [];
  const excludedFiles: string[] = [];

  for (const subfolder of subfolders) {
    const targetPath = path.resolve(repoRoot, subfolder);
    if (!await fs.pathExists(targetPath)) {
      continue;
    }

    const { included, excluded } = await listDecisionFiles(targetPath, {
      include: options?.include,
      exclude: options?.exclude,
      ignoreConfig: true,
    });

    for (const absolutePath of excluded) {
      excludedFiles.push(path.relative(repoRoot, absolutePath).replace(/\\/g, '/'));
    }

    for (const absolutePath of included) {
      try {
        const content = await fs.readFile(absolutePath, 'utf-8');
        const relativeToRepo = path.relative(repoRoot, absolutePath).replace(/\\/g, '/');
        const kepYamlContent = await readSiblingKepYaml(absolutePath);
        allFiles.push({
          relativePath: relativeToRepo,
          content,
          ...(kepYamlContent !== undefined ? { kepYamlContent } : {}),
        });
      } catch {
        const relativeToRepo = path.relative(repoRoot, absolutePath).replace(/\\/g, '/');
        allFiles.push({
          relativePath: relativeToRepo,
          content: '', // Trigger empty/read failure in analyzeDecisionFiles
        });
      }
    }
  }

  return { files: allFiles, excludedFiles: excludedFiles.sort() };
}

export async function readDirectoryDecisionFiles(
  repoRoot: string,
  subfolders: string[],
  options?: { include?: string[]; exclude?: string[] }
): Promise<DecisionFileInput[]> {
  const { files } = await readDirectoryDecisionFilesWithExclusions(repoRoot, subfolders, options);
  return files;
}
