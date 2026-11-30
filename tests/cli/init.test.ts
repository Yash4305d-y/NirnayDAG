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
    const claudeAuto = buildAgentConfig({ agent: 'claude-code', adrDir, platform: 'linux' });
    expect(claudeAuto.commandLine).toBe(
      'claude mcp add --transport stdio nirnay-dag -- npx -y nirnay-dag mcp',
    );
    expect(claudeAuto.serverEntry.env).toBeUndefined();

    const spacedAdrDir = path.join(tmpDir, 'My Projects', 'adrs');
    const claudeExplicitWin = buildAgentConfig({
      agent: 'claude-code',
      adrDir: spacedAdrDir,
      includeAdrDir: true,
      platform: 'win32',
    });
    expect(claudeExplicitWin.commandLine).toBe(
      `claude mcp add --env "ADR_DIR=${spacedAdrDir}" --transport stdio nirnay-dag -- cmd /c npx -y nirnay-dag mcp`,
    );
    expect(claudeExplicitWin.serverEntry.env?.ADR_DIR).toBe(spacedAdrDir);

    const claudeExplicitPosix = buildAgentConfig({
      agent: 'claude-code',
      adrDir: spacedAdrDir,
      includeAdrDir: true,
      platform: 'linux',
    });
    expect(claudeExplicitPosix.commandLine).toBe(
      `claude mcp add --env "ADR_DIR=${spacedAdrDir}" --transport stdio nirnay-dag -- npx -y nirnay-dag mcp`,
    );

    const agy = buildAgentConfig({ agent: 'antigravity', adrDir, platform: 'win32' });
    expect(agy.serverEntry.command).toBe('cmd');
    expect(agy.serverEntry.args).toEqual(['/c', 'npx', '-y', 'nirnay-dag', 'mcp']);
    expect(agy.serverEntry.env?.ADR_DIR).toBe(adrDir);
    expect(path.isAbsolute(agy.serverEntry.env!.ADR_DIR)).toBe(true);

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

  it('--write with --yes creates backup, preserves existing entries, redacts secrets in diff, and writes merged config', async () => {
    const cursorConfigPath = path.join(tmpDir, '.cursor', 'mcp.json');
    await fs.ensureDir(path.dirname(cursorConfigPath));
    const originalContent = JSON.stringify(
      {
        mcpServers: {
          existing: {
            command: 'echo',
            args: ['hi'],
            env: { SECRET_TOKEN: 'super-secret-token-123' },
            headers: { Authorization: 'Bearer secret-jwt-456' },
            apiKey: 'fake-api-key-789',
            clientSecret: 'fake-client-secret-000',
          },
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
    expect(updated.mcpServers.existing).toEqual({
      command: 'echo',
      args: ['hi'],
      env: { SECRET_TOKEN: 'super-secret-token-123' },
      headers: { Authorization: 'Bearer secret-jwt-456' },
      apiKey: 'fake-api-key-789',
      clientSecret: 'fake-client-secret-000',
    });
    expect(updated.mcpServers['nirnay-dag'].env.ADR_DIR).toBe(adrDir);

    const logOutput = logs.join('\n');
    expect(logOutput).toContain('+');
    expect(logOutput).not.toContain('super-secret-token-123');
    expect(logOutput).not.toContain('secret-jwt-456');
    expect(logOutput).not.toContain('fake-api-key-789');
    expect(logOutput).not.toContain('fake-client-secret-000');
    expect(logOutput).toContain('[REDACTED]');
  });

  it('CLI ndag init --agent claude-code omits ADR_DIR when auto-discoverable and quotes it when non-standard', async () => {
    const autoExplicitRes = spawnSync(tsxBin, [cliEntry, 'init', '--agent', 'claude-code', '--dir', adrDir], {
      shell: process.platform === 'win32',
      cwd: tmpDir,
      encoding: 'utf-8',
    });
    expect(autoExplicitRes.status).toBe(0);
    expect(autoExplicitRes.stdout).not.toContain('ADR_DIR');
    expect(autoExplicitRes.stdout).toContain('claude mcp add --transport stdio nirnay-dag');

    const customAdrDir = path.join(tmpDir, 'My Custom ADRs');
    await fs.ensureDir(customAdrDir);
    const dirArg = process.platform === 'win32' ? `"${customAdrDir}"` : customAdrDir;
    const customRes = spawnSync(tsxBin, [cliEntry, 'init', '--agent', 'claude-code', '--dir', dirArg], {
      shell: process.platform === 'win32',
      cwd: tmpDir,
      encoding: 'utf-8',
    });
    expect(customRes.status).toBe(0);
    expect(customRes.stdout).toContain(`"ADR_DIR=${customAdrDir}"`);
  });
});
