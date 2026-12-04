import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

const execFileAsync = promisify(execFile);

describe('ndag blast --depth deprecation', () => {
  const tsxPath = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
  const sampleDir = path.resolve('sample-adrs');

  it('prints a one-line warning to stderr when --depth is passed and still succeeds', async () => {
    const { stdout, stderr } = await execFileAsync(
      tsxPath,
      ['src/cli/index.ts', 'blast', 'ADR-0001', sampleDir, '--depth', '2', '--json'],
      { shell: process.platform === 'win32' }
    );

    const parsed = JSON.parse(stdout);
    expect(parsed.adrId).toBe('ADR-0001');
    expect(stderr).toMatch(/--depth.*ignored/i);
  }, 15000);

  it('does not print a --depth warning when --depth is omitted', async () => {
    const { stderr } = await execFileAsync(
      tsxPath,
      ['src/cli/index.ts', 'blast', 'ADR-0001', sampleDir, '--json'],
      { shell: process.platform === 'win32' }
    );

    expect(stderr).not.toMatch(/--depth/i);
  }, 15000);
});
