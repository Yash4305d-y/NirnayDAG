import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  ADR_CANDIDATE_DIRS,
  formatMissingAdrDirMessage,
  resolveAdrDirectory,
} from '../src/core/adrDiscovery.js';

describe('Zero-Config ADR Directory Discovery', () => {
  let tmpRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-discovery-'));
  });

  afterEach(async () => {
    await fs.remove(tmpRoot);
  });

  it('prefers explicit dir over ADR_DIR, CLAUDE_PROJECT_DIR, and cwd', async () => {
    const explicit = path.join(tmpRoot, 'custom-adrs');
    const envDir = path.join(tmpRoot, 'env-adrs');
    const claudeDir = path.join(tmpRoot, 'claude-proj');
    await fs.ensureDir(explicit);
    await fs.ensureDir(envDir);
    await fs.ensureDir(path.join(claudeDir, 'docs/adr'));

    const res = resolveAdrDirectory({
      explicitDir: explicit,
      adrDirEnv: envDir,
      claudeProjectDirEnv: claudeDir,
      cwd: tmpRoot,
    });

    expect(res.found).toBe(true);
    expect(res.dir).toBe(explicit);
    expect(res.source).toBe('explicit');
  });

  it('prefers ADR_DIR over CLAUDE_PROJECT_DIR and cwd', async () => {
    const envDir = path.join(tmpRoot, 'env-adrs');
    const claudeDir = path.join(tmpRoot, 'claude-proj');
    await fs.ensureDir(envDir);
    await fs.ensureDir(path.join(claudeDir, 'docs/adr'));

    const res = resolveAdrDirectory({
      adrDirEnv: envDir,
      claudeProjectDirEnv: claudeDir,
      cwd: tmpRoot,
    });

    expect(res.found).toBe(true);
    expect(res.dir).toBe(envDir);
    expect(res.source).toBe('ADR_DIR');
  });

  it('auto-discovers inside CLAUDE_PROJECT_DIR before cwd', async () => {
    const claudeDir = path.join(tmpRoot, 'claude-proj');
    const cwdDir = path.join(tmpRoot, 'cwd-proj');
    await fs.ensureDir(path.join(claudeDir, 'architecture/decisions'));
    await fs.ensureDir(path.join(cwdDir, 'docs/adr'));

    const res = resolveAdrDirectory({
      claudeProjectDirEnv: claudeDir,
      cwd: cwdDir,
    });

    expect(res.found).toBe(true);
    expect(res.dir).toBe(path.join(claudeDir, 'architecture/decisions'));
    expect(res.source).toBe('CLAUDE_PROJECT_DIR');
  });

  it.each(ADR_CANDIDATE_DIRS)('auto-discovers candidate %s in cwd', async (candidate) => {
    const candidatePath = path.join(tmpRoot, candidate);
    await fs.ensureDir(candidatePath);

    const res = resolveAdrDirectory({ cwd: tmpRoot });
    expect(res.found).toBe(true);
    expect(res.dir).toBe(candidatePath);
    expect(res.source).toBe('cwd');
  });

  it('returns searched paths and clear ADR_DIR instructions when none is found', () => {
    const res = resolveAdrDirectory({ cwd: tmpRoot });
    expect(res.found).toBe(false);
    expect(res.dir).toBeNull();
    expect(res.searchedPaths.length).toBe(ADR_CANDIDATE_DIRS.length);

    const msg = formatMissingAdrDirMessage(res);
    expect(msg).toContain('ADR_DIR');
    expect(msg).toContain(path.join(tmpRoot, 'docs/adr'));
  });

  it('MCP server starts cleanly and every tool returns a clear message when no ADR dir exists', async () => {
    const emptyDir = path.join(tmpRoot, 'empty-repo');
    await fs.ensureDir(emptyDir);

    const tsxBin = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
    const serverEntry = path.resolve('src/mcp/server.ts');

    const transport = new StdioClientTransport({
      command: process.platform === 'win32' ? 'cmd' : tsxBin,
      args: process.platform === 'win32' ? ['/c', tsxBin, serverEntry] : [serverEntry],
      cwd: emptyDir,
      env: {
        ...process.env,
        ADR_DIR: '',
        CLAUDE_PROJECT_DIR: '',
      },
    });

    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(transport);

    try {
      const toolsRes = await client.listTools();
      expect(toolsRes.tools.length).toBe(6);

      const toolCalls: Array<{ name: string; args: Record<string, unknown> }> = [
        { name: 'list_adrs', args: {} },
        { name: 'get_adr_context', args: { id: 'ADR-0001' } },
        { name: 'query_blast_radius', args: { id: 'ADR-0001' } },
        { name: 'validate_architecture', args: {} },
        { name: 'lint_architecture', args: {} },
        { name: 'get_adrs_for_files', args: { paths: ['src/index.ts'] } },
      ];

      for (const tc of toolCalls) {
        const res = await client.callTool({ name: tc.name, arguments: tc.args });
        const text = (res.content as Array<{ type: string; text: string }>)[0]?.text ?? '';
        expect(text).toContain('ADR_DIR');
        expect(text).toContain('docs');
      }
    } finally {
      await client.close();
    }
  }, 20000);
});
