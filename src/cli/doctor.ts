import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { parseBatchADRs } from '../core/adrParser.js';
import { loadDecisionFileInputs } from '../core/decisionLoader.js';
import { validateAndComputeDAG } from '../core/dagEngine.js';
import { resolveAdrDirectory } from '../core/adrDiscovery.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type DoctorStatus = 'PASS' | 'WARN' | 'FAIL';

export interface DoctorCheckResult {
  name: string;
  status: DoctorStatus;
  passed: boolean;
  detail: string;
  fix?: string;
}

function resolveMcpServerInvocation(): { command: string; args: string[] } {
  const distMcp = path.resolve(__dirname, 'mcp.js');
  if (fs.existsSync(distMcp)) {
    return { command: process.execPath, args: [distMcp] };
  }

  const srcMcp = path.resolve(__dirname, '../mcp/server.ts');
  const localTsx = path.resolve(
    __dirname,
    '../../node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''),
  );

  if (fs.existsSync(localTsx)) {
    return process.platform === 'win32'
      ? { command: 'cmd', args: ['/c', localTsx, srcMcp] }
      : { command: localTsx, args: [srcMcp] };
  }

  return process.platform === 'win32'
    ? { command: 'cmd', args: ['/c', 'npx', 'tsx', srcMcp] }
    : { command: 'npx', args: ['tsx', srcMcp] };
}

export async function runMcpHandshakeCheck(adrDir?: string | null): Promise<DoctorCheckResult> {
  const { command, args } = resolveMcpServerInvocation();
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') env[k] = v;
  }
  if (adrDir) {
    env.ADR_DIR = adrDir;
  }

  const transport = new StdioClientTransport({
    command,
    args,
    env,
    stderr: 'pipe',
  });
  const client = new Client({ name: 'ndag-doctor', version: '1.0.0' });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).join(', ');
    return {
      name: 'MCP stdio handshake',
      status: tools.length > 0 ? 'PASS' : 'FAIL',
      passed: tools.length > 0,
      detail: `${tools.length} tool(s) listed (${names})`,
      fix: tools.length === 0 ? 'Verify dist/mcp.js exports MCP tools cleanly.' : undefined,
    };
  } catch (err) {
    return {
      name: 'MCP stdio handshake',
      status: 'FAIL',
      passed: false,
      detail: (err as Error).message,
      fix: 'Run "npm run build" or verify Node >= 20 can execute the MCP server entrypoint.',
    };
  } finally {
    await client.close().catch(() => undefined);
  }
}

export async function runDoctorCommand(
  explicitDir?: string,
  options: { cwd?: string; log?: (msg: string) => void } = {},
): Promise<{ allPassed: boolean; checks: DoctorCheckResult[] }> {
  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  const log = options.log ?? ((msg: string) => console.log(msg));
  const checks: DoctorCheckResult[] = [];

  // 1. Node >= 20
  const major = Number.parseInt(process.versions.node.split('.')[0] || '0', 10);
  checks.push({
    name: 'Node.js version',
    status: major >= 20 ? 'PASS' : 'FAIL',
    passed: major >= 20,
    detail: `v${process.versions.node}`,
    fix: major < 20 ? 'Install Node.js >= 20.0.0 (e.g. nvm install 20).' : undefined,
  });

  // 2. ADR directory found
  const resolution = resolveAdrDirectory({
    explicitDir,
    adrDirEnv: process.env.ADR_DIR,
    cwd,
  });
  checks.push({
    name: 'ADR directory',
    status: resolution.found && Boolean(resolution.dir) ? 'PASS' : 'FAIL',
    passed: resolution.found && Boolean(resolution.dir),
    detail: resolution.dir
      ? `${resolution.dir} (${resolution.source})`
      : `not found (searched ${resolution.searchedPaths.slice(0, 3).join(', ')}, ...)`,
    fix: !resolution.found
      ? 'Pass a path ("ndag doctor ./path/to/adrs") or set ADR_DIR=/abs/path/to/adrs.'
      : undefined,
  });

  // 3 & 4. Parse ADRs + check duplicates and cycles
  if (resolution.found && resolution.dir) {
    const { files } = await loadDecisionFileInputs(resolution.dir);
    const parsed = parseBatchADRs(files, { baseDir: resolution.dir });
    checks.push({
      name: 'ADR count parsed',
      status: parsed.length > 0 ? 'PASS' : 'FAIL',
      passed: parsed.length > 0,
      detail: `${parsed.length} ADR(s)`,
      fix: parsed.length === 0 ? `Add ADR Markdown files to ${resolution.dir}.` : undefined,
    });

    const { validationResult } = validateAndComputeDAG(parsed);
    const dupCount = validationResult.duplicateIds.length;
    const hasCycle = validationResult.hasCycle;
    const integrityClean = dupCount === 0 && !hasCycle;
    const issues: string[] = [];
    if (dupCount > 0) {
      issues.push(`${dupCount} duplicate ID(s): ${validationResult.duplicateIds.map((d) => d.id).join(', ')}`);
    }
    if (hasCycle) {
      issues.push(`cycle detected: ${validationResult.cyclePath?.join(' -> ')}`);
    }
    checks.push({
      name: 'DAG integrity (duplicates & cycles)',
      status: integrityClean ? 'PASS' : 'WARN',
      passed: true,
      detail: integrityClean ? '0 duplicate IDs, 0 cycles' : issues.join('; '),
      fix: !integrityClean
        ? 'Run "ndag validate" and resolve duplicate IDs or circular depends_on links.'
        : undefined,
    });
  } else {
    checks.push({
      name: 'ADR count parsed',
      status: 'FAIL',
      passed: false,
      detail: 'skipped (no ADR directory)',
      fix: 'Create docs/adr or set ADR_DIR first.',
    });
    checks.push({
      name: 'DAG integrity (duplicates & cycles)',
      status: 'FAIL',
      passed: false,
      detail: 'skipped (no ADR directory)',
      fix: 'Create docs/adr or set ADR_DIR first.',
    });
  }

  // 5. In-process / stdio MCP handshake
  checks.push(await runMcpHandshakeCheck(resolution.dir));

  for (const check of checks) {
    const badge =
      check.status === 'PASS'
        ? chalk.green('PASS')
        : check.status === 'WARN'
        ? chalk.yellow('WARN')
        : chalk.red('FAIL');
    log(`[${badge}] ${check.name}: ${check.detail}`);
    if (check.status !== 'PASS' && check.fix) {
      log(`  Fix: ${check.fix}`);
    }
  }

  const allPassed = checks.every((c) => c.status !== 'FAIL');
  return { allPassed, checks };
}
