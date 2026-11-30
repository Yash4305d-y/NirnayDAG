import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { parseBatchADRs } from '../core/adrParser.js';
import { loadDecisionFileInputsSync } from '../core/decisionLoader.js';
import { validateAndComputeDAG } from '../core/dagEngine.js';
import { calculateGraphRisk } from '../core/risk.js';
import { lintArchitecture, loadNirnayConfig, detectRepoRoot } from '../core/linter.js';
import { formatMissingAdrDirMessage, resolveAdrDirectory } from '../core/adrDiscovery.js';
import { getAdrsForFiles } from './tools.js';
import type { ParsedADR } from '../core/types.js';

const server = new Server(
  { name: "nirnay-dag-mcp", version: "1.0.0" },
  { capabilities: { tools: {}, resources: {} } }
);

function loadAdrs(): { adrs: ParsedADR[]; adrDir: string | null; rootDir: string; missingMessage?: string } {
  const resolution = resolveAdrDirectory({
    explicitDir: process.argv[2],
    adrDirEnv: process.env.ADR_DIR,
    claudeProjectDirEnv: process.env.CLAUDE_PROJECT_DIR,
    cwd: process.cwd(),
  });

  if (!resolution.found || !resolution.dir) {
    return {
      adrs: [],
      adrDir: null,
      rootDir: resolution.rootDir,
      missingMessage: formatMissingAdrDirMessage(resolution),
    };
  }

  const { files } = loadDecisionFileInputsSync(resolution.dir, {
    basePatterns: ['**/*.{md,mdx,markdown}'],
  });
  return {
    adrs: parseBatchADRs(files, { baseDir: resolution.dir }),
    adrDir: resolution.dir,
    rootDir: detectRepoRoot(resolution.dir) ?? resolution.rootDir,
  };
}

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'list_adrs',
        description: 'List Architecture Decision Records (ADRs).',
        inputSchema: {
          type: 'object',
          properties: {
            status: { type: 'string', description: 'Filter by status (e.g. accepted, proposed)' },
            tag: { type: 'string', description: 'Filter by tag' }
          }
        }
      },
      {
        name: 'get_adr_context',
        description: 'Get full Markdown details including Context, Decision, Consequences, and Deciders.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'ADR ID (e.g. ADR-0001)' }
          },
          required: ['id']
        }
      },
      {
        name: 'query_blast_radius',
        description: 'Query downstream cascading dependencies for an ADR.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'ADR ID' },
            includeSoft: { type: 'boolean', description: 'Include soft body references in blast radius' }
          },
          required: ['id']
        }
      },
      {
        name: 'validate_architecture',
        description: 'Validate the DAG for cycles and retrieve topological order.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'lint_architecture',
        description: 'Run ADR lint rules (accepted-depends-on-deprecated, superseded-without-successor, broken-supersedes, orphan, affects-no-match, deprecated-governs-code).',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'get_adrs_for_files',
        description: 'Get architectural decisions (and their upstream hard-dependency ancestors) governing the given repo-relative file paths.',
        inputSchema: {
          type: 'object',
          properties: {
            paths: {
              type: 'array',
              items: { type: 'string' },
              description: 'Repo-relative file paths (no absolute paths, .., or symlinks)'
            }
          },
          required: ['paths']
        }
      }
    ]
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { adrs, adrDir, rootDir, missingMessage } = loadAdrs();
  const { name, arguments: args } = request.params;

  if (missingMessage || !adrDir) {
    return {
      content: [{ type: 'text', text: missingMessage || 'No ADR directory found.' }],
      isError: true,
    };
  }

  try {
    if (name === 'list_adrs') {
      let filtered = adrs;
      if (args?.status) {
        filtered = filtered.filter(a => a.frontmatter.status === args.status);
      }
      if (args?.tag) {
        filtered = filtered.filter(a => a.frontmatter.tags?.includes(args.tag as string));
      }
      const result = filtered.map(a => ({
        id: a.frontmatter.id,
        title: a.frontmatter.title,
        status: a.frontmatter.status,
        tags: a.frontmatter.tags || []
      }));
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    }

    if (name === 'get_adr_context') {
      const id = args?.id as string;
      const adr = adrs.find(a => a.frontmatter.id === id);
      if (!adr) {
        return { content: [{ type: 'text', text: `ADR not found: ${id}` }] };
      }
      
      const details = {
        id: adr.frontmatter.id,
        title: adr.frontmatter.title,
        status: adr.frontmatter.status,
        date: adr.frontmatter.date,
        tags: adr.frontmatter.tags,
        deciders: adr.frontmatter.deciders,
        context: adr.context,
        decision: adr.decision,
        consequences: adr.consequences
      };
      
      return { content: [{ type: 'text', text: JSON.stringify(details, null, 2) }] };
    }

    if (name === 'query_blast_radius') {
      const id = args?.id as string;
      const includeSoft = Boolean(args?.includeSoft);
      const queryOpts = { includeSoft };
      const { engine } = validateAndComputeDAG(adrs);
      const deps = engine.getBlastRadius(id, queryOpts);
      const direct = engine.getDirectDependents(id, queryOpts);
      const alsoReferencedBy = includeSoft ? [] : engine.getSoftDependents(id);
      const supersedes = engine.getSupersedes(id);
      const supersededBy = engine.getSupersededBy(id);
      const depth = engine.getDepth(id, queryOpts);
      const affectedSystems = engine.getAffectedSystems(id, queryOpts);
      const risk = calculateGraphRisk(engine, id);
      return {
        content: [{
          type: 'text', text: JSON.stringify({
            directDependents: direct,
            alsoReferencedBy,
            supersedes,
            supersededBy,
            totalCascadingDownstream: deps,
            maxDepth: depth,
            affectedSystems,
            riskModelVersion: risk.modelVersion,
            architectureRiskScore: risk.score,
            riskLevel: risk.level,
            riskBreakdown: risk.breakdown
          }, null, 2)
        }]
      };
    }

    if (name === 'validate_architecture') {
      const { validationResult, engine } = validateAndComputeDAG(adrs);
      const rootNodes = engine.getRoots();
      
      return {
        content: [{
          type: 'text', text: JSON.stringify({
            hasCycles: validationResult.hasCycle,
            cyclePath: validationResult.cyclePath,
            missingDependencies: validationResult.missingDependencies,
            mutualReferences: validationResult.mutualReferences || [],
            rootDecisions: rootNodes,
            topologicalOrder: validationResult.topologicalOrder
          }, null, 2)
        }]
      };
    }

    if (name === 'lint_architecture') {
      const { engine, mappedAdrs } = validateAndComputeDAG(adrs);
      const config = await loadNirnayConfig(adrDir, rootDir);
      const lintResult = lintArchitecture(mappedAdrs, engine, config, { repoRoot: rootDir });
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(lintResult, null, 2),
        }]
      };
    }

    if (name === 'get_adrs_for_files') {
      const { engine, mappedAdrs } = validateAndComputeDAG(adrs);
      const response = getAdrsForFiles(args?.paths, mappedAdrs, engine, rootDir);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(response, null, 2),
        }]
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (error: any) {
    return {
      content: [{ type: 'text', text: `Error: ${error.message}` }],
      isError: true
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('NirnayDAG MCP Server running on stdio');
}

main().catch(console.error);
