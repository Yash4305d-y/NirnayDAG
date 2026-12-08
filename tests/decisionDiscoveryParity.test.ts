import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { parseBatchADRs } from '../src/core/adrParser.js';
import { startServer } from '../src/server/serve.js';

const execFileAsync = promisify(execFile);

function runMcpListAdrs(adrDir: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const tsxPath = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
    const proc = spawn(tsxPath, ['src/mcp/server.ts', adrDir], {
      shell: process.platform === 'win32',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error('MCP server timed out'));
    }, 10000);

    let buf = '';
    let settled = false;
    let initializedSent = false;

    proc.stdin.on('error', (err: NodeJS.ErrnoException) => {
      if (settled && err.code === 'EPIPE') return;
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    proc.stdout.on('data', (chunk) => {
      if (settled) return;
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id === 1 && !initializedSent) {
            initializedSent = true;
            if (!proc.stdin.destroyed && proc.stdin.writable) {
              proc.stdin.write(
                JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n' +
                JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_adrs', arguments: {} } }) + '\n'
              );
            }
          } else if (msg.id === 2 && !settled) {
            settled = true;
            clearTimeout(timer);
            proc.stdin.end();
            proc.kill();
            const text = msg.result?.content?.[0]?.text ?? '[]';
            const parsed = JSON.parse(text) as Array<{ id: string }>;
            resolve(parsed.map((item) => item.id).sort());
            return;
          }
        } catch {
          // Wait for complete JSON line
        }
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    proc.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'parity-test', version: '1.0.0' },
        },
      }) + '\n'
    );
  });
}

describe('Decision file discovery parity across CLI, MCP, and /api/adrs', () => {
  let tmpRoot: string;
  let decisionsDir: string;

  beforeAll(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-parity-'));
    decisionsDir = path.join(tmpRoot, 'docs', 'decisions');
    await fs.ensureDir(decisionsDir);

    await fs.writeFile(
      path.join(decisionsDir, '0001-base.md'),
      `---\nid: ADR-0001\ntitle: Base MD\nstatus: accepted\naffects:\n  - "src/**"\n---\n# Base MD\n`
    );
    await fs.writeFile(
      path.join(decisionsDir, '0002-mdx.mdx'),
      `---\nid: ADR-0002\ntitle: MDX Decision\nstatus: accepted\ndepends_on:\n  - ADR-0001\naffects:\n  - "src/**"\n---\n# MDX Decision\n`
    );
    await fs.writeFile(
      path.join(decisionsDir, '0003-markdown.markdown'),
      `---\nid: ADR-0003\ntitle: Markdown Decision\nstatus: accepted\ndepends_on:\n  - ADR-0001\naffects:\n  - "src/**"\n---\n# Markdown Decision\n`
    );
    await fs.writeFile(
      path.join(decisionsDir, 'template.md'),
      `---\nid: ADR-0000\ntitle: Template\nstatus: proposed\ndepends_on:\n  - ADR-0001\naffects:\n  - "src/**"\n---\n# Template\n`
    );
  });

  afterAll(async () => {
    await fs.remove(tmpRoot);
  });

  it('returns the exact same ADR IDs across CLI blast, MCP list_adrs, and /api/adrs', async () => {
    const expectedIds = ['ADR-0001', 'ADR-0002', 'ADR-0003'];

    // 1. CLI (ndag why src/app.ts --dir <dir> --json)
    const tsxPath = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
    const { stdout } = await execFileAsync(
      tsxPath,
      ['src/cli/index.ts', 'why', 'src/app.ts', '--dir', decisionsDir, '--json'],
      { shell: process.platform === 'win32' }
    );
    const whyJson = JSON.parse(stdout);
    const cliIds = (whyJson.results?.[0]?.decisions ?? []).map((g: { id: string }) => g.id).sort();

    // 2. MCP list_adrs
    const mcpIds = await runMcpListAdrs(decisionsDir);

    // 3. /api/adrs
    const server = await startServer({ dir: decisionsDir, port: 0, open: false });
    let apiIds: string[] = [];
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/api/adrs`);
      expect(res.status).toBe(200);
      const payload = await res.json();
      const parsed = parseBatchADRs(payload.files, { baseDir: decisionsDir });
      apiIds = parsed.map((a) => a.frontmatter.id).sort();
    } finally {
      await server.close();
    }

    expect(cliIds).toEqual(expectedIds);
    expect(mcpIds).toEqual(expectedIds);
    expect(apiIds).toEqual(expectedIds);
  }, 20000);

  it('serve defaults to resolveAdrDirectory() when dir is omitted', async () => {
    const prevCwd = process.cwd();
    const prevAdrDir = process.env.ADR_DIR;
    delete process.env.ADR_DIR;
    process.chdir(tmpRoot);
    let server;
    try {
      server = await startServer({ port: 0, open: false });
      const res = await fetch(`http://127.0.0.1:${server.port}/api/adrs`);
      expect(res.status).toBe(200);
      const payload = await res.json();
      expect(payload.count).toBe(3);
    } finally {
      if (server) await server.close();
      process.chdir(prevCwd);
      if (prevAdrDir !== undefined) process.env.ADR_DIR = prevAdrDir;
    }
  });
});
