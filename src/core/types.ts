export type DecisionStatus = 'accepted' | 'proposed' | 'superseded' | 'deprecated';

export type EdgeKind = 'hard' | 'succession' | 'soft';

export type EdgeSource =
  | 'frontmatter:depends_on'
  | 'frontmatter:supersedes'
  | 'frontmatter:superseded-by'
  | 'status:supersedes'
  | 'status:superseded-by'
  | 'kep:replaces'
  | 'kep:superseded-by'
  | 'kep:see-also'
  | 'body:link'
  | 'body:id';

export interface ADREdgeRef {
  targetId: string;
  kind: EdgeKind;
  source: EdgeSource;
  rawText?: string;
}

export interface NirnayADR extends Record<string, unknown> {
  id: string;
  title: string;
  category: 'Infrastructure' | 'Database' | 'AI / Engine' | 'Security';
  status: DecisionStatus;
  statusSource?: StatusSource;
  timestamp: string;
  context: string;
  decision: string;
  consequences: {
    pros: string[];
    cons: string[];
  };
  dependencies: string[];
  softDependencies?: string[];
  edgeRefs?: ADREdgeRef[];
  supersedes?: string;
  supersedesList?: string[];
  supersededBy?: string[];
  tags?: string[];
  affects?: string[];
  warnings?: string[];
  filePath?: string;
  kepYamlParseFailure?: KepYamlParseFailure;
}

export interface NirnayEdge {
  id: string;
  source: string;
  target: string;
  type?: string;
  label?: string;
  animated?: boolean;
}

export interface DAGGraph {
  nodes: Record<string, NirnayADR>;
  edges: NirnayEdge[];
  adjacencyList: Record<string, string[]>;
  reverseAdjacencyList: Record<string, string[]>;
}

export interface NirnayValidationError {
  nodeId: string;
  message: string;
  severity: "error" | "warning";
}

export type ADRStatus = 'proposed' | 'accepted' | 'deprecated' | 'superseded' | 'rejected';

export type StatusSource = 'frontmatter' | 'section' | 'line' | 'kep-yaml' | 'explicit' | 'default';

export type TitleSource = 'frontmatter' | 'heading' | 'metadata-line' | 'kep-yaml' | 'slug' | 'default';

export interface ADRFrontmatter {
  id: string;
  title: string;
  status: ADRStatus;
  statusSource?: StatusSource;
  date: string;
  deciders?: string[];
  tags?: string[];
  depends_on?: string[];
  supersedes?: string[];
  superseded_by?: string[];
  conflicts_with?: string[];
  affects?: string[];
}

export interface ADRConsequences {
  positive: string[];
  negative: string[];
}

export type LinkClassification =
  | 'resolved'
  | 'non-decision'
  | 'outside-scope'
  | 'ambiguous'
  | 'external'
  | 'not-a-file-link'
  | 'unresolvable-prose'
  | 'non-kep-value'
  | 'broken';

export interface ClassifiedLink {
  rawLinkText: string;
  targetPath: string;
  classification: LinkClassification;
  resolvedId?: string;
}

export interface KepYamlParseFailure {
  path: string;
  reason: string;
}

export interface ParsedADR {
  frontmatter: ADRFrontmatter;
  context: string;
  decision: string;
  consequences: ADRConsequences;
  rawContent: string;
  filePath?: string;
  kepNumber?: number | string;
  titleSource?: TitleSource;
  statusSource?: StatusSource;
  edges?: ADREdgeRef[];
  links?: ClassifiedLink[];
  warnings?: string[];
  kepYamlParseFailure?: KepYamlParseFailure;
}

export type BlastRadiusMap = Record<string, {
  directDependents: string[];
  totalCascade: string[];
  depth: number;
}>;
