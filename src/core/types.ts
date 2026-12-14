export type Severity = 'error' | 'warning' | 'info';

export type IssueCategory =
  | 'Structure'
  | 'Vocabulary'
  | 'TimeSpan'
  | 'Spatial'
  | 'IIIF'
  | 'Reference'
  | 'Readiness';

export interface SourceLocation {
  line: number;
  column: number;
  offset: number;
  endLine: number;
  endColumn: number;
  endOffset: number;
}

export interface ValidationIssue {
  ruleId: string;
  severity: Severity;
  category: IssueCategory;
  /** RFC 6901 JSON Pointer (e.g. /produced_by/0/timespan/begin_of_the_begin) */
  path: string;
  message: string;
  explanation: string;
  fix?: string;
  location?: SourceLocation;
}

export type WidgetId = 'viewer' | 'timeline' | 'geotrail' | 'analytics';

export type ReadinessStatus = 'Ready' | 'Partial' | 'Incompatible';

export interface ReadinessCheckItem {
  id: string;
  label: string;
  passed: boolean;
  required: boolean;
  detail: string;
  path?: string;
}

export interface WidgetReadiness {
  widget: WidgetId;
  packageName: string;
  status: ReadinessStatus;
  /** 0-100 percentage score */
  score: number;
  summary: string;
  checks: ReadinessCheckItem[];
}

export interface ValidationOptions {
  /** Opt-in network check for external URIs and IIIF manifests */
  resolveExternal?: boolean;
  /** Custom fetch implementation for testing or Node/browser environments */
  fetchFn?: typeof fetch;
  /** Max concurrent external requests (default: 4) */
  maxConcurrency?: number;
  /** Timeout per external request in ms (default: 5000) */
  timeoutMs?: number;
}

export interface DocumentMetadata {
  id?: string;
  type?: string;
  label?: string;
  context?: unknown;
}

export interface ValidationResult {
  valid: boolean;
  conformance: 'Valid' | 'Warnings' | 'Invalid';
  issues: ValidationIssue[];
  summary: {
    errors: number;
    warnings: number;
    infos: number;
    total: number;
  };
  readiness: Record<WidgetId, WidgetReadiness>;
  metadata: DocumentMetadata;
  /** Map of RFC 6901 JSON Pointer -> SourceLocation when raw JSON text is provided */
  sourceMap?: Record<string, SourceLocation>;
}

export interface ParseResult {
  data: unknown;
  sourceMap: Record<string, SourceLocation>;
  error?: {
    message: string;
    location?: SourceLocation;
  };
}

export type JsonObject = Record<string, unknown>;
