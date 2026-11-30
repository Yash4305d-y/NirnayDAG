import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import { createFittedTable, getTerminalWidth } from '../../src/cli/table.js';

const ANSI_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

function stripAnsi(str: string): string {
  return str.replace(ANSI_RE, '');
}

describe('CLI Table Width & blast --compact', () => {
  let tmpDir: string;
  const tsxBin = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
  const cliEntry = path.resolve('src/cli/index.ts');

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-table-width-'));
    await fs.writeFile(
      path.join(tmpDir, '0001-base.md'),
      `---\nid: ADR-0001\ntitle: Core Architecture\nstatus: accepted\ntags:\n  - core\n  - database\n---\n# Core Architecture\n`
    );
    await fs.writeFile(
      path.join(tmpDir, '0002-child.md'),
      `---\nid: ADR-0002\ntitle: Child Service\nstatus: accepted\ndepends_on:\n  - ADR-0001\ntags:\n  - api\n---\n# Child Service\n`
    );
  });

  afterAll(async () => {
    await fs.remove(tmpDir);
  });

  const runCli = (args: string[]) => {
    return spawnSync(tsxBin, [cliEntry, ...args], {
      shell: process.platform === 'win32',
      encoding: 'utf-8',
    });
  };

  it('defaults terminal width to 100 when stdout is not a TTY', () => {
    expect(getTerminalWidth(undefined)).toBe(100);
    expect(getTerminalWidth(0)).toBe(100);
  });

  it.each([80, 100, 120])('fits 2-column blast table within %i columns without exceeding width', (width) => {
    const table = createFittedTable({
      head: ['Metric', 'Value'],
      maxWidth: width,
      minColWidths: [20, 30],
    });
    table.push(['ADR ID', 'ADR-0001']);
    table.push([
      'Risk Explanation',
      'Model v2.0 (CRITICAL): High architectural blast radius across 12 downstream services, 4 systems (core, database, api, auth), and deep dependency chain of depth 5 with unmitigated deprecated references.',
    ]);

    const output = stripAnsi(table.toString());
    const lines = output.split(/\r?\n/);
    expect(lines.length).toBeGreaterThan(3);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(width);
    }
  });

  it.each([80, 100, 120])('fits 4-column lint table within %i columns without exceeding width', (width) => {
    const table = createFittedTable({
      head: ['Severity', 'Rule', 'Files', 'Message'],
      maxWidth: width,
      minColWidths: [10, 16, 14, 20],
    });
    table.push([
      'error',
      'accepted-depends-on-deprecated',
      'docs/adr/0002-child-very-long-filename.md',
      'ADR-0002 (accepted) depends on ADR-0001 which is deprecated and has no superseding replacement recorded in frontmatter.',
    ]);

    const output = stripAnsi(table.toString());
    const lines = output.split(/\r?\n/);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(width);
    }
  });

  it('ndag blast non-TTY output defaults to <= 100 columns', () => {
    const res = runCli(['blast', 'ADR-0001', tmpDir]);
    expect(res.status).toBe(0);
    const lines = stripAnsi(res.stdout).split(/\r?\n/);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(100);
    }
  });

  it('ndag blast --compact prints key: value lines without table borders', () => {
    const res = runCli(['blast', 'ADR-0001', tmpDir, '--compact']);
    expect(res.status).toBe(0);
    const out = stripAnsi(res.stdout);
    expect(out).toContain('ADR ID: ADR-0001');
    expect(out).toContain('Direct Dependents: 1');
    expect(out).toContain('Risk Score:');
    expect(out).toContain('Risk Explanation:');
    expect(out).not.toContain('┌');
    expect(out).not.toContain('│');
  });

  it('ndag blast --json remains unchanged', () => {
    const res = runCli(['blast', 'ADR-0001', tmpDir, '--json']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.adrId).toBe('ADR-0001');
    expect(parsed.directDependents).toBe(1);
    expect(parsed.cascadeCount).toBe(1);
    expect(typeof parsed.riskScore).toBe('number');
  });
});
