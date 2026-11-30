import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

describe('MCP Tool Descriptions & Server Instructions', () => {
  let client: Client;

  beforeAll(async () => {
    const tsxBin = path.resolve('node_modules/.bin/tsx' + (process.platform === 'win32' ? '.cmd' : ''));
    const serverEntry = path.resolve('src/mcp/server.ts');

    const transport = new StdioClientTransport({
      command: process.platform === 'win32' ? 'cmd' : tsxBin,
      args: process.platform === 'win32' ? ['/c', tsxBin, serverEntry] : [serverEntry],
      env: {
        ...process.env,
        ADR_DIR: path.resolve('sample-adrs'),
      },
    });

    client = new Client({ name: 'desc-test-client', version: '1.0.0' });
    await client.connect(transport);
  }, 15000);

  afterAll(async () => {
    await client.close();
  });

  it('includes server-level instructions explaining when to use NirnayDAG tools', () => {
    const instructions = client.getInstructions();
    expect(instructions).toBeDefined();
    expect(instructions).toContain('get_adrs_for_files');
    expect(instructions).toContain('query_blast_radius');
  });

  it('provides usage timing guidance in every tool description while preserving schemas', async () => {
    const { tools } = await client.listTools();
    const byName = new Map(tools.map((t) => [t.name, t]));

    expect(tools.map((t) => t.name)).toEqual([
      'list_adrs',
      'get_adr_context',
      'query_blast_radius',
      'validate_architecture',
      'lint_architecture',
      'get_adrs_for_files',
    ]);

    expect(byName.get('get_adrs_for_files')?.description).toMatch(/before editing/i);
    expect(byName.get('query_blast_radius')?.description).toMatch(/before changing or deprecating/i);
    expect(byName.get('list_adrs')?.description).toMatch(/when|use/i);
    expect(byName.get('get_adr_context')?.description).toMatch(/when|use|before/i);
    expect(byName.get('validate_architecture')?.description).toMatch(/when|use|after|before/i);
    expect(byName.get('lint_architecture')?.description).toMatch(/when|use|after|before/i);

    // Schemas unchanged
    expect(byName.get('list_adrs')?.inputSchema).toEqual({
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter by status (e.g. accepted, proposed)' },
        tag: { type: 'string', description: 'Filter by tag' },
      },
    });
    expect(byName.get('get_adr_context')?.inputSchema).toEqual({
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ADR ID (e.g. ADR-0001)' },
      },
      required: ['id'],
    });
    expect(byName.get('query_blast_radius')?.inputSchema).toEqual({
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ADR ID' },
        includeSoft: { type: 'boolean', description: 'Include soft body references in blast radius' },
      },
      required: ['id'],
    });
    expect(byName.get('validate_architecture')?.inputSchema).toEqual({
      type: 'object',
      properties: {},
    });
    expect(byName.get('lint_architecture')?.inputSchema).toEqual({
      type: 'object',
      properties: {},
    });
    expect(byName.get('get_adrs_for_files')?.inputSchema).toEqual({
      type: 'object',
      properties: {
        paths: {
          type: 'array',
          items: { type: 'string' },
          description: 'Repo-relative file paths (no absolute paths, .., or symlinks)',
        },
      },
      required: ['paths'],
    });
  });
});
