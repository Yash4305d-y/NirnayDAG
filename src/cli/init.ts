import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import readline from 'node:readline/promises';
import chalk from 'chalk';
import { formatMissingAdrDirMessage, resolveAdrDirectory } from '../core/adrDiscovery.js';

export const SUPPORTED_AGENTS = [
  'claude-code',
  'antigravity',
  'cursor',
  'claude-desktop',
] as const;

export type SupportedAgent = (typeof SUPPORTED_AGENTS)[number];

export interface McpServerEntry {
  type?: 'stdio';
  command: string;
  args: string[];
  env?: {
    ADR_DIR: string;
  };
}

export interface AgentConfigSpec {
  agent: SupportedAgent;
  targetPath: string;
  serverEntry: McpServerEntry;
  commandLine?: string;
  docNote: string;
}

export interface BuildAgentConfigOptions {
  agent: SupportedAgent;
  adrDir: string;
  includeAdrDir?: boolean;
  platform?: NodeJS.Platform;
  cwd?: string;
  homeDir?: string;
}

function getNpxInvocation(platform: NodeJS.Platform): { command: string; args: string[] } {
  if (platform === 'win32') {
    return { command: 'cmd', args: ['/c', 'npx', '-y', 'nirnay-dag', 'mcp'] };
  }
  return { command: 'npx', args: ['-y', 'nirnay-dag', 'mcp'] };
}

function resolveClaudeDesktopPath(platform: NodeJS.Platform, homeDir: string): string {
  if (platform === 'win32') {
    const appData = process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
    return path.join(appData, 'Claude', 'claude_desktop_config.json');
  }
  if (platform === 'darwin') {
    return path.join(homeDir, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  }
  return path.join(homeDir, '.config', 'Claude', 'claude_desktop_config.json');
}

export function buildAgentConfig(options: BuildAgentConfigOptions): AgentConfigSpec {
  const platform = options.platform ?? process.platform;
  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  const homeDir = options.homeDir ?? os.homedir();
  const absAdrDir = path.resolve(cwd, options.adrDir);
  const { command, args } = getNpxInvocation(platform);

  const baseEntry: McpServerEntry = {
    command,
    args,
    env: {
      ADR_DIR: absAdrDir,
    },
  };

  switch (options.agent) {
    case 'claude-code': {
      const npxCmd = platform === 'win32'
        ? 'cmd /c npx -y nirnay-dag mcp'
        : 'npx -y nirnay-dag mcp';
      const claudeEntry: McpServerEntry = options.includeAdrDir
        ? baseEntry
        : { command, args };
      const envFlag = options.includeAdrDir ? `--env "ADR_DIR=${absAdrDir}" ` : '';
      return {
        agent: 'claude-code',
        targetPath: path.join(cwd, '.mcp.json'),
        serverEntry: claudeEntry,
        commandLine: `claude mcp add ${envFlag}--transport stdio nirnay-dag -- ${npxCmd}`,
        docNote: 'https://code.claude.com/docs/en/mcp',
      };
    }
    case 'antigravity':
      return {
        agent: 'antigravity',
        targetPath: path.join(homeDir, '.gemini', 'config', 'mcp_config.json'),
        serverEntry: baseEntry,
        docNote: '~/.gemini/config/mcp_config.json',
      };
    case 'cursor':
      return {
        agent: 'cursor',
        targetPath: path.join(cwd, '.cursor', 'mcp.json'),
        serverEntry: {
          type: 'stdio',
          ...baseEntry,
        },
        docNote: 'https://docs.cursor.com/context/model-context-protocol',
      };
    case 'claude-desktop':
      return {
        agent: 'claude-desktop',
        targetPath: resolveClaudeDesktopPath(platform, homeDir),
        serverEntry: baseEntry,
        docNote: 'https://modelcontextprotocol.io/',
      };
  }
}

export function mergeMcpConfig(
  existing: Record<string, unknown>,
  serverEntry: McpServerEntry,
): Record<string, unknown> {
  const existingServers =
    existing.mcpServers && typeof existing.mcpServers === 'object' && !Array.isArray(existing.mcpServers)
      ? (existing.mcpServers as Record<string, unknown>)
      : {};

  return {
    ...existing,
    mcpServers: {
      ...existingServers,
      'nirnay-dag': serverEntry,
    },
  };
}

const SECRET_SECTION_KEYS = new Set(['env', 'headers']);
const SECRET_FIELD_RE = /token|secret|api[-_]?key|password|authorization|auth|credential/i;

export function redactSecretsForDiff(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSecretsForDiff(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_SECTION_KEYS.has(k) && v && typeof v === 'object' && !Array.isArray(v)) {
        const redactedSection: Record<string, unknown> = {};
        for (const subKey of Object.keys(v as Record<string, unknown>)) {
          redactedSection[subKey] = '[REDACTED]';
        }
        out[k] = redactedSection;
      } else if (SECRET_FIELD_RE.test(k) && typeof v === 'string') {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSecretsForDiff(v);
      }
    }
    return out;
  }
  return value;
}

export function renderConfigDiff(beforeText: string, afterText: string): string {
  const beforeLines = beforeText.split(/\r?\n/);
  const afterLines = afterText.split(/\r?\n/);
  const out: string[] = [];

  const maxLen = Math.max(beforeLines.length, afterLines.length);
  let i = 0;
  let j = 0;
  while (i < beforeLines.length || j < afterLines.length) {
    if (i < beforeLines.length && j < afterLines.length && beforeLines[i] === afterLines[j]) {
      out.push(`  ${beforeLines[i]}`);
      i++;
      j++;
      continue;
    }
    if (i < beforeLines.length && !afterLines.slice(j).includes(beforeLines[i])) {
      out.push(`- ${beforeLines[i]}`);
      i++;
      continue;
    }
    if (j < afterLines.length) {
      out.push(`+ ${afterLines[j]}`);
      j++;
      continue;
    }
    if (out.length > maxLen * 2) break;
  }

  return out.join('\n');
}

export interface RunInitOptions {
  agent?: string;
  dir?: string;
  write?: boolean;
  yes?: boolean;
  cwd?: string;
  platform?: NodeJS.Platform;
  log?: (msg: string) => void;
  confirm?: (question: string) => Promise<boolean>;
}

async function defaultConfirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`${question} [y/N] `);
    return answer.trim().toLowerCase() === 'y' || answer.trim().toLowerCase() === 'yes';
  } finally {
    rl.close();
  }
}

export async function runInitCommand(options: RunInitOptions = {}): Promise<void> {
  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  const log = options.log ?? ((msg: string) => console.log(msg));
  const confirm = options.confirm ?? defaultConfirm;

  const resolution = resolveAdrDirectory({
    explicitDir: options.dir,
    adrDirEnv: process.env.ADR_DIR,
    cwd,
  });

  if (!resolution.found || !resolution.dir) {
    throw new Error(formatMissingAdrDirMessage(resolution));
  }

  const adrDir = resolution.dir;

  if (options.agent && !SUPPORTED_AGENTS.includes(options.agent as SupportedAgent)) {
    throw new Error(
      `Unsupported agent "${options.agent}". Supported values: ${SUPPORTED_AGENTS.join(', ')}`,
    );
  }

  if (options.write && !options.agent) {
    throw new Error(`--write requires --agent <${SUPPORTED_AGENTS.join('|')}>`);
  }

  const autoDiscovered = resolveAdrDirectory({ claudeProjectDirEnv: cwd, cwd });
  const isAutoDiscoverable = Boolean(
    autoDiscovered.found &&
      autoDiscovered.dir &&
      path.resolve(autoDiscovered.dir) === path.resolve(adrDir),
  );
  const includeAdrDir = !isAutoDiscoverable;
  const agentsToShow: SupportedAgent[] = options.agent
    ? [options.agent as SupportedAgent]
    : [...SUPPORTED_AGENTS];

  if (!options.write) {
    log(chalk.cyan(`Detected ADR directory: ${adrDir} (source: ${resolution.source})`));
    for (const agent of agentsToShow) {
      const spec = buildAgentConfig({
        agent,
        adrDir,
        includeAdrDir,
        cwd,
        platform: options.platform,
      });
      log('');
      log(chalk.bold(`[${agent}]`) + ` (target: ${spec.targetPath})`);
      if (spec.commandLine) {
        log(`CLI command:\n  ${spec.commandLine}`);
      }
      log(
        `JSON config:\n${JSON.stringify({ mcpServers: { 'nirnay-dag': spec.serverEntry } }, null, 2)}`,
      );
    }
    return;
  }

  const spec = buildAgentConfig({
    agent: options.agent as SupportedAgent,
    adrDir,
    includeAdrDir,
    cwd,
    platform: options.platform,
  });

  let existingObj: Record<string, unknown> = {};
  const fileExists = fs.existsSync(spec.targetPath);

  if (fileExists) {
    const rawExisting = await fs.readFile(spec.targetPath, 'utf-8');
    try {
      const parsed = JSON.parse(rawExisting);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Root JSON value must be an object');
      }
      existingObj = parsed as Record<string, unknown>;
    } catch (err) {
      throw new Error(`Existing config at ${spec.targetPath} is not valid JSON: ${(err as Error).message}`);
    }
  }

  const mergedObj = mergeMcpConfig(existingObj, spec.serverEntry);
  const redactedBeforeText = fileExists
    ? JSON.stringify(redactSecretsForDiff(existingObj), null, 2) + '\n'
    : '';
  const redactedAfterText = JSON.stringify(redactSecretsForDiff(mergedObj), null, 2) + '\n';
  const afterText = JSON.stringify(mergedObj, null, 2) + '\n';

  log(chalk.cyan(`Target file: ${spec.targetPath}`));
  log(renderConfigDiff(redactedBeforeText, redactedAfterText));

  if (!options.yes) {
    const ok = await confirm(`Write updated MCP config to ${spec.targetPath}?`);
    if (!ok) {
      log(chalk.yellow('Aborted without modifying config.'));
      return;
    }
  }

  await fs.ensureDir(path.dirname(spec.targetPath));
  if (fileExists) {
    const backupPath = `${spec.targetPath}.bak`;
    const stat = await fs.stat(spec.targetPath);
    await fs.copyFile(spec.targetPath, backupPath);
    await fs.chmod(backupPath, stat.mode);
    log(chalk.gray(`Backup saved to ${backupPath}`));
  }

  await fs.writeFile(spec.targetPath, afterText, 'utf-8');
  log(chalk.green(`Updated ${spec.targetPath}`));
}
