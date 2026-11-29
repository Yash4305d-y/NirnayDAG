import { describe, it, expect } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { parseBatchADRs } from '../src/core/adrParser.js';
import { validateAndComputeDAG } from '../src/core/dagEngine.js';
import { detectRepoRoot, lintArchitecture, listRepoFiles, type LintConfig, type LintOptions } from '../src/core/linter.js';

function buildAndLint(
  files: { name: string; content: string }[],
  config?: LintConfig,
  options?: LintOptions
) {
  const parsed = parseBatchADRs(
    files.map((f) => ({ name: f.name, filePath: f.name, content: f.content }))
  );
  const { engine, mappedAdrs } = validateAndComputeDAG(parsed);
  return lintArchitecture(mappedAdrs, engine, config, options);
}

describe('ADR Lint Rules Engine', () => {
  it('flags accepted-depends-on-deprecated when an accepted ADR hard-depends on a deprecated or superseded ADR', () => {
    const result = buildAndLint([
      {
        name: '0001-old.md',
        content: `---\nid: ADR-0001\ntitle: Old\nstatus: deprecated\n---\n# Old`,
      },
      {
        name: '0002-new.md',
        content: `---\nid: ADR-0002\ntitle: New\nstatus: accepted\ndepends_on:\n  - ADR-0001\n---\n# New`,
      },
    ]);

    const finding = result.findings.find(
      (f) => f.ruleId === 'accepted-depends-on-deprecated'
    );
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe('error');
    expect(finding?.files).toContain('0002-new.md');
    expect(finding?.files).toContain('0001-old.md');
    expect(result.hasErrors).toBe(true);
  });

  it('skips accepted-depends-on-deprecated when dependent status is default (not explicitly authored)', () => {
    const result = buildAndLint([
      {
        name: '0001-old.md',
        content: `---\nid: ADR-0001\ntitle: Old\nstatus: deprecated\n---\n# Old`,
      },
      {
        name: '0002-no-status.md',
        content: `---\nid: ADR-0002\ntitle: No Status\ndepends_on:\n  - ADR-0001\n---\n# No Status`,
      },
    ]);

    const finding = result.findings.find(
      (f) => f.ruleId === 'accepted-depends-on-deprecated'
    );
    expect(finding).toBeUndefined();
  });

  it('flags superseded-without-successor when no decision supersedes it or declares superseded-by', () => {
    const result = buildAndLint([
      {
        name: '0001-legacy.md',
        content: `---\nid: ADR-0001\ntitle: Legacy\nstatus: superseded\n---\n# Legacy`,
      },
    ]);

    const finding = result.findings.find(
      (f) => f.ruleId === 'superseded-without-successor'
    );
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe('warn');
    expect(finding?.files).toEqual(['0001-legacy.md']);
    expect(result.hasErrors).toBe(false);
  });

  it('does not flag superseded-without-successor when another ADR supersedes it or it declares superseded-by', () => {
    const result = buildAndLint([
      {
        name: '0001-legacy.md',
        content: `---\nid: ADR-0001\ntitle: Legacy\nstatus: superseded\n---\n# Legacy`,
      },
      {
        name: '0002-successor.md',
        content: `---\nid: ADR-0002\ntitle: Successor\nstatus: accepted\nsupersedes:\n  - ADR-0001\n---\n# Successor`,
      },
      {
        name: '0003-legacy-by.md',
        content: `---\nid: ADR-0003\ntitle: Legacy By\nstatus: superseded\nsuperseded-by: ADR-0002\n---\n# Legacy By`,
      },
    ]);

    const findings = result.findings.filter(
      (f) => f.ruleId === 'superseded-without-successor'
    );
    expect(findings).toHaveLength(0);
  });

  it('flags broken-supersedes when a supersedes or superseded-by target does not exist', () => {
    const result = buildAndLint([
      {
        name: '0001-a.md',
        content: `---\nid: ADR-0001\ntitle: A\nstatus: accepted\nsupersedes:\n  - ADR-9999\n---\n# A`,
      },
      {
        name: '0002-b.md',
        content: `---\nid: ADR-0002\ntitle: B\nstatus: superseded\nsuperseded-by: ADR-8888\n---\n# B`,
      },
    ]);

    const findings = result.findings.filter(
      (f) => f.ruleId === 'broken-supersedes'
    );
    expect(findings).toHaveLength(2);
    expect(findings.every((f) => f.severity === 'warn')).toBe(true);
    expect(result.hasErrors).toBe(false);
  });

  it('flags orphan as info when a decision has no hard or soft edges at all', () => {
    const result = buildAndLint([
      {
        name: '0001-alone.md',
        content: `---\nid: ADR-0001\ntitle: Alone\nstatus: accepted\n---\n# Alone`,
      },
      {
        name: '0002-linked.md',
        content: `---\nid: ADR-0002\ntitle: Linked\nstatus: accepted\n---\nSee [ADR-0003]`,
      },
      {
        name: '0003-target.md',
        content: `---\nid: ADR-0003\ntitle: Target\nstatus: accepted\n---\n# Target`,
      },
    ]);

    const orphans = result.findings.filter((f) => f.ruleId === 'orphan');
    expect(orphans).toHaveLength(1);
    expect(orphans[0].severity).toBe('info');
    expect(orphans[0].files).toEqual(['0001-alone.md']);
    expect(result.hasErrors).toBe(false);
  });

  it('supports rule enable/disable and severity overrides via config, keeping orphan info-only', () => {
    const result = buildAndLint(
      [
        {
          name: '0001-legacy.md',
          content: `---\nid: ADR-0001\ntitle: Legacy\nstatus: superseded\n---\n# Legacy`,
        },
        {
          name: '0002-alone.md',
          content: `---\nid: ADR-0002\ntitle: Alone\nstatus: accepted\n---\n# Alone`,
        },
      ],
      {
        rules: {
          'superseded-without-successor': 'error',
          orphan: 'error' as any, // orphan must remain info and never fail CI
        },
      }
    );

    const sup = result.findings.find(
      (f) => f.ruleId === 'superseded-without-successor'
    );
    const orp = result.findings.find((f) => f.ruleId === 'orphan');
    expect(sup?.severity).toBe('error');
    expect(orp?.severity).toBe('info');

    const disabled = buildAndLint(
      [
        {
          name: '0001-legacy.md',
          content: `---\nid: ADR-0001\ntitle: Legacy\nstatus: superseded\n---\n# Legacy`,
        },
      ],
      {
        rules: {
          'superseded-without-successor': 'off',
          orphan: false,
        },
      }
    );
    expect(disabled.findings).toHaveLength(0);
  });

  it('flags affects-no-match when an affects glob matches zero repo files', () => {
    const result = buildAndLint(
      [
        {
          name: '0001-auth.md',
          content: `---\nid: ADR-0001\ntitle: Auth\nstatus: accepted\naffects:\n  - "src/auth/**"\n  - "src/missing/**"\n---\n# Auth`,
        },
      ],
      undefined,
      { repoFiles: ['src/auth/login.ts', 'src/core/index.ts'] }
    );

    const findings = result.findings.filter((f) => f.ruleId === 'affects-no-match');
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('warn');
    expect(findings[0].message).toContain('src/missing/**');
    expect(findings[0].files).toEqual(['0001-auth.md']);
  });

  it('flags deprecated-governs-code for explicit deprecated/superseded ADRs with matching files, and skips default status', () => {
    const result = buildAndLint(
      [
        {
          name: '0001-legacy.md',
          content: `---\nid: ADR-0001\ntitle: Legacy\nstatus: deprecated\naffects:\n  - "src/legacy/**"\n---\n# Legacy`,
        },
        {
          name: '0002-superseded.md',
          content: `---\nid: ADR-0002\ntitle: Old\nstatus: superseded\naffects:\n  - "src/old/**"\n---\n# Old`,
        },
        {
          name: '0003-default.md',
          content: `---\nid: ADR-0003\ntitle: Default\naffects:\n  - "src/legacy/**"\n---\n# Default`,
        },
      ],
      { rules: { 'superseded-without-successor': 'off', orphan: 'off' } },
      { repoFiles: ['src/legacy/a.ts', 'src/old/b.ts'] }
    );

    const findings = result.findings.filter((f) => f.ruleId === 'deprecated-governs-code');
    expect(findings).toHaveLength(2);
    expect(findings.every((f) => f.severity === 'warn')).toBe(true);
    expect(findings.map((f) => f.nodeId).sort()).toEqual(['ADR-0001', 'ADR-0002']);
  });

  it('falls back to filesystem walk ignoring node_modules and .git when not a git repo', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-walk-test-'));
    try {
      await fs.ensureDir(path.join(tmpDir, 'src'));
      await fs.ensureDir(path.join(tmpDir, 'node_modules', 'pkg'));
      await fs.ensureDir(path.join(tmpDir, '.git', 'objects'));
      await fs.writeFile(path.join(tmpDir, 'src', 'app.ts'), 'export {};');
      await fs.writeFile(path.join(tmpDir, 'node_modules', 'pkg', 'index.js'), '');
      await fs.writeFile(path.join(tmpDir, '.git', 'objects', 'abc'), '');

      const files = listRepoFiles(tmpDir);
      expect(files).toContain('src/app.ts');
      expect(files.some((f) => f.includes('node_modules'))).toBe(false);
      expect(files.some((f) => f.includes('.git'))).toBe(false);
    } finally {
      await fs.remove(tmpDir);
    }
  });

  it('detectRepoRoot walks up to nearest .git or .nirnayrc.json and returns null when none exists', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-root-detect-'));
    try {
      const gitRepo = path.join(tmpDir, 'git-repo');
      const gitAdrDir = path.join(gitRepo, 'docs', 'adr');
      await fs.ensureDir(path.join(gitRepo, '.git'));
      await fs.ensureDir(gitAdrDir);
      expect(detectRepoRoot(gitAdrDir)).toBe(gitRepo);

      const rcRepo = path.join(tmpDir, 'rc-repo');
      const rcAdrDir = path.join(rcRepo, 'decisions');
      await fs.ensureDir(rcAdrDir);
      await fs.writeJson(path.join(rcRepo, '.nirnayrc.json'), { rules: {} });
      expect(detectRepoRoot(rcAdrDir)).toBe(rcRepo);

      const noRootDir = path.join(tmpDir, 'plain', 'adrs');
      await fs.ensureDir(noRootDir);
      expect(detectRepoRoot(noRootDir)).toBeNull();
    } finally {
      await fs.remove(tmpDir);
    }
  });

  it('skips affects-no-match and deprecated-governs-code when repoRoot is null', () => {
    const result = buildAndLint(
      [
        {
          name: '0001-deprecated.md',
          content: `---\nid: ADR-0001\ntitle: Old\nstatus: deprecated\naffects:\n  - "src/missing/**"\n---\n# Old`,
        },
      ],
      { rules: { orphan: 'off' } },
      { repoRoot: null }
    );
    expect(result.findings).toHaveLength(0);
  });

  it('evaluates every lint rule against dependency, succession, and soft edge kinds', () => {
    // 1. accepted-depends-on-deprecated: fires ONLY on hard dependency, NOT succession or soft
    const res1 = buildAndLint([
      {
        name: '0001-old.md',
        content: `---\nid: ADR-0001\ntitle: Old\nstatus: replaced\n---\n# Old`,
      },
      {
        name: '0002-replaces.md',
        content: `---\nid: ADR-0002\ntitle: Replacer\nstatus: accepted\nreplaces:\n  - ADR-0001\n---\n# Replacer`,
      },
      {
        name: '0003-soft.md',
        content: `---\nid: ADR-0003\ntitle: Soft\nstatus: accepted\n---\nSee [ADR-0001]`,
      },
      {
        name: '0004-hard.md',
        content: `---\nid: ADR-0004\ntitle: Hard\nstatus: accepted\ndepends_on:\n  - ADR-0001\n---\n# Hard`,
      },
    ]);
    const depFindings = res1.findings.filter((f) => f.ruleId === 'accepted-depends-on-deprecated');
    expect(depFindings).toHaveLength(1);
    expect(depFindings[0].nodeId).toBe('ADR-0004');

    // 2. superseded-without-successor: satisfied by succession, NOT by hard or soft
    const res2 = buildAndLint([
      {
        name: '0001-sup.md',
        content: `---\nid: ADR-0001\ntitle: Sup\nstatus: superseded\n---\n# Sup`,
      },
      {
        name: '0002-hard-only.md',
        content: `---\nid: ADR-0002\ntitle: Hard\nstatus: accepted\ndepends_on:\n  - ADR-0001\n---\nSee [ADR-0001]`,
      },
    ]);
    expect(res2.findings.some((f) => f.ruleId === 'superseded-without-successor' && f.nodeId === 'ADR-0001')).toBe(true);

    // 3. broken-supersedes: fires on succession targets only, NOT broken depends_on or soft
    const res3 = buildAndLint([
      {
        name: '0001-a.md',
        content: `---\nid: ADR-0001\ntitle: A\nstatus: accepted\ndepends_on:\n  - ADR-9991\nsupersedes:\n  - ADR-9992\n---\nSee [ADR-9993]`,
      },
    ]);
    const brokenSup = res3.findings.filter((f) => f.ruleId === 'broken-supersedes');
    expect(brokenSup).toHaveLength(1);
    expect(brokenSup[0].message).toContain('ADR-9992');

    // 4. orphan: does not fire when node has succession edge
    const res4 = buildAndLint([
      {
        name: '0001-old.md',
        content: `---\nid: ADR-0001\ntitle: Old\nstatus: superseded\n---\n# Old`,
      },
      {
        name: '0002-new.md',
        content: `---\nid: ADR-0002\ntitle: New\nstatus: accepted\nsupersedes:\n  - ADR-0001\n---\n# New`,
      },
    ]);
    expect(res4.findings.filter((f) => f.ruleId === 'orphan')).toHaveLength(0);
    // And includes supersedes / supersededBy fields on findings
    const res5 = buildAndLint([
      {
        name: '0001-old.md',
        content: `---\nid: ADR-0001\ntitle: Old\nstatus: deprecated\n---\n# Old`,
      },
      {
        name: '0002-new.md',
        content: `---\nid: ADR-0002\ntitle: New\nstatus: accepted\ndepends_on:\n  - ADR-0001\nsupersedes:\n  - ADR-0001\n---\n# New`,
      },
    ]);
    const depWithSup = res5.findings.find((f) => f.ruleId === 'accepted-depends-on-deprecated');
    expect(depWithSup?.supersedes).toEqual(['ADR-0001']);
    expect(res5.kepYamlParseFailures).toBe(0);
  });

  it('reports kepYamlParseFailures count in lint result (Phase 6e)', () => {
    const res = buildAndLint([
      {
        name: 'keps/sig-node/5573-remove-cgroup-v1/README.md',
        content: '# Remove cgroup v1\n',
      },
      {
        name: 'keps/sig-node/5573-remove-cgroup-v1/kep.yaml',
        content: `title: Remove cgroup v1\nkep-number: 5573\nstatus: implementable\nsee-also: [\n  "keps/sig-node/4569-cgroup-v1-maintenance-mode/README.md",\n]\n`,
      },
    ]);
    expect(res.kepYamlParseFailures).toBe(1);
  });
});
