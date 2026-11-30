# NirnayDAG AI Agent Setup Guide

Connect NirnayDAG to your AI coding agent via the Model Context Protocol (MCP) so the agent can check governing Architecture Decision Records (ADRs) before editing files and inspect blast radius before changing or deprecating decisions.

> **Support status:** **Google Antigravity** has been tested end-to-end by the author. **Claude Code**, **Cursor**, and **Claude Desktop** configurations below are **config verified against docs, not tested by the author** (verified via `ndag init` and in-process MCP stdio handshake tests).

---

## Quick Start

### Fastest Startup (Recommended): Global Install
Installing globally avoids `npx` download/resolution overhead (~1.6s startup vs ~13–20s on a cold `npx` cache):

```bash
npm install -g nirnay-dag
```

Then configure your agent to run `"command": "ndag"` with `"args": ["mcp"]` (or on Windows in JSON configs: `"command": "cmd"`, `"args": ["/c", "ndag", "mcp"]`).

### Zero-Install (`npx`)
1. Generate the configuration for your agent (auto-detects your ADR folder):

```bash
npx -y nirnay-dag init --agent <claude-code|antigravity|cursor|claude-desktop>
```

Add `--write` to merge `nirnay-dag` into your config file (creates a `.bak` backup, prints a diff with `env`/`headers` values redacted, and asks for confirmation unless `--yes` is passed).

2. Verify your setup before opening your editor:

```bash
npx -y nirnay-dag doctor
```

---

## Setup by Verified Client

### 1. Claude Code *(config verified against docs, not tested by the author)*
Official documentation: [Claude Code MCP Docs](https://code.claude.com/docs/en/mcp)

Claude Code sets `CLAUDE_PROJECT_DIR` automatically, so if your ADRs are in a standard folder (`docs/adr`, `docs/adrs`, `docs/decisions`, `adr`, `adrs`, `doc/adr`, `architecture/decisions`, or `decisions`), you can omit `ADR_DIR` for a portable config:

- **macOS / Linux:**
```bash
claude mcp add --transport stdio nirnay-dag -- npx -y nirnay-dag mcp
```
- **Windows (PowerShell / CMD):**
```powershell
claude mcp add --transport stdio nirnay-dag -- cmd /c npx -y nirnay-dag mcp
```
- **Custom ADR path (quote paths with spaces):**
```bash
claude mcp add --env "ADR_DIR=/absolute/path/to/my adrs" --transport stdio nirnay-dag -- npx -y nirnay-dag mcp
```
- Or generate `.mcp.json` at your repository root with `ndag init --agent claude-code --write`.

### 2. Google Antigravity *(tested end-to-end)*
Config file: `~/.gemini/config/mcp_config.json`

```json
{
  "mcpServers": {
    "nirnay-dag": {
      "command": "npx",
      "args": ["-y", "nirnay-dag", "mcp"],
      "env": {
        "ADR_DIR": "/absolute/path/to/docs/adr"
      }
    }
  }
}
```
*(On Windows, use `"command": "cmd"` and `"args": ["/c", "npx", "-y", "nirnay-dag", "mcp"]`.)*

### 3. Cursor *(config verified against docs, not tested by the author)*
Official documentation: [Cursor MCP Docs](https://docs.cursor.com/context/model-context-protocol)

Project-scoped config in `.cursor/mcp.json` (or global `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "nirnay-dag": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "nirnay-dag", "mcp"],
      "env": {
        "ADR_DIR": "/absolute/path/to/docs/adr"
      }
    }
  }
}
```

### 4. Claude Desktop *(config verified against docs, not tested by the author)*
Official documentation: [Model Context Protocol Local Servers](https://modelcontextprotocol.io/)

Config file location:
- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`
- **Linux:** `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "nirnay-dag": {
      "command": "npx",
      "args": ["-y", "nirnay-dag", "mcp"],
      "env": {
        "ADR_DIR": "/absolute/path/to/docs/adr"
      }
    }
  }
}
```

---

## First-Run Test Prompt

After connecting NirnayDAG and restarting your client (if required), paste this prompt:

> List all ADRs in this repository using `list_adrs`, then check which architectural decisions govern `src/index.ts` using `get_adrs_for_files`.

---

## Troubleshooting

### Startup Timeout (`MCP_TIMEOUT`)
On a cold `npx` cache, downloading `nirnay-dag` and its runtime dependencies takes ~13–20s (warm `npx` cache: ~3.2s; global `ndag` install: ~1.6s). If your client times out waiting for the MCP `initialize` response:
- **Install globally (recommended):** Run `npm install -g nirnay-dag` and use `"command": "ndag"`, `"args": ["mcp"]` (no `npx` overhead).
- **Claude Code:** Increase `MCP_TIMEOUT` (in milliseconds), e.g.:
  ```bash
  MCP_TIMEOUT=120000 claude
  ```
- **Warm the `npx` cache:** Run `npx -y nirnay-dag doctor` once before launching your IDE.

### Windows `npx` Fails with `ENOENT`
On Windows, `npx` is a `.cmd` shim (`npx.cmd`). Spawning `"command": "npx"` directly without a shell fails with `spawn npx ENOENT`. Use:
```json
"command": "cmd",
"args": ["/c", "npx", "-y", "nirnay-dag", "mcp"]
```
`ndag init` generates this automatically when run on Windows.

### Relative Path Problems (`ADR_DIR`)
MCP clients often spawn stdio servers with a working directory outside your repository (such as `/` or `$HOME`).
- Always set `ADR_DIR` to an **absolute path** (as `ndag init` does), **or** ensure your client sets `CLAUDE_PROJECT_DIR` / spawns the server with `cwd` at your repo root so NirnayDAG's auto-discovery (`docs/adr`, `docs/adrs`, `docs/decisions`, `adr`, `adrs`, `doc/adr`, `architecture/decisions`, `decisions`) can find your ADRs.
- If no ADR directory is found, the MCP server still starts and every tool returns the list of searched paths and instructions for setting `ADR_DIR`.

---

## Rules Snippet (`CLAUDE.md` / `AGENTS.md` / Antigravity Rules)

Copy and paste this into your project's `CLAUDE.md`, `AGENTS.md`, or Antigravity rules file:

```markdown
## Architecture Decision Records (NirnayDAG)
- Before editing any source file, call `get_adrs_for_files` with the repo-relative file path(s) to check governing architectural constraints and upstream dependencies.
- Before changing, superseding, or deprecating an ADR, call `query_blast_radius` to inspect downstream impacts and affected systems.
- After adding or modifying ADRs, run `validate_architecture` and `lint_architecture` (or `ndag validate` / `ndag lint`) to verify there are no cycles, broken links, or lint errors.
```
