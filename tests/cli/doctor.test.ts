import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs-extra';
import os from 'os';

describe('ndag doctor', () => {
  let tmpDir: string;
  const tsxBin = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
  const cliEntry = path.resolve('src/cli/index.ts');

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-doctor-'));
  });

  afterEach(async () => {
    await fs.remove(tmpDir);
  });

  const runDoctor = (args: string[], cwd = tmpDir) => {
    return spawnSync(tsxBin, [cliEntry, 'doctor', ...args], {
      shell: process.platform === 'win32',
      cwd,
      encoding: 'utf-8',
    });
  };

  it('passes all checks and exits 0 on a valid ADR directory', async () => {
    const adrDir = path.join(tmpDir, 'docs', 'adr');
    await fs.ensureDir(adrDir);
    await fs.writeFile(
      path.join(adrDir, '0001-base.md'),
      '---\nid: ADR-0001\ntitle: Base\nstatus: accepted\n---\n# Base\n',
    );
    await fs.writeFile(
      path.join(adrDir, '0002-api.md'),
      '---\nid: ADR-0002\ntitle: API\nstatus: accepted\ndepends_on:\n  - ADR-0001\n---\n# API\n',
    );

    const res = runDoctor([adrDir]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('PASS');
    expect(res.stdout).not.toContain('FAIL');
    expect(res.stdout).toContain('2 ADR(s)');
    expect(res.stdout).toContain('6 tool(s)');
  }, 20000);

  it('reports FAIL with one-line fix and exits 1 when no ADR directory is found', () => {
    const res = runDoctor([], tmpDir);
    expect(res.status).toBe(1);
    expect(res.stdout).toContain('FAIL');
    expect(res.stdout).toContain('Fix:');
  }, 20000);

  it('reports WARN (not FAIL) and exits 0 when ADRs contain a cycle', async () => {
    const adrDir = path.join(tmpDir, 'adrs');
    await fs.ensureDir(adrDir);
    await fs.writeFile(
      path.join(adrDir, '0001-a.md'),
      '---\nid: ADR-0001\ntitle: A\nstatus: accepted\ndepends_on:\n  - ADR-0002\n---\n# A\n',
    );
    await fs.writeFile(
      path.join(adrDir, '0002-b.md'),
      '---\nid: ADR-0002\ntitle: B\nstatus: accepted\ndepends_on:\n  - ADR-0001\n---\n# B\n',
    );

    const res = runDoctor([adrDir]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('WARN');
    expect(res.stdout).not.toContain('FAIL');
    expect(res.stdout).toMatch(/cycle/i);
    expect(res.stdout).toContain('Fix:');
  }, 20000);

  it('reports WARN (not FAIL) and exits 0 when ADRs contain duplicate IDs', async () => {
    const adrDir = path.join(tmpDir, 'adrs');
    await fs.ensureDir(adrDir);
    await fs.writeFile(
      path.join(adrDir, '0001-a.md'),
      '---\nid: ADR-0001\ntitle: A\nstatus: accepted\n---\n# A\n',
    );
    await fs.writeFile(
      path.join(adrDir, '0001-b.md'),
      '---\nid: ADR-0001\ntitle: B\nstatus: accepted\n---\n# B\n',
    );

    const res = runDoctor([adrDir]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('WARN');
    expect(res.stdout).not.toContain('FAIL');
    expect(res.stdout).toMatch(/duplicate/i);
    expect(res.stdout).toContain('Fix:');
  }, 20000);
});
