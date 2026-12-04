import * as yaml from 'js-yaml';
import { marked, type Token } from 'marked';
import type {
  ParsedADR,
  ADRFrontmatter,
  ADRStatus,
  StatusSource,
  TitleSource,
  ADRConsequences,
  NirnayADR,
  DecisionStatus,
  ADREdgeRef,
  ClassifiedLink,
  LinkClassification,
} from './types.js';

const PROPOSED_STATUSES = new Set(['proposed', 'draft', 'provisional', 'implementable', 'deferred']);
const ACCEPTED_STATUSES = new Set(['accepted', 'implemented', 'done', 'approved', 'active']);
const DEPRECATED_STATUSES = new Set(['deprecated', 'obsolete', 'retired', 'withdrawn']);
const SUPERSEDED_STATUSES = new Set(['superseded', 'superceded', 'replaced']);
const REJECTED_STATUSES = new Set(['rejected', 'declined']);

export function mapStatus(raw: string): ADRStatus | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  const unstyled = cleaned.replace(/^[*_`]+|[*_`]+$/g, '').trim();
  const firstWord = unstyled.split(/[\s:;,.()[\]-]+/)[0];

  for (const token of [unstyled, firstWord]) {
    if (PROPOSED_STATUSES.has(token)) return 'proposed';
    if (ACCEPTED_STATUSES.has(token)) return 'accepted';
    if (DEPRECATED_STATUSES.has(token)) return 'deprecated';
    if (SUPERSEDED_STATUSES.has(token)) return 'superseded';
    if (REJECTED_STATUSES.has(token)) return 'rejected';
  }
  return null;
}

function extractSection(content: string, headings: string[]): string {
  const headingsRe = headings.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`(?:^|\\r?\\n)##\\s+(?:${headingsRe})[ \\t]*\\r?\\n([\\s\\S]*?)(?=\\r?\\n##\\s+(?!#)|$)`, 'i');
  const match = content.match(regex);
  return match ? match[1].trim() : '';
}

function parseConsequences(text: string): ADRConsequences {
  const positive: string[] = [];
  const negative: string[] = [];
  
  const lines = text.split('\n');
  let currentMode: 'neutral' | 'positive' | 'negative' = 'neutral';
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    
    if (trimmed.match(/^###\s*(Positive|Pros|Good)/i)) {
      currentMode = 'positive';
      continue;
    }
    if (trimmed.match(/^###\s*(Negative|Cons|Bad)/i)) {
      currentMode = 'negative';
      continue;
    }
    
    const isList = trimmed.startsWith('-') || trimmed.startsWith('+') || trimmed.startsWith('*');
    if (isList) {
      const item = trimmed.substring(1).trim();
      if (trimmed.startsWith('+') || currentMode === 'positive') {
        positive.push(item);
      } else if (trimmed.startsWith('-') || currentMode === 'negative') {
        negative.push(item);
      } else {
        // Fallback for '*' or neutral state
        positive.push(item);
      }
    }
  }
  
  return { positive, negative };
}

function parseAffectsField(
  rawAffects: unknown,
  adrId: string
): { affects: string[] | undefined; warnings: string[] } {
  if (rawAffects === undefined || rawAffects === null) {
    return { affects: undefined, warnings: [] };
  }

  const warnings: string[] = [];
  if (!Array.isArray(rawAffects)) {
    const msg = `Invalid "affects" field in ${adrId}: expected an array of glob strings.`;
    warnings.push(msg);
    console.warn(msg);
    return { affects: [], warnings };
  }

  const normalized: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rawAffects.length; i++) {
    const entry = rawAffects[i];
    if (typeof entry !== 'string') {
      const msg = `Invalid "affects" entry at index ${i} in ${adrId}: expected string, got ${typeof entry}.`;
      warnings.push(msg);
      console.warn(msg);
      continue;
    }
    const clean = entry
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\.\//, '')
      .replace(/^\/+/, '');
    if (!clean) {
      const msg = `Empty "affects" glob entry at index ${i} in ${adrId}.`;
      warnings.push(msg);
      console.warn(msg);
      continue;
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }

  return { affects: normalized, warnings };
}

export function parseADRContent(content: string, fallbackId?: string): ParsedADR {
  let frontmatterData: any = {};
  let bodyContent = content;

  // Extract YAML frontmatter
  const fmRegex = /^---\r?\n([\s\S]*?)\r?\n---/;
  const fmMatch = content.match(fmRegex);
  
  if (fmMatch) {
    try {
      const parsedYaml = yaml.load(fmMatch[1]);
      if (typeof parsedYaml === 'object' && parsedYaml !== null) {
        frontmatterData = parsedYaml;
      }
    } catch (e) {
      console.warn('Failed to parse YAML frontmatter:', e);
    }
    bodyContent = content.slice(fmMatch[0].length).trim();
  }

  // Extract title with precedence: frontmatter -> H1 heading -> metadata line -> filename slug -> default
  let title = '';
  let titleSource: TitleSource = 'default';

  if (frontmatterData.title !== undefined && frontmatterData.title !== null && String(frontmatterData.title).trim() !== '') {
    title = String(frontmatterData.title).trim();
    titleSource = 'frontmatter';
  } else {
    const titleMatch = bodyContent.match(/^#\s+(.+)$/m);
    if (titleMatch && titleMatch[1].trim() !== '') {
      title = titleMatch[1].trim();
      titleSource = 'heading';
    } else {
      const featureMatch = bodyContent.match(/^[ \t]*(?:[-*]\s*)?Feature Name\s*:\s*(.+)$/im);
      if (featureMatch && featureMatch[1].trim() !== '') {
        title = featureMatch[1].trim();
        titleSource = 'metadata-line';
      } else if (fallbackId && fallbackId.trim() !== '') {
        title = fallbackId.trim();
        titleSource = 'slug';
      } else {
        title = 'Untitled ADR';
        titleSource = 'default';
      }
    }
  }

  // Determine ID
  const id = frontmatterData.id || fallbackId || `ADR-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  // Process Status with Aliases, Normalization, and Source Tracking
  let status: ADRStatus = 'accepted';
  let statusSource: StatusSource = 'default';

  const rawFmStatus = frontmatterData.status ?? frontmatterData.stage ?? frontmatterData.state;
  if (rawFmStatus !== undefined && rawFmStatus !== null && String(rawFmStatus).trim() !== '') {
    status = mapStatus(String(rawFmStatus)) ?? 'accepted';
    statusSource = 'frontmatter';
  } else {
    const statusSection = extractSection(bodyContent, ['Status']);
    const firstNonEmptyLine = statusSection
      ? statusSection.split(/\r?\n/).map((l) => l.trim()).find(Boolean)
      : undefined;
    const sectionMapped = firstNonEmptyLine ? mapStatus(firstNonEmptyLine) : null;

    if (sectionMapped) {
      status = sectionMapped;
      statusSource = 'section';
    } else {
      const lineMatch = bodyContent.match(/^[ \t]*(?:[-*]\s*)?(?:\*\*)?Status(?:\*\*)?\s*:\s*(.+)$/im);
      const lineMapped = lineMatch ? mapStatus(lineMatch[1]) : null;
      if (lineMapped) {
        status = lineMapped;
        statusSource = 'line';
      }
    }
  }

  // Process Dependencies with Aliases (Hard edges)
  let rawDependsOn: unknown = frontmatterData.depends_on || frontmatterData['depends-on'] || frontmatterData.dependencies || frontmatterData.requires || [];
  if (!Array.isArray(rawDependsOn)) {
    rawDependsOn = [rawDependsOn];
  }
  const dependsOn: string[] = Array.from(
    new Set((rawDependsOn as unknown[]).map((d) => String(d).trim()).filter(Boolean))
  );

  // Process Supersedes with Aliases (Hard edges)
  let rawSupersedes: unknown = frontmatterData.supersedes || frontmatterData.replaces || [];
  if (!Array.isArray(rawSupersedes)) {
    rawSupersedes = [rawSupersedes];
  }
  const supersedesSet = new Set<string>(
    (rawSupersedes as unknown[]).map((s) => String(s).trim()).filter(Boolean)
  );

  let rawSupersededBy: unknown = frontmatterData['superseded-by'] ?? frontmatterData.superseded_by ?? [];
  if (!Array.isArray(rawSupersededBy)) {
    rawSupersededBy = [rawSupersededBy];
  }
  const supersededBy = Array.from(
    new Set((rawSupersededBy as unknown[]).map((s) => String(s).trim()).filter(Boolean))
  );

  const edges: ADREdgeRef[] = [];
  const hardTargets = new Set<string>();

  for (const depId of dependsOn) {
    hardTargets.add(depId);
    edges.push({
      targetId: depId,
      kind: 'hard',
      source: 'frontmatter:depends_on',
      rawText: `depends_on: ${depId}`,
    });
  }

  for (const supId of supersedesSet) {
    hardTargets.add(supId);
    edges.push({
      targetId: supId,
      kind: 'succession',
      source: 'frontmatter:supersedes',
      rawText: `supersedes: ${supId}`,
    });
  }

  for (const supById of supersededBy) {
    hardTargets.add(supById);
    edges.push({
      targetId: supById,
      kind: 'succession',
      source: 'frontmatter:superseded-by',
      rawText: `superseded-by: ${supById}`,
    });
  }

  // Explicit prose succession in Status section or Status line (Succession edges)
  if (bodyContent) {
    const extractProseTarget = (rawTail: string): string => {
      const trimmed = rawTail.trim().replace(/[.,;]+$/, '').trim();
      const mdLink = trimmed.match(/^\[([^\]]+)\]\(([^)\r\n]+)\)/);
      if (mdLink) {
        const href = mdLink[2].trim();
        if (!/^(?:https?:|mailto:|tel:|ftp:|\/\/|#)/i.test(href)) {
          return href;
        }
        return mdLink[1].trim();
      }
      const bracketId = trimmed.match(/^\[([^\]]+)\]/);
      if (bracketId) {
        return bracketId[1].trim();
      }
      const idToken = trimmed.match(/^((?:ADR|KEP)[-\s]?\d[\w-]*)/i);
      if (idToken) {
        return idToken[1].replace(/\s+/g, '-');
      }
      return trimmed;
    };

    const statusSectionText = extractSection(bodyContent, ['Status']);
    const statusLineMatch = bodyContent.match(/^[ \t]*(?:[-*]\s*)?(?:\*\*)?Status(?:\*\*)?\s*:\s*(.+)$/im);
    const statusCandidates = [statusSectionText, statusLineMatch?.[1] ?? ''].filter(Boolean).join('\n');

    if (statusCandidates) {
      const supByRegex = /(?:^|\s)((?:Superseded|Replaced)\s+by\s+([^\r\n]+))/gim;
      let m: RegExpExecArray | null;
      while ((m = supByRegex.exec(statusCandidates)) !== null) {
        const targetId = extractProseTarget(m[2]);
        if (targetId && !supersededBy.includes(targetId)) {
          supersededBy.push(targetId);
          hardTargets.add(targetId);
          edges.push({
            targetId,
            kind: 'succession',
            source: 'status:superseded-by',
            rawText: m[1].trim(),
          });
        }
      }

      const supRegex = /(?:^|\s)(Supersedes\s+([^\r\n]+))/gim;
      while ((m = supRegex.exec(statusCandidates)) !== null) {
        const targetId = extractProseTarget(m[2]);
        if (targetId && !supersedesSet.has(targetId)) {
          supersedesSet.add(targetId);
          hardTargets.add(targetId);
          edges.push({
            targetId,
            kind: 'succession',
            source: 'status:supersedes',
            rawText: m[1].trim(),
          });
        }
      }
    }

    const statusSupersedesRegex = /^\s*(?:[-*]\s*)?(Supersedes\s+(ADR-[\w-]+))\b/gim;
    let supMatch: RegExpExecArray | null;
    while ((supMatch = statusSupersedesRegex.exec(bodyContent)) !== null) {
      const targetId = supMatch[2];
      if (!supersedesSet.has(targetId)) {
        supersedesSet.add(targetId);
        hardTargets.add(targetId);
        edges.push({
          targetId,
          kind: 'succession',
          source: 'status:supersedes',
          rawText: supMatch[1].trim(),
        });
      }
    }
  }

  const supersedes = Array.from(supersedesSet);

  // Extract soft reference edges from markdown body links and ID tokens
  if (bodyContent) {
    const linkRegex = /(?:\[ADR-[\w-]+\]|\(\.\/[\w-]+[^)]*\))/gi;
    const matches = bodyContent.match(linkRegex);
    const seenSoft = new Set<string>();
    if (matches) {
      for (const m of matches) {
        let targetId: string | null = null;
        let source: 'body:id' | 'body:link' = 'body:id';

        if (/^\[ADR-/i.test(m)) {
          targetId = m.substring(1, m.length - 1);
          source = 'body:id';
        } else if (m.startsWith('(./')) {
          const numMatch = m.match(/\(\.\/([^/.)]+)/);
          if (numMatch) {
            targetId = `ADR-${numMatch[1]}`;
            source = 'body:link';
          }
        }

        if (targetId && !hardTargets.has(targetId) && !seenSoft.has(targetId)) {
          seenSoft.add(targetId);
          edges.push({
            targetId,
            kind: 'soft',
            source,
            rawText: m,
          });
        }
      }
    }
  }

  const { affects, warnings: affectsWarnings } = parseAffectsField(frontmatterData.affects, id);

  const frontmatter: ADRFrontmatter = {
    id: id,
    title: title,
    status: status,
    statusSource,
    date: frontmatterData.date || new Date().toISOString().split('T')[0],
    deciders: frontmatterData.deciders,
    tags: frontmatterData.tags,
    depends_on: dependsOn,
    supersedes: supersedes,
    superseded_by: supersededBy,
    conflicts_with: frontmatterData.conflicts_with,
    ...(affects !== undefined ? { affects } : {}),
  };

  const context = extractSection(bodyContent, ['Context', 'Problem Statement']);
  const decision = extractSection(bodyContent, ['Decision', 'Resolution']);
  const consequencesText = extractSection(bodyContent, ['Consequences', 'Pros and Cons', 'Pros & Cons']);
  const consequences = parseConsequences(consequencesText);

  return {
    frontmatter,
    context,
    decision,
    consequences,
    rawContent: content,
    titleSource,
    statusSource,
    edges,
    ...(affectsWarnings.length > 0 ? { warnings: affectsWarnings } : {}),
  };
}

/**
 * Derives a deterministic fallback ADR ID from a file path or filename.
 * Generic filenames (README.md, index.md) use their parent directory name when available.
 */
export function deriveFallbackId(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  const fileName = parts[parts.length - 1] ?? '';
  const baseName = fileName.replace(/\.(md|mdx|markdown)$/i, '');
  const lower = baseName.toLowerCase();

  if ((lower === 'readme' || lower === 'index') && parts.length >= 2) {
    const parentDir = parts[parts.length - 2];
    if (parentDir && parentDir !== '.' && parentDir !== '..') {
      return parentDir;
    }
  }

  const numMatch = baseName.match(/^(\d+)/);
  if (numMatch) {
    return `ADR-${numMatch[1]}`;
  }
  return baseName;
}

/**
 * Disambiguates colliding ADR IDs in-place by appending `::relativePath`
 * (and `#n` if still needed). Returns the count of files whose initial ID collided.
 */
export function disambiguateDuplicateIds(parsedADRs: ParsedADR[]): { duplicateIdsCount: number } {
  const initialIdCounts = new Map<string, number>();
  for (const adr of parsedADRs) {
    const id = adr.frontmatter.id;
    initialIdCounts.set(id, (initialIdCounts.get(id) || 0) + 1);
  }

  let duplicateIdsCount = 0;
  const usedIds = new Set<string>();

  for (const adr of parsedADRs) {
    const initialId = adr.frontmatter.id;
    if ((initialIdCounts.get(initialId) || 0) > 1) {
      duplicateIdsCount++;
    }

    let finalId = initialId;
    if (usedIds.has(finalId)) {
      const pathLabel = adr.filePath || 'unknown';
      finalId = `${initialId}::${pathLabel}`;
      let suffix = 1;
      while (usedIds.has(finalId)) {
        finalId = `${initialId}::${pathLabel}#${suffix++}`;
      }
      adr.frontmatter.id = finalId;
    }

    usedIds.add(finalId);
  }

  return { duplicateIdsCount };
}

export interface LinkResolutionOptions {
  baseDir?: string;
  existingFiles?: Iterable<string>;
  repoFiles?: Iterable<string>;
  analyzedFolders?: string[];
  fileExists?: (relativePath: string) => boolean;
}

const NON_DECISION_ASSET_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.pdf',
  '.drawio', '.puml', '.css', '.js', '.ts', '.json', '.yaml', '.yml',
]);

function normalizePosixPath(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') {
        resolved.pop();
      } else {
        resolved.push('..');
      }
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function resolveRelativePosixPath(sourceFilePath: string, target: string): string {
  if (target.startsWith('/')) {
    return normalizePosixPath(target.slice(1));
  }
  const sourceNorm = normalizePosixPath(sourceFilePath);
  const lastSlash = sourceNorm.lastIndexOf('/');
  const sourceDir = lastSlash >= 0 ? sourceNorm.slice(0, lastSlash) : '';
  return normalizePosixPath(sourceDir ? `${sourceDir}/${target}` : target);
}

function createFileExistsChecker(options?: LinkResolutionOptions): (relPath: string) => boolean {
  const combinedExisting: string[] = [];
  const existingDirs = new Set<string>();

  const addEntry = (rawPath: string) => {
    const norm = normalizePosixPath(rawPath).toLowerCase();
    if (!norm) return;
    combinedExisting.push(norm);
    const parts = norm.split('/');
    for (let i = 1; i < parts.length; i++) {
      existingDirs.add(parts.slice(0, i).join('/'));
    }
  };

  if (options?.existingFiles) {
    for (const f of options.existingFiles) addEntry(f);
  }
  if (options?.repoFiles) {
    for (const f of options.repoFiles) addEntry(f);
  }

  const existingSet = combinedExisting.length > 0 ? new Set(combinedExisting) : null;

  let nodeFs: { existsSync: (p: string) => boolean } | undefined;
  let nodePath: { resolve: (...args: string[]) => string } | undefined;
  if (options?.baseDir && typeof process !== 'undefined') {
    const proc = process as unknown as { getBuiltinModule?: (id: string) => unknown };
    if (typeof proc.getBuiltinModule === 'function') {
      nodeFs = proc.getBuiltinModule('fs') as typeof nodeFs;
      nodePath = proc.getBuiltinModule('path') as typeof nodePath;
    }
  }

  return (relPath: string): boolean => {
    if (relPath.startsWith('..')) return false;
    const norm = normalizePosixPath(relPath).toLowerCase().replace(/\/+$/, '');
    if (options?.fileExists && options.fileExists(relPath)) return true;
    if (existingSet && (existingSet.has(norm) || existingDirs.has(norm))) return true;
    if (options?.baseDir && nodeFs && nodePath) {
      try {
        return nodeFs.existsSync(nodePath.resolve(options.baseDir, relPath));
      } catch {
        return false;
      }
    }
    return false;
  };
}

function isOutsideAnalyzedFolders(resolvedPath: string, analyzedFolders?: string[]): boolean {
  if (!analyzedFolders || analyzedFolders.length === 0) return false;
  const normTarget = normalizePosixPath(resolvedPath).toLowerCase().replace(/\/+$/, '');
  for (const folder of analyzedFolders) {
    const normFolder = normalizePosixPath(folder).toLowerCase().replace(/\/+$/, '');
    if (!normFolder || normFolder === '.') return false;
    if (normTarget === normFolder || normTarget.startsWith(`${normFolder}/`)) {
      return false;
    }
  }
  return true;
}

function stripBodyFrontmatter(rawContent: string): string {
  const fmMatch = rawContent.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return fmMatch ? rawContent.slice(fmMatch[0].length) : rawContent;
}

function parseLinkTarget(rawInner: string): string {
  let inner = rawInner.trim();
  while (inner.startsWith('(')) {
    inner = inner.slice(1).trim();
  }
  if (inner.startsWith('<')) {
    const closeIdx = inner.indexOf('>');
    if (closeIdx > 0) {
      inner = inner.slice(1, closeIdx).trim();
    }
  } else {
    inner = inner.replace(/\s+(?:"[^"]*"|'[^']*')\s*$/, '').trim();
  }
  return inner;
}

function registerAliasesForAdr(adr: ParsedADR, aliasToAdrs: Map<string, Set<ParsedADR>>): void {
  const addAlias = (alias: string) => {
    const key = alias.trim().toLowerCase();
    if (!key) return;
    let set = aliasToAdrs.get(key);
    if (!set) {
      set = new Set<ParsedADR>();
      aliasToAdrs.set(key, set);
    }
    set.add(adr);
  };

  const id = adr.frontmatter.id;
  addAlias(id);

  if (adr.kepNumber !== undefined && adr.kepNumber !== null && String(adr.kepNumber).trim() !== '') {
    const kepNumStr = String(adr.kepNumber).trim();
    addAlias(kepNumStr);
    addAlias(`kep-${kepNumStr}`);
  }

  // Register numeric-prefix aliases (adr-020, ADR-020, ADR-20, 020, 20) case-insensitively
  const baseId = id.split('::')[0];
  const idNumMatch = baseId.match(/^(?:adr[-_]?)?(\d+)(?:[-_].*)?$/i);
  if (idNumMatch) {
    const rawNum = idNumMatch[1];
    const unpadded = String(parseInt(rawNum, 10));
    addAlias(rawNum);
    addAlias(unpadded);
    addAlias(`adr-${rawNum}`);
    addAlias(`adr-${unpadded}`);
  }
}

function resolveAliasToken(
  token: string,
  aliasToAdrs: Map<string, Set<ParsedADR>>
): { status: 'resolved'; resolvedId: string } | { status: 'ambiguous' } | { status: 'broken' } {
  const lower = token.trim().toLowerCase().replace(/^(adr|kep)\s+(\d+)$/i, '$1-$2');
  let matches = aliasToAdrs.get(lower);

  if (!matches) {
    const numMatch = lower.match(/^(adr|kep)[-_]?(\d+)$/i);
    if (numMatch) {
      const unpadded = `${numMatch[1].toLowerCase()}-${parseInt(numMatch[2], 10)}`;
      matches = aliasToAdrs.get(unpadded);
    }
  }

  if (!matches || matches.size === 0) {
    return { status: 'broken' };
  }
  if (matches.size > 1) {
    return { status: 'ambiguous' };
  }
  const [targetAdr] = matches;
  return { status: 'resolved', resolvedId: targetAdr.frontmatter.id };
}

const COMMON_DOMAIN_TLDS = new Set([
  'com', 'org', 'net', 'io', 'dev', 'edu', 'gov', 'co', 'uk', 'de',
  'jp', 'fr', 'ai', 'app', 'rs', 'me', 'info', 'biz', 'xyz', 'tech', 'cloud',
]);

function isNotAFileLink(target: string): boolean {
  if (!target || target.startsWith('#')) return true;
  if (/^(?:mailto:|tel:)/i.test(target)) return true;
  if (target.includes('::')) return true;
  if (/^www\.[a-z0-9-]+/i.test(target)) return true;

  // Scheme-less domain-like hostnames (e.g. git.k8s.io/enhancements/..., example.com/spec)
  // Exclude relative paths (./, ../, /) and files with non-TLD extensions (.md, .go, .proto)
  if (!target.startsWith('.') && !target.startsWith('/')) {
    const hostMatch = target.match(/^([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?(?:[/?#]|$)/i);
    if (hostMatch) {
      const host = hostMatch[1];
      const lastLabel = host.split('.').pop()?.toLowerCase() || '';
      if (COMMON_DOMAIN_TLDS.has(lastLabel)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Resolves relative Markdown body links and bare ID mentions across a batch of
 * parsed ADRs, classifying each as `resolved`, `non-decision`, `outside-scope`,
 * `ambiguous`, `external`, `not-a-file-link`, or `broken`.
 */
const KEP_PLACEHOLDER_VALUES = new Set([
  'todo',
  'tbd',
  'n/a',
  'na',
  'none',
  'null',
  'nil',
  'unknown',
  '-',
  '\u2014',
  '?',
  'to be determined',
]);

function sanitizeKepListValue(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  let val = String(raw).trim();
  let prev: string;
  do {
    prev = val;
    val = val.trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2) ||
      (val.startsWith('`') && val.endsWith('`') && val.length >= 2) ||
      (val.startsWith('(') && val.endsWith(')') && val.length >= 2)
    ) {
      val = val.slice(1, -1).trim();
    }
  } while (val !== prev);

  const mdLink = val.match(/^\[[^\]]*\]\(([^)\r\n]+)\)$/);
  if (mdLink) {
    val = mdLink[1].trim();
  } else if (val.startsWith('[') && val.endsWith(']') && !val.includes('](')) {
    val = val.slice(1, -1).trim();
  }
  if (!val || KEP_PLACEHOLDER_VALUES.has(val.toLowerCase())) {
    return null;
  }
  return val;
}

function isProseReference(target: string): boolean {
  const trimmed = target.trim();
  if (!trimmed) return false;
  // Contains whitespace and does not look like a relative file path with extension
  if (/\s/.test(trimmed) && !/\.(?:md|mdx|markdown|yaml|yml|go|ts|js|py|rs|proto)$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function toStringArray(val: unknown): string[] {
  if (val === undefined || val === null) return [];
  const arr = Array.isArray(val) ? val : [val];
  return arr
    .map((item) => sanitizeKepListValue(item))
    .filter((item): item is string => item !== null);
}

function isKepPathOrId(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes('/')) return true;
  if (/\.(?:md|mdx|markdown|ya?ml)$/i.test(trimmed)) return true;
  if (/^kep[-\s_]*\d+/i.test(trimmed)) return true;
  if (/^\d+(?:[-_][a-z0-9._-]+)*$/i.test(trimmed)) return true;
  return false;
}

function normalizeFlowCollectionIndentation(content: string): string {
  const lines = content.split(/\r?\n/);
  let inFlowSeq = false;
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!inFlowSeq) {
        if (/^[a-z0-9_-]+\s*:\s*\[(?![^\]]*\]).*$/i.test(trimmed)) {
          inFlowSeq = true;
        }
        return line;
      }
      if (/^\]/.test(line)) {
        inFlowSeq = false;
        return `  ${line}`;
      }
      if (trimmed.endsWith(']')) {
        inFlowSeq = false;
      }
      return line;
    })
    .join('\n');
}

function extractKepFieldsFallback(content: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const lines = content.split(/\r?\n/);
  const listFields = new Set(['replaces', 'superseded-by', 'see-also']);
  const scalarFields = new Set(['title', 'status', 'kep-number', 'owning-sig']);
  let currentList: string[] | null = null;
  let inFlow = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (inFlow && currentList) {
      if (trimmed.startsWith(']')) {
        inFlow = false;
        currentList = null;
        continue;
      }
      const cleaned = trimmed.replace(/,$/, '').replace(/^["']|["']$/g, '').trim();
      if (cleaned) currentList.push(cleaned);
      if (trimmed.endsWith(']')) {
        inFlow = false;
        currentList = null;
      }
      continue;
    }

    const kv = rawLine.match(/^([a-z0-9_-]+)\s*:\s*(.*)$/i);
    if (kv && !rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
      currentList = null;
      const key = kv[1].toLowerCase();
      const val = kv[2].replace(/\s+#.*$/, '').trim();
      if (scalarFields.has(key) && val) {
        const unquoted = val.replace(/^["']|["']$/g, '');
        out[key] = key === 'kep-number' && /^\d+$/.test(unquoted) ? Number(unquoted) : unquoted;
      } else if (listFields.has(key)) {
        const arr: string[] = [];
        out[key] = arr;
        if (val.startsWith('[') && val.endsWith(']')) {
          const inner = val.slice(1, -1).trim();
          if (inner) {
            for (const part of inner.split(',')) {
              const item = part.trim().replace(/^["']|["']$/g, '');
              if (item) arr.push(item);
            }
          }
        } else if (val === '[') {
          inFlow = true;
          currentList = arr;
        } else if (!val) {
          currentList = arr;
        }
      }
    } else if (currentList && trimmed.startsWith('-')) {
      const item = trimmed.slice(1).replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
      if (item) currentList.push(item);
    }
  }
  return out;
}

/**
 * Applies metadata from a sibling `kep.yaml` file onto a parsed KEP README.
 */
export function applyKepMetadata(
  parsed: ParsedADR,
  kepYamlContent: string,
  kepYamlPath?: string
): void {
  let kepData: Record<string, unknown> | null = null;
  try {
    const loaded = yaml.load(kepYamlContent);
    if (typeof loaded === 'object' && loaded !== null) {
      kepData = loaded as Record<string, unknown>;
    }
  } catch (e) {
    const targetPath =
      kepYamlPath ||
      (parsed.filePath ? parsed.filePath.replace(/\\/g, '/').replace(/[^/]+$/, 'kep.yaml') : 'kep.yaml');
    const rawReason =
      (e as { reason?: string })?.reason ||
      (e instanceof Error ? e.message.split('\n')[0] : String(e));
    const reason = rawReason.replace(/\s+/g, ' ').trim() || 'YAML parse error';
    console.warn(`Warning: failed to parse ${targetPath}: ${reason}`);
    parsed.kepYamlParseFailure = { path: targetPath, reason };

    try {
      const normalized = yaml.load(normalizeFlowCollectionIndentation(kepYamlContent));
      if (typeof normalized === 'object' && normalized !== null) {
        kepData = normalized as Record<string, unknown>;
      }
    } catch {
      kepData = extractKepFieldsFallback(kepYamlContent);
    }
  }
  if (!kepData) return;

  if (kepData.title !== undefined && kepData.title !== null && String(kepData.title).trim() !== '') {
    parsed.frontmatter.title = String(kepData.title).trim();
    parsed.titleSource = 'kep-yaml';
  }

  if (kepData.status !== undefined && kepData.status !== null && String(kepData.status).trim() !== '') {
    const mapped = mapStatus(String(kepData.status));
    if (mapped) {
      parsed.frontmatter.status = mapped;
      parsed.frontmatter.statusSource = 'kep-yaml';
      parsed.statusSource = 'kep-yaml';
    }
  }

  const owningSig = kepData['owning-sig'];
  if (typeof owningSig === 'string' && owningSig.trim() !== '') {
    const existingTags = parsed.frontmatter.tags ?? [];
    if (!existingTags.includes(owningSig.trim())) {
      parsed.frontmatter.tags = [...existingTags, owningSig.trim()];
    }
  }

  const kepNum = kepData['kep-number'];
  if (kepNum !== undefined && kepNum !== null && String(kepNum).trim() !== '') {
    parsed.kepNumber = typeof kepNum === 'number' ? kepNum : String(kepNum).trim();
  }

  const edges = parsed.edges ?? [];
  const supersedesSet = new Set<string>(parsed.frontmatter.supersedes ?? []);
  const existingTargets = new Set<string>(edges.map((e) => `${e.source}:${e.targetId}`));

  const addKepEdges = (
    rawList: unknown,
    kind: 'succession' | 'soft',
    source: 'kep:replaces' | 'kep:superseded-by' | 'kep:see-also',
    fieldName: string
  ) => {
    for (const target of toStringArray(rawList)) {
      if (/^(?:https?:|mailto:|tel:|ftp:|\/\/|#)/i.test(target) || isNotAFileLink(target)) {
        continue;
      }
      if ((source === 'kep:replaces' || source === 'kep:superseded-by') && !isKepPathOrId(target)) {
        const rawLinkText = `${fieldName}: ${target}`;
        if (!parsed.links) parsed.links = [];
        if (!parsed.links.some((l) => l.classification === 'non-kep-value' && l.rawLinkText === rawLinkText)) {
          parsed.links.push({
            rawLinkText,
            targetPath: target,
            classification: 'non-kep-value',
          });
        }
        continue;
      }
      if (!existingTargets.has(`${source}:${target}`)) {
        existingTargets.add(`${source}:${target}`);
        edges.push({
          targetId: target,
          kind,
          source,
          rawText: `${fieldName}: ${target}`,
        });
      }
      if (source === 'kep:replaces') {
        supersedesSet.add(target);
      } else if (source === 'kep:superseded-by') {
        if (!parsed.frontmatter.superseded_by) parsed.frontmatter.superseded_by = [];
        if (!parsed.frontmatter.superseded_by.includes(target)) {
          parsed.frontmatter.superseded_by.push(target);
        }
      }
    }
  };

  addKepEdges(kepData.replaces, 'succession', 'kep:replaces', 'replaces');
  addKepEdges(kepData['superseded-by'], 'succession', 'kep:superseded-by', 'superseded-by');
  addKepEdges(kepData['see-also'], 'soft', 'kep:see-also', 'see-also');

  parsed.edges = edges;
  parsed.frontmatter.supersedes = Array.from(supersedesSet);
}

function resolveKepTarget(
  rawTarget: string,
  pathToId: Map<string, string>,
  aliasToAdrs: Map<string, Set<ParsedADR>>
): string | null {
  const cleaned = rawTarget.split('#')[0].split('?')[0].trim();
  if (!cleaned) return null;

  const norm = normalizePosixPath(cleaned.replace(/^\/+/, '')).toLowerCase();
  const candidates = [norm];
  if (norm.startsWith('keps/')) {
    candidates.push(norm.slice('keps/'.length));
  } else {
    candidates.push(`keps/${norm}`);
  }

  for (const cand of candidates) {
    const trimmed = cand.replace(/\/+$/, '');
    const byPath =
      pathToId.get(cand) ??
      pathToId.get(`${cand}.md`) ??
      pathToId.get(`${trimmed}/readme.md`);
    if (byPath) return byPath;
  }

  const byAlias = resolveAliasToken(cleaned, aliasToAdrs);
  if (byAlias.status === 'resolved') return byAlias.resolvedId;

  const slugMatch = norm.match(/([^/]+?)(?:\/readme\.md|\.md)?$/);
  if (slugMatch) {
    const bySlug = resolveAliasToken(slugMatch[1], aliasToAdrs);
    if (bySlug.status === 'resolved') return bySlug.resolvedId;
  }

  return null;
}

export function resolveBatchLinks(parsedADRs: ParsedADR[], options?: LinkResolutionOptions): void {
  const pathToId = new Map<string, string>();
  const aliasToAdrs = new Map<string, Set<ParsedADR>>();

  for (const adr of parsedADRs) {
    registerAliasesForAdr(adr, aliasToAdrs);
    if (!adr.filePath) continue;
    const norm = normalizePosixPath(adr.filePath).toLowerCase();
    pathToId.set(norm, adr.frontmatter.id);
    const noExt = norm.replace(/\.(md|mdx|markdown)$/i, '');
    if (!pathToId.has(noExt)) {
      pathToId.set(noExt, adr.frontmatter.id);
    }
  }

  const fileExists = createFileExistsChecker(options);
  const bareIdRegex = /\[(ADR-[\w-]+)\](?!\()/gi;

  const extractMarkdownLinksAndBareIds = (markdownBody: string): { links: string[]; bareIds: string[] } => {
    const links: string[] = [];
    const bareIds: string[] = [];
    const tokens = marked.lexer(markdownBody);

    const visit = (tok: Token): void => {
      if (tok.type === 'code' || tok.type === 'codespan' || tok.type === 'html') {
        return;
      }
      if (tok.type === 'link') {
        if (typeof tok.href === 'string' && tok.href.trim().length > 0) {
          links.push(tok.href);
        }
        return;
      }
      if (tok.type === 'text') {
        const textTok = tok as Token & { tokens?: Token[]; text?: string };
        if (Array.isArray(textTok.tokens) && textTok.tokens.length > 0) {
          for (const child of textTok.tokens) visit(child);
        } else if (typeof textTok.text === 'string') {
          let idMatch: RegExpExecArray | null;
          bareIdRegex.lastIndex = 0;
          while ((idMatch = bareIdRegex.exec(textTok.text)) !== null) {
            bareIds.push(idMatch[1]);
          }
        }
        return;
      }
      const anyTok = tok as unknown as {
        tokens?: Token[];
        items?: Token[];
        header?: Array<{ tokens?: Token[] }>;
        rows?: Array<Array<{ tokens?: Token[] }>>;
      };
      if (Array.isArray(anyTok.tokens)) {
        for (const child of anyTok.tokens) visit(child);
      }
      if (Array.isArray(anyTok.items)) {
        for (const item of anyTok.items) visit(item);
      }
      if (Array.isArray(anyTok.header)) {
        for (const cell of anyTok.header) {
          if (Array.isArray(cell.tokens)) {
            for (const child of cell.tokens) visit(child);
          }
        }
      }
      if (Array.isArray(anyTok.rows)) {
        for (const row of anyTok.rows) {
          for (const cell of row) {
            if (Array.isArray(cell.tokens)) {
              for (const child of cell.tokens) visit(child);
            }
          }
        }
      }
    };

    for (const token of tokens) {
      visit(token);
    }

    return { links, bareIds };
  };

  for (const adr of parsedADRs) {
    const nonLinkEdges = (adr.edges || []).filter(
      (e) => e.source !== 'body:link' && e.source !== 'body:id'
    );
    const keptNonLinkEdges: ADREdgeRef[] = [];
    const classifiedLinks: ClassifiedLink[] = (adr.links || []).filter(
      (l) => l.classification === 'non-kep-value'
    );
    const resolvedSupersedes = new Set<string>();
    const resolvedSupersededBy = new Set<string>();
    const sourcePathForSuccession = adr.filePath || '';
    for (const edge of nonLinkEdges) {
      if (edge.source.startsWith('kep:')) {
        const resolved = resolveKepTarget(edge.targetId, pathToId, aliasToAdrs);
        if (resolved && resolved !== adr.frontmatter.id) {
          edge.targetId = resolved;
        } else if (edge.source === 'kep:see-also' && isProseReference(edge.targetId)) {
          classifiedLinks.push({
            rawLinkText: edge.rawText || edge.targetId,
            targetPath: edge.targetId,
            classification: 'unresolvable-prose',
          });
          continue;
        }
        if (edge.source === 'kep:replaces') {
          resolvedSupersedes.add(edge.targetId);
        } else if (edge.source === 'kep:superseded-by') {
          resolvedSupersededBy.add(edge.targetId);
        }
        keptNonLinkEdges.push(edge);
      } else if (edge.source === 'status:supersedes' || edge.source === 'status:superseded-by') {
        let resolved = resolveKepTarget(edge.targetId, pathToId, aliasToAdrs);
        if (!resolved && sourcePathForSuccession) {
          const rel = resolveRelativePosixPath(sourcePathForSuccession, edge.targetId).toLowerCase();
          resolved = pathToId.get(rel) ?? pathToId.get(`${rel}.md`) ?? null;
        }
        const prevTarget = edge.targetId;
        if (resolved && resolved !== adr.frontmatter.id) {
          edge.targetId = resolved;
        }
        if (edge.source === 'status:supersedes') {
          if (resolved && adr.frontmatter.supersedes) {
            adr.frontmatter.supersedes = adr.frontmatter.supersedes.map((s) =>
              s === prevTarget ? resolved! : s
            );
          }
          resolvedSupersedes.add(edge.targetId);
        } else {
          if (resolved && adr.frontmatter.superseded_by) {
            adr.frontmatter.superseded_by = adr.frontmatter.superseded_by.map((s) =>
              s === prevTarget ? resolved! : s
            );
          }
          resolvedSupersededBy.add(edge.targetId);
        }
        keptNonLinkEdges.push(edge);
      } else {
        keptNonLinkEdges.push(edge);
      }
    }
    if (resolvedSupersedes.size > 0) {
      const existingHardNonKep = (adr.frontmatter.supersedes || []).filter(
        (s) => !nonLinkEdges.some((e) => e.source === 'kep:replaces' && e.rawText?.endsWith(`: ${s}`))
      );
      adr.frontmatter.supersedes = Array.from(new Set([...existingHardNonKep, ...resolvedSupersedes]));
    }
    if (resolvedSupersededBy.size > 0) {
      const existingNonKep = (adr.frontmatter.superseded_by || []).filter(
        (s) => !nonLinkEdges.some((e) => e.source === 'kep:superseded-by' && e.rawText?.endsWith(`: ${s}`))
      );
      adr.frontmatter.superseded_by = Array.from(new Set([...existingNonKep, ...resolvedSupersededBy]));
    }
    const seenTargets = new Set<string>(keptNonLinkEdges.map((e) => e.targetId));
    const resolvedEdges: ADREdgeRef[] = [...keptNonLinkEdges];

    const body = stripBodyFrontmatter(adr.rawContent || '');
    const sourcePath = adr.filePath || '';
    const { links: extractedLinks, bareIds: extractedBareIds } = extractMarkdownLinksAndBareIds(body);

    for (const rawInner of extractedLinks) {
      const rawLinkText = `(${rawInner})`;
      const targetWithFragment = parseLinkTarget(rawInner);

      if (/^(?:https?:|ftp:|\/\/)/i.test(targetWithFragment)) {
        classifiedLinks.push({
          rawLinkText,
          targetPath: targetWithFragment,
          classification: 'external',
        });
        continue;
      }

      if (isNotAFileLink(targetWithFragment)) {
        classifiedLinks.push({
          rawLinkText,
          targetPath: targetWithFragment,
          classification: 'not-a-file-link',
        });
        continue;
      }

      const cleanTarget = targetWithFragment.split('#')[0].split('?')[0].trim();
      if (!cleanTarget) {
        classifiedLinks.push({
          rawLinkText,
          targetPath: targetWithFragment,
          classification: 'not-a-file-link',
        });
        continue;
      }

      const resolvedPath = resolveRelativePosixPath(sourcePath, cleanTarget);
      const lower = resolvedPath.toLowerCase();
      const trimmedDir = lower.replace(/\/+$/, '');

      const resolvedId =
        pathToId.get(lower) ??
        pathToId.get(`${lower}.md`) ??
        pathToId.get(`${lower}.mdx`) ??
        pathToId.get(`${lower}.markdown`) ??
        pathToId.get(`${trimmedDir}/readme.md`) ??
        pathToId.get(`${trimmedDir}/index.md`) ??
        (!cleanTarget.includes('/')
          ? (() => {
              const aliasRes = resolveAliasToken(cleanTarget, aliasToAdrs);
              return aliasRes.status === 'resolved' ? aliasRes.resolvedId : undefined;
            })()
          : /^\/?keps\//i.test(cleanTarget)
            ? (resolveKepTarget(cleanTarget, pathToId, aliasToAdrs) ?? undefined)
            : undefined);

      if (resolvedId) {
        classifiedLinks.push({
          rawLinkText,
          targetPath: resolvedPath,
          classification: 'resolved',
          resolvedId,
        });
        if (resolvedId !== adr.frontmatter.id && !seenTargets.has(resolvedId)) {
          seenTargets.add(resolvedId);
          resolvedEdges.push({
            targetId: resolvedId,
            kind: 'soft',
            source: 'body:link',
            rawText: rawLinkText,
          });
        }
        continue;
      }

      const extMatch = lower.match(/(\.[a-z0-9]+)$/);
      const ext = extMatch ? extMatch[1] : '';
      const hasRepoTree = options?.repoFiles !== undefined;
      let classification: LinkClassification = 'broken';

      const targetExists =
        fileExists(resolvedPath) ||
        (!ext && (fileExists(`${resolvedPath}.md`) || fileExists(`${resolvedPath}.mdx`) || fileExists(`${resolvedPath}.markdown`))) ||
        (!hasRepoTree && Boolean(ext && NON_DECISION_ASSET_EXTS.has(ext)));

      if (targetExists) {
        classification = isOutsideAnalyzedFolders(resolvedPath, options?.analyzedFolders)
          ? 'outside-scope'
          : 'non-decision';
      }

      classifiedLinks.push({
        rawLinkText,
        targetPath: resolvedPath,
        classification,
      });

      if (classification === 'broken' && !seenTargets.has(resolvedPath)) {
        seenTargets.add(resolvedPath);
        resolvedEdges.push({
          targetId: resolvedPath,
          kind: 'soft',
          source: 'body:link',
          rawText: rawLinkText,
        });
      }
    }

    // Resolve bare [ADR-XXX] ID mentions via alias table
    for (const token of extractedBareIds) {
      const rawLinkText = `[${token}]`;
      const resolution = resolveAliasToken(token, aliasToAdrs);

      if (resolution.status === 'resolved') {
        classifiedLinks.push({
          rawLinkText,
          targetPath: token,
          classification: 'resolved',
          resolvedId: resolution.resolvedId,
        });
        if (resolution.resolvedId !== adr.frontmatter.id && !seenTargets.has(resolution.resolvedId)) {
          seenTargets.add(resolution.resolvedId);
          resolvedEdges.push({
            targetId: resolution.resolvedId,
            kind: 'soft',
            source: 'body:id',
            rawText: rawLinkText,
          });
        }
      } else if (resolution.status === 'ambiguous') {
        classifiedLinks.push({
          rawLinkText,
          targetPath: token,
          classification: 'ambiguous',
        });
      } else {
        classifiedLinks.push({
          rawLinkText,
          targetPath: token,
          classification: 'broken',
        });
        if (!seenTargets.has(token)) {
          seenTargets.add(token);
          resolvedEdges.push({
            targetId: token,
            kind: 'soft',
            source: 'body:id',
            rawText: rawLinkText,
          });
        }
      }
    }

    adr.edges = resolvedEdges;
    adr.links = classifiedLinks;
  }
}

export function parseBatchADRs(
  files: Array<{ name: string; content: string; filePath?: string; kepYamlContent?: string }>,
  options?: LinkResolutionOptions
): ParsedADR[] {
  const parsedADRs: ParsedADR[] = [];
  const kepYamlByDir = new Map<string, { path: string; content: string }>();

  for (const file of files) {
    const targetPath = (file.filePath ?? file.name).replace(/\\/g, '/');
    const baseName = targetPath.split('/').pop()?.toLowerCase() ?? '';
    if (baseName === 'kep.yaml' || baseName === 'kep.yml') {
      const dir = targetPath.includes('/') ? targetPath.slice(0, targetPath.lastIndexOf('/')) : '';
      kepYamlByDir.set(dir, { path: targetPath, content: file.content });
    }
  }

  for (const file of files) {
    if (!/\.(md|mdx|markdown)$/i.test(file.name)) {
      continue;
    }

    try {
      const targetPath = file.filePath ?? file.name;
      const fallbackId = deriveFallbackId(targetPath);

      const parsed = parseADRContent(file.content, fallbackId);
      parsed.filePath = targetPath;

      const normPath = targetPath.replace(/\\/g, '/');
      const baseName = normPath.split('/').pop()?.toLowerCase() ?? '';
      const dir = normPath.includes('/') ? normPath.slice(0, normPath.lastIndexOf('/')) : '';
      const kepEntry = baseName === 'readme.md' ? kepYamlByDir.get(dir) : undefined;
      const siblingKepYaml = file.kepYamlContent ?? kepEntry?.content;
      const siblingKepPath =
        kepEntry?.path ?? (dir ? `${dir}/kep.yaml` : 'kep.yaml');
      if (siblingKepYaml) {
        applyKepMetadata(parsed, siblingKepYaml, siblingKepPath);
      }

      parsedADRs.push(parsed);
    } catch (e) {
      console.warn(`Error parsing ADR file ${file.name}:`, e);
    }
  }

  resolveBatchLinks(parsedADRs, options);

  return parsedADRs;
}

interface ADRFrontmatterInput {
  id: string;
  title: string;
  category: 'Infrastructure' | 'Database' | 'AI / Engine' | 'Security';
  status: DecisionStatus;
  timestamp: string;
  dependencies?: string[];
  supersedes?: string;
}

function extractMarkdownSection(content: string, headerName: string): string | null {
  const regex = new RegExp(`##\\s+${headerName}[\\r\\n]+([\\s\\S]*?)(?=(?:\\r?\\n##\\s+(?!#)|$))`, 'i');
  const match = content.match(regex);
  return match ? match[1].trim() : null;
}

export function parseADRMarkdown(fileContent: string, filename?: string): NirnayADR {
  const frontmatterRegex = /^---\s*[\r\n]+([\s\S]*?)[\r\n]+---\s*[\r\n]+([\s\S]*)$/;
  const match = fileContent.match(frontmatterRegex);

  if (!match) {
    throw new Error('Invalid ADR format: Missing YAML frontmatter headers.');
  }

  const rawYaml = match[1];
  const markdownBody = match[2];
  const metadata = yaml.load(rawYaml) as ADRFrontmatterInput;

  const context = extractMarkdownSection(markdownBody, 'Context') || 'No context provided.';
  const decision = extractMarkdownSection(markdownBody, 'Decision') || 'No decision documented.';

  const consequencesRaw = extractMarkdownSection(markdownBody, 'Consequences') || '';

  const extractListMultiple = (content: string, subheaders: string[]): string[] => {
    for (const subheader of subheaders) {
      const regex = new RegExp(`### ${subheader}\\s*[\\r\\n]+([\\s\\S]*?)(?=\\r?\\n### |$)`, 'i');
      const match = content.match(regex);
      if (match) {
        return match[1]
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.startsWith('-'))
          .map(line => line.replace(/^- /, ''));
      }
    }
    return [];
  };

  const pros = extractListMultiple(consequencesRaw, ['Positive', 'Pros', 'Benefits']);
  const cons = extractListMultiple(consequencesRaw, ['Negative', 'Cons', 'Drawbacks']);

  const fallbackId = filename ? filename.replace(/\.(md|markdown)$/i, '') : `ADR-${Math.random().toString(36).substring(2, 8)}`;
  
  return {
    id: metadata.id || fallbackId,
    title: metadata.title || fallbackId,
    category: metadata.category || 'Infrastructure',
    status: metadata.status || 'proposed',
    timestamp: metadata.timestamp || new Date().toISOString().split('T')[0],
    dependencies: metadata.dependencies || [],
    supersedes: metadata.supersedes,
    context,
    decision,
    consequences: { pros, cons },
  };
}
