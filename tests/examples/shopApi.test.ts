import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import path from 'path';

const repoRoot = process.cwd();
const cliEntry = path.resolve(repoRoot, 'dist/cli.js');
const shopApiDir = path.resolve(repoRoot, 'examples/shop-api');

function runCli(args: string[]) {
  try {
    const stdout = execFileSync(process.execPath, [cliEntry, ...args], {
      cwd: shopApiDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout };
  } catch (err: any) {
    return {
      status: err.status ?? 1,
      stdout: (err.stdout?.toString('utf-8') || '') + (err.stderr?.toString('utf-8') || ''),
    };
  }
}

describe('examples/shop-api', () => {
  it('validates with exit 0 and 6 ADRs', () => {
    const res = runCli(['validate', '--json']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.valid).toBe(true);
    expect(parsed.nodes).toBe(6);
  });

  it('lints with 0 errors and exactly 1 warning (deprecated-governs-code for ADR-0005)', () => {
    const res = runCli(['lint', '--json']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.summary.errors).toBe(0);
    expect(parsed.summary.warnings).toBe(1);
    expect(parsed.findings).toHaveLength(1);
    expect(parsed.findings[0]).toMatchObject({
      ruleId: 'deprecated-governs-code',
      severity: 'warn',
    });
    expect(parsed.findings[0].message).toContain('ADR-0005');
  });

  it('explains why src/payments/retry.ts is governed by ADR-0003 with ancestors ADR-0002 and ADR-0001', () => {
    const res = runCli(['why', 'src/payments/retry.ts', '--json']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.results).toHaveLength(1);
    expect(parsed.results[0].file).toBe('src/payments/retry.ts');
    expect(parsed.results[0].decisions).toHaveLength(1);
    expect(parsed.results[0].decisions[0].id).toBe('ADR-0003');
    expect(parsed.results[0].decisions[0].ancestors.map((a: any) => a.id)).toEqual([
      'ADR-0002',
      'ADR-0001',
    ]);
  });

  it('computes blast radius for ADR-0001 cascading through ADR-0002, ADR-0003, ADR-0004, ADR-0006', () => {
    const res = runCli(['blast', 'ADR-0001', '--json']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.adrId).toBe('ADR-0001');
    expect(parsed.directDependents).toBe(3);
    expect(parsed.cascadeCount).toBe(4);
    const cascaded = Object.values(parsed.affectedSystems).flat();
    expect(new Set(cascaded)).toEqual(
      new Set(['ADR-0002', 'ADR-0003', 'ADR-0004', 'ADR-0006'])
    );
  });
});
