import fs from 'fs-extra';
import path from 'path';

export const ADR_CANDIDATE_DIRS = [
  'docs/adr',
  'docs/adrs',
  'docs/decisions',
  'adr',
  'adrs',
  'doc/adr',
  'architecture/decisions',
  'decisions',
] as const;

export interface ResolveAdrDirectoryOptions {
  explicitDir?: string;
  adrDirEnv?: string;
  claudeProjectDirEnv?: string;
  cwd?: string;
}

export type AdrResolutionSource =
  | 'explicit'
  | 'ADR_DIR'
  | 'CLAUDE_PROJECT_DIR'
  | 'cwd'
  | 'not-found';

export interface AdrResolutionResult {
  found: boolean;
  dir: string | null;
  rootDir: string;
  source: AdrResolutionSource;
  searchedPaths: string[];
}

function isExistingDirectory(targetPath: string): boolean {
  try {
    return fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Resolves the ADR directory according to precedence:
 * 1. Explicit directory argument
 * 2. ADR_DIR environment variable
 * 3. Auto-discovery inside CLAUDE_PROJECT_DIR (when provided, e.g. MCP server)
 * 4. Auto-discovery inside cwd
 */
export function resolveAdrDirectory(
  options: ResolveAdrDirectoryOptions = {},
): AdrResolutionResult {
  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  const explicitDir = options.explicitDir?.trim();

  if (explicitDir) {
    const resolved = path.resolve(cwd, explicitDir);
    return {
      found: isExistingDirectory(resolved),
      dir: isExistingDirectory(resolved) ? resolved : null,
      rootDir: cwd,
      source: 'explicit',
      searchedPaths: [resolved],
    };
  }

  const adrDirEnv = options.adrDirEnv?.trim();
  if (adrDirEnv) {
    const resolved = path.resolve(cwd, adrDirEnv);
    return {
      found: isExistingDirectory(resolved),
      dir: isExistingDirectory(resolved) ? resolved : null,
      rootDir: cwd,
      source: 'ADR_DIR',
      searchedPaths: [resolved],
    };
  }

  const roots: Array<{ root: string; source: 'CLAUDE_PROJECT_DIR' | 'cwd' }> = [];
  const claudeProjectDir = options.claudeProjectDirEnv?.trim();
  if (claudeProjectDir) {
    const resolvedClaude = path.resolve(claudeProjectDir);
    roots.push({ root: resolvedClaude, source: 'CLAUDE_PROJECT_DIR' });
    if (resolvedClaude !== cwd) {
      roots.push({ root: cwd, source: 'cwd' });
    }
  } else {
    roots.push({ root: cwd, source: 'cwd' });
  }

  const searchedPaths: string[] = [];
  for (const { root, source } of roots) {
    for (const candidate of ADR_CANDIDATE_DIRS) {
      const candidatePath = path.join(root, candidate);
      searchedPaths.push(candidatePath);
      if (isExistingDirectory(candidatePath)) {
        return {
          found: true,
          dir: candidatePath,
          rootDir: root,
          source,
          searchedPaths,
        };
      }
    }
  }

  return {
    found: false,
    dir: null,
    rootDir: roots[0]?.root ?? cwd,
    source: 'not-found',
    searchedPaths,
  };
}

/**
 * Formats an actionable error message listing searched paths and how to set ADR_DIR.
 */
export function formatMissingAdrDirMessage(resolution: AdrResolutionResult): string {
  const searched = resolution.searchedPaths.join(', ');
  return (
    `No ADR directory found. Searched: ${searched}. ` +
    `Set ADR_DIR=/absolute/path/to/your/adrs in your MCP server environment or pass the directory path explicitly.`
  );
}
