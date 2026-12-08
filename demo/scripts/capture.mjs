import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(demoRoot, '..');
const cliPath = path.join(repoRoot, 'dist', 'cli.js');
const capturesDir = path.join(demoRoot, 'captures');

const DEFAULT_SHOP_DIR = 'D:\\demo\\NirnayDAG\\examples\\shop-api';
const FALLBACK_SHOP_DIR = path.join(repoRoot, 'examples', 'shop-api');
const shopDir =
  process.env.SHOP_API_DIR ||
  (fs.existsSync(DEFAULT_SHOP_DIR) ? DEFAULT_SHOP_DIR : FALLBACK_SHOP_DIR);

const COLUMNS = 100;
const ANSI_REGEX = new RegExp(`${String.fromCharCode(0x1b)}\\[[0-9;]*[A-Za-z]`, 'g');

function normalizeOutput(text) {
  return text.replace(/\r\n/g, '\n').replace(ANSI_REGEX, '').trimEnd();
}

function runCli(args, cwd = repoRoot, extraEnv = {}) {
  if (!fs.existsSync(cliPath)) {
    console.error(`Built CLI not found at ${cliPath}. Run "npm run build" in the repo root first.`);
    process.exit(1);
  }
  if (!fs.existsSync(cwd)) {
    console.error(`Working directory not found: ${cwd}`);
    process.exit(1);
  }

  const result = spawnSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      COLUMNS: String(COLUMNS),
      FORCE_COLOR: '0',
      NO_COLOR: '1',
      ...extraEnv,
    },
  });

  if (result.error) {
    throw result.error;
  }

  return {
    command: 'nirnay-dag',
    args,
    columns: COLUMNS,
    exitCode: result.status ?? 1,
    stdout: normalizeOutput(result.stdout ?? ''),
    stderr: normalizeOutput(result.stderr ?? ''),
  };
}

function buildCaptures() {
  const versionRun = runCli(['--version']);
  if (versionRun.exitCode !== 0) {
    throw new Error(`--version failed with exit code ${versionRun.exitCode}: ${versionRun.stderr}`);
  }

  return {
    'meta.json': {
      version: versionRun.stdout.trim(),
      columns: COLUMNS,
    },
    'init.json': runCli(['init', '--agent', 'antigravity'], shopDir, {
      HOME: 'C:\\Users\\demo',
      USERPROFILE: 'C:\\Users\\demo',
    }),
    'why.json': runCli(['why', 'src/payments/retry.ts', './docs/adr'], shopDir),
    'blast.json': runCli(['blast', 'ADR-0001', './docs/adr'], shopDir),
    'lint.json': runCli(['lint', './docs/adr'], shopDir),
    'validate.json': runCli(['validate', './sample-adrs'], repoRoot),
  };
}

const verifyMode = process.argv.includes('--verify');
const captures = buildCaptures();

if (verifyMode) {
  let hasMismatch = false;
  for (const [filename, expected] of Object.entries(captures)) {
    const filePath = path.join(capturesDir, filename);
    if (!fs.existsSync(filePath)) {
      console.error(`Missing capture file: ${filePath}`);
      hasMismatch = true;
      continue;
    }
    const saved = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const actualJson = JSON.stringify(expected, null, 2);
    const savedJson = JSON.stringify(saved, null, 2);
    if (actualJson !== savedJson) {
      console.error(`Capture mismatch in ${filename}: saved output differs from live CLI output.`);
      console.error('Run "npm run demo:capture" inside demo/ to refresh captures.');
      hasMismatch = true;
    }
  }

  if (hasMismatch) {
    process.exit(1);
  }
  console.log(`demo:verify passed (nirnay-dag@${captures['meta.json'].version}, ${COLUMNS} cols)`);
} else {
  fs.mkdirSync(capturesDir, { recursive: true });
  for (const [filename, data] of Object.entries(captures)) {
    const filePath = path.join(capturesDir, filename);
    fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    console.log(`Wrote ${path.relative(repoRoot, filePath)}`);
  }
}
