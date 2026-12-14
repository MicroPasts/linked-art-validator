import { parseJsonWithLocations } from './parser.js';
import type {
  DocumentMetadata,
  JsonObject,
  SourceLocation,
  ValidationIssue,
  ValidationOptions,
  ValidationResult,
  WidgetId,
  WidgetReadiness,
} from './types.js';
import { isPlainObject } from './utils.js';
import { runStructuralRules } from '../rules/structural.js';
import { runVocabularyRules } from '../rules/vocabularies.js';
import { runExternalLinkChecks, runReferenceRules } from '../rules/references.js';
import { evaluateWidgetReadiness } from '../rules/readiness.js';

function emptyReadiness(): Record<WidgetId, WidgetReadiness> {
  const makeEmpty = (widget: WidgetId, packageName: string): WidgetReadiness => ({
    widget,
    packageName,
    status: 'Incompatible',
    score: 0,
    summary: 'Document could not be parsed as a valid Linked Art JSON-LD object.',
    checks: [],
  });

  return {
    viewer: makeEmpty('viewer', '@micropasts/linked-art-viewer'),
    timeline: makeEmpty('timeline', '@micropasts/provenance-timeline'),
    geotrail: makeEmpty('geotrail', '@micropasts/linked-art-geotrail'),
    analytics: makeEmpty('analytics', '@micropasts/provenance-analytics'),
  };
}

function attachLocations(
  issues: ValidationIssue[],
  sourceMap?: Record<string, SourceLocation>,
): ValidationIssue[] {
  if (!sourceMap) return issues;
  return issues.map((issue) => {
    const exact = sourceMap[issue.path];
    if (exact) return { ...issue, location: exact };
    // Fall back to nearest ancestor pointer
    let current = issue.path;
    while (current.includes('/') && current !== '/') {
      current = current.slice(0, current.lastIndexOf('/')) || '/';
      if (sourceMap[current]) {
        return { ...issue, location: sourceMap[current] };
      }
    }
    return issue;
  });
}

function buildResult(
  issues: ValidationIssue[],
  readiness: Record<WidgetId, WidgetReadiness>,
  metadata: DocumentMetadata,
  sourceMap?: Record<string, SourceLocation>,
): ValidationResult {
  const locatedIssues = attachLocations(issues, sourceMap);
  const errors = locatedIssues.filter((i) => i.severity === 'error').length;
  const warnings = locatedIssues.filter((i) => i.severity === 'warning').length;
  const infos = locatedIssues.filter((i) => i.severity === 'info').length;

  return {
    valid: errors === 0,
    conformance: errors > 0 ? 'Invalid' : warnings > 0 ? 'Warnings' : 'Valid',
    issues: locatedIssues,
    summary: {
      errors,
      warnings,
      infos,
      total: locatedIssues.length,
    },
    readiness,
    metadata,
    sourceMap,
  };
}

function extractMetadata(doc: JsonObject): DocumentMetadata {
  return {
    id: typeof doc['id'] === 'string' ? doc['id'] : undefined,
    type: typeof doc['type'] === 'string' ? doc['type'] : undefined,
    label: typeof doc['_label'] === 'string' ? doc['_label'] : undefined,
    context: doc['@context'],
  };
}

/**
 * Synchronously validates a Linked Art JSON-LD string or parsed object.
 */
export function validateLinkedArt(input: string | unknown): ValidationResult {
  let data: unknown = input;
  let sourceMap: Record<string, SourceLocation> | undefined;

  if (typeof input === 'string') {
    const parsed = parseJsonWithLocations(input);
    sourceMap = parsed.sourceMap;
    if (parsed.error) {
      const parseIssue: ValidationIssue = {
        ruleId: 'LA-PARSE-001',
        severity: 'error',
        category: 'Structure',
        path: '/',
        message: `JSON syntax error: ${parsed.error.message}`,
        explanation: 'The input could not be parsed as valid JSON.',
        location: parsed.error.location,
      };
      return buildResult([parseIssue], emptyReadiness(), {}, sourceMap);
    }
    data = parsed.data;
  }

  if (!isPlainObject(data)) {
    const rootIssue: ValidationIssue = {
      ruleId: 'LA-STRUCT-000',
      severity: 'error',
      category: 'Structure',
      path: '/',
      message: `Linked Art document root must be a JSON object, found ${Array.isArray(data) ? 'array' : typeof data}.`,
      explanation: 'A Linked Art JSON-LD resource must be serialized as a top-level JSON object.',
    };
    return buildResult([rootIssue], emptyReadiness(), {}, sourceMap);
  }

  const issues: ValidationIssue[] = [
    ...runStructuralRules(data),
    ...runVocabularyRules(data),
    ...runReferenceRules(data),
  ];

  const readiness = evaluateWidgetReadiness(data);
  const metadata = extractMetadata(data);

  return buildResult(issues, readiness, metadata, sourceMap);
}

/**
 * Asynchronously validates a Linked Art JSON-LD string or parsed object,
 * with optional external URI / IIIF manifest resolution.
 */
export async function validateLinkedArtAsync(
  input: string | unknown,
  options: ValidationOptions = {},
): Promise<ValidationResult> {
  const syncResult = validateLinkedArt(input);
  if (!options.resolveExternal) return syncResult;

  let data: unknown = input;
  if (typeof input === 'string') {
    const parsed = parseJsonWithLocations(input);
    if (parsed.error) return syncResult;
    data = parsed.data;
  }
  if (!isPlainObject(data)) return syncResult;

  const externalIssues = await runExternalLinkChecks(data, options);
  if (externalIssues.length === 0) return syncResult;

  const allIssues = [...syncResult.issues, ...externalIssues];
  return buildResult(allIssues, syncResult.readiness, syncResult.metadata, syncResult.sourceMap);
}
