import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import {
  buildAgentConfig,
  mergeMcpConfig,
  renderConfigDiff,
  runInitCommand,
} from '../../src/cli/init.js';

describe('ndag init', () => {
  let tmpDir: string;
  let adrDir: string;
  const tsxBin = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
  const cliEntry = path.resolve('src/cli/index.ts');

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ndag-init-'));
    adrDir = path.join(tmpDir, 'docs', 'adr');
    await fs.ensureDir(adrDir);
  });

  afterEach(async () => {
    await fs.remove(tmpDir);
  });

  it('auto-detects ADR folder and uses absolute paths for all supported agents', () => {
    const claude = buildAgentConfig({ agent: 'claude-code', adrDir, platform: 'linux' });
    expect(claude.commandLine).toBe(
      `claude mcp add --env ADR_DIR=${adrDir} --transport stdio nirnay-dag -- npx -y nirnay-dag mcp`,
    );

    const claudeWin = buildAgentConfig({ agent: 'claude-code', adrDir, platform: 'win32' });
    expect(claudeWin.commandLine).toBe(
      `claude mcp add --env ADR_DIR=${adrDir} --transport stdio nirnay-dag -- cmd /c npx -y nirnay-dag mcp`,
    );

    const agy = buildAgentConfig({ agent: 'antigravity', adrDir, platform: 'win32' });
    expect(agy.serverEntry.command).toBe('cmd');
    expect(agy.serverEntry.args).toEqual(['/c', 'npx', '-y', 'nirnay-dag', 'mcp']);
    expect(agy.serverEntry.env.ADR_DIR).toBe(adrDir);
    expect(path.isAbsolute(agy.serverEntry.env.ADR_DIR)).toBe(true);

    const cursor = buildAgentConfig({ agent: 'cursor', adrDir, platform: 'linux' });
    expect(cursor.serverEntry.type).toBe('stdio');
    expect(cursor.serverEntry.command).toBe('npx');
    expect(cursor.serverEntry.args).toEqual(['-y', 'nirnay-dag', 'mcp']);

    const desktop = buildAgentConfig({ agent: 'claude-desktop', adrDir, platform: 'darwin' });
    expect(desktop.serverEntry.command).toBe('npx');
    expect(desktop.targetPath).toContain('claude_desktop_config.json');
  });

  it('merges into existing config without overwriting other mcpServers', () => {
    const existing = {
      mcpServers: {
        otherServer: { command: 'node', args: ['other.js'] },
      },
      extraSetting: true,
    };
    const spec = buildAgentConfig({ agent: 'antigravity', adrDir, platform: 'linux' });
    const merged = mergeMcpConfig(existing, spec.serverEntry);

    expect(merged.extraSetting).toBe(true);
    expect((merged.mcpServers as Record<string, unknown>).otherServer).toEqual({
      command: 'node',
      args: ['other.js'],
    });
    expect((merged.mcpServers as Record<string, unknown>)['nirnay-dag']).toEqual(spec.serverEntry);
  });

  it('renders a readable diff showing added lines', () => {
    const before = '{\n  "mcpServers": {}\n}\n';
    const after = '{\n  "mcpServers": {\n    "nirnay-dag": {}\n  }\n}\n';
    const diff = renderConfigDiff(before, after);
    expect(diff).toContain('+     "nirnay-dag": {}');
  });

  it('--write with --yes creates backup, preserves existing entries, and writes merged config', async () => {
    const cursorConfigPath = path.join(tmpDir, '.cursor', 'mcp.json');
    await fs.ensureDir(path.dirname(cursorConfigPath));
    const originalContent = JSON.stringify(
      {
        mcpServers: {
          existing: { command: 'echo', args: ['hi'] },
        },
      },
      null,
      2,
    );
    await fs.writeFile(cursorConfigPath, originalContent, 'utf-8');

    const logs: string[] = [];
    await runInitCommand({
      agent: 'cursor',
      dir: adrDir,
      write: true,
      yes: true,
      cwd: tmpDir,
      log: (msg) => logs.push(msg),
    });

    const backupPath = `${cursorConfigPath}.bak`;
    expect(fs.existsSync(backupPath)).toBe(true);
    expect(await fs.readFile(backupPath, 'utf-8')).toBe(originalContent);

    const updated = await fs.readJson(cursorConfigPath);
    expect(updated.mcpServers.existing).toEqual({ command: 'echo', args: ['hi'] });
    expect(updated.mcpServers['nirnay-dag'].env.ADR_DIR).toBe(adrDir);
    expect(logs.join('\n')).toContain('+');
  });

  it('CLI ndag init --agent claude-code prints exact command', () => {
    const res = spawnSync(tsxBin, [cliEntry, 'init', '--agent', 'claude-code', '--dir', adrDir], {
      shell: process.platform === 'win32',
      cwd: tmpDir,
      encoding: 'utf-8',
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toContain(`ADR_DIR=${adrDir}`);
    expect(res.stdout).toContain('claude mcp add');
  });
});
