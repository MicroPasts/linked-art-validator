import type { JsonObject, ValidationIssue, ValidationOptions } from '../core/types.js';
import { joinPointer } from '../core/parser.js';
import { asArray, isPlainObject, isValidHttpUri, walkJsonObjects } from '../core/utils.js';

const IIIF_CONFORMS_PATTERNS = [
  /^https?:\/\/iiif\.io\/api\/image\/2/i,
  /^https?:\/\/iiif\.io\/api\/image\/3/i,
  /^https?:\/\/iiif\.io\/api\/presentation\/2/i,
  /^https?:\/\/iiif\.io\/api\/presentation\/3/i,
];

function isIiifConformsTo(value: unknown): boolean {
  const list = asArray(value);
  return list.some((item) => {
    const uri = typeof item === 'string' ? item : isPlainObject(item) ? item['id'] : undefined;
    return typeof uri === 'string' && IIIF_CONFORMS_PATTERNS.some((re) => re.test(uri.trim()));
  });
}

export function runReferenceRules(doc: JsonObject): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // Track defined IDs and blank nodes for internal reference checks
  const definedBlankNodes = new Set<string>();
  const referencedBlankNodes: Array<{ id: string; path: string }> = [];

  // Track parent->child edges for circular part / member_of detection
  const partGraph = new Map<string, Array<{ target: string; path: string; rel: string }>>();

  walkJsonObjects(doc, ({ node, path }) => {
    const id = typeof node['id'] === 'string' ? node['id'].trim() : undefined;

    if (id && id.startsWith('_:')) {
      // If node has more keys than just 'id', treat as definition
      if (Object.keys(node).length > 1) {
        definedBlankNodes.add(id);
      } else {
        referencedBlankNodes.push({ id, path: joinPointer(path, 'id') });
      }
    }

    // Check circular `part` / `member_of` edges by ID
    if (id) {
      for (const rel of ['part', 'member_of', 'part_of']) {
        if (!(rel in node)) continue;
        const targets = asArray(node[rel]);
        targets.forEach((t, idx) => {
          if (!isPlainObject(t) || typeof t['id'] !== 'string') return;
          const targetId = t['id'].trim();
          const edgePath = Array.isArray(node[rel])
            ? joinPointer(joinPointer(path, rel), idx)
            : joinPointer(path, rel);

          if (targetId === id) {
            issues.push({
              ruleId: 'LA-REF-001',
              severity: 'error',
              category: 'Reference',
              path: edgePath,
              message: `Self-referential "${rel}" loop detected on "${id}".`,
              explanation: `A Linked Art resource cannot be a "${rel}" of itself. Circular hierarchy loops can cause infinite recursion in viewers.`,
            });
          } else {
            const list = partGraph.get(id) ?? [];
            list.push({ target: targetId, path: edgePath, rel });
            partGraph.set(id, list);
          }
        });
      }
    }

    // IIIF representation / digitally_shown_by / digitally_available_via validation
    if ('representation' in node) {
      const reps = asArray(node['representation']);
      reps.forEach((rep, idx) => {
        const repPath = Array.isArray(node['representation'])
          ? joinPointer(joinPointer(path, 'representation'), idx)
          : joinPointer(path, 'representation');
        if (!isPlainObject(rep)) return;

        if (rep['type'] !== 'VisualItem') {
          issues.push({
            ruleId: 'LA-IIIF-001',
            severity: 'warning',
            category: 'IIIF',
            path: repPath,
            message: `"representation" entry has type "${String(rep['type'] ?? 'missing')}" instead of "VisualItem".`,
            explanation:
              'Linked Art v1.0 models visual representations as a VisualItem linked via "digitally_shown_by" to a DigitalObject.',
          });
        }

        const shownBy = asArray(rep['digitally_shown_by']);
        if (shownBy.length === 0) {
          issues.push({
            ruleId: 'LA-IIIF-002',
            severity: 'warning',
            category: 'IIIF',
            path: repPath,
            message: 'Representation VisualItem is missing "digitally_shown_by" DigitalObject.',
            explanation:
              'Without "digitally_shown_by" pointing to a DigitalObject with an "access_point", @micropasts/linked-art-viewer cannot load an image or IIIF manifest.',
          });
        }

        shownBy.forEach((dig, dIdx) => {
          const digPath = Array.isArray(rep['digitally_shown_by'])
            ? joinPointer(joinPointer(repPath, 'digitally_shown_by'), dIdx)
            : joinPointer(repPath, 'digitally_shown_by');
          if (!isPlainObject(dig)) return;

          const accessPoints = asArray(dig['access_point']);
          const services = asArray(dig['digitally_available_via']);

          if (accessPoints.length === 0 && services.length === 0) {
            issues.push({
              ruleId: 'LA-IIIF-003',
              severity: 'warning',
              category: 'IIIF',
              path: digPath,
              message: 'DigitalObject has neither "access_point" nor "digitally_available_via".',
              explanation:
                'Provide an "access_point" (direct image URL) and/or "digitally_available_via" (IIIF Image/Presentation service) so media viewers can render the asset.',
            });
          }

          services.forEach((svc, sIdx) => {
            const svcPath = Array.isArray(dig['digitally_available_via'])
              ? joinPointer(joinPointer(digPath, 'digitally_available_via'), sIdx)
              : joinPointer(digPath, 'digitally_available_via');
            if (!isPlainObject(svc)) return;

            const svcAccess = asArray(svc['access_point']);
            if (svcAccess.length === 0) {
              issues.push({
                ruleId: 'LA-IIIF-004',
                severity: 'error',
                category: 'IIIF',
                path: svcPath,
                message: 'DigitalService in "digitally_available_via" is missing "access_point".',
                explanation:
                  'IIIF services must declare an "access_point" with the IIIF Image API base URI or Presentation manifest URI.',
                fix: `"access_point": [{ "id": "https://example.org/iiif/image/1234", "type": "DigitalObject" }]`,
              });
            }

            if (!isIiifConformsTo(svc['conforms_to'])) {
              issues.push({
                ruleId: 'LA-IIIF-005',
                severity: 'info',
                category: 'IIIF',
                path: svcPath,
                message: 'DigitalService is missing a standard IIIF Image/Presentation API 2.0 or 3.0 "conforms_to" URI.',
                explanation:
                  'Declaring "conforms_to" (e.g., "http://iiif.io/api/image/3/context.json" or "http://iiif.io/api/presentation/3/context.json") lets viewers auto-detect the IIIF protocol version.',
                fix: `"conforms_to": [{ "id": "http://iiif.io/api/image/3/context.json", "type": "InformationObject" }]`,
              });
            }
          });
        });
      });
    }
  });

  // Check broken internal blank-node references
  for (const ref of referencedBlankNodes) {
    if (!definedBlankNodes.has(ref.id)) {
      issues.push({
        ruleId: 'LA-REF-002',
        severity: 'error',
        category: 'Reference',
        path: ref.path,
        message: `Unresolved internal blank-node reference "${ref.id}".`,
        explanation:
          'A blank node identifier (_:...) is referenced without a corresponding definition in the document.',
      });
    }
  }

  // Detect multi-hop circular cycles in part / member_of graph
  const visiting = new Set<string>();
  const visited = new Set<string>();

  function dfs(nodeId: string): void {
    visiting.add(nodeId);
    const edges = partGraph.get(nodeId) ?? [];
    for (const edge of edges) {
      if (visiting.has(edge.target)) {
        issues.push({
          ruleId: 'LA-REF-003',
          severity: 'error',
          category: 'Reference',
          path: edge.path,
          message: `Circular "${edge.rel}" reference cycle detected involving "${nodeId}" -> "${edge.target}".`,
          explanation:
            'Hierarchical "part" / "member_of" relationships must form a directed acyclic graph (DAG).',
        });
      } else if (!visited.has(edge.target)) {
        dfs(edge.target);
      }
    }
    visiting.delete(nodeId);
    visited.add(nodeId);
  }

  for (const nodeId of partGraph.keys()) {
    if (!visited.has(nodeId)) {
      dfs(nodeId);
    }
  }

  return issues;
}

/**
 * Optional async network check for external URIs and IIIF access points.
 * Respects concurrency limits and handles CORS/network errors gracefully.
 */
export async function runExternalLinkChecks(
  doc: JsonObject,
  options: ValidationOptions,
): Promise<ValidationIssue[]> {
  if (!options.resolveExternal) return [];

  const fetchFn = options.fetchFn ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') return [];

  const maxConcurrency = Math.max(1, options.maxConcurrency ?? 4);
  const timeoutMs = options.timeoutMs ?? 5000;

  const targets: Array<{ url: string; path: string }> = [];
  const seenUrls = new Set<string>();

  walkJsonObjects(doc, ({ node, path, parentKey }) => {
    if (parentKey === 'access_point' || parentKey === 'subject_of') {
      const id = node['id'];
      if (typeof id === 'string' && isValidHttpUri(id.trim()) && !seenUrls.has(id.trim())) {
        seenUrls.add(id.trim());
        targets.push({ url: id.trim(), path: joinPointer(path, 'id') });
      }
    }
  });

  if (targets.length === 0) return [];

  const issues: ValidationIssue[] = [];
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < targets.length) {
      const current = targets[cursor++];
      if (!current) break;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetchFn(current.url, {
          method: 'HEAD',
          signal: controller.signal,
        });
        if (!res.ok) {
          issues.push({
            ruleId: 'LA-REF-004',
            severity: 'warning',
            category: 'Reference',
            path: current.path,
            message: `External URI returned HTTP ${res.status}: ${current.url}`,
            explanation:
              'The referenced external resource or IIIF endpoint did not return a 2xx status code.',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        issues.push({
          ruleId: 'LA-REF-005',
          severity: 'info',
          category: 'Reference',
          path: current.path,
          message: `Could not verify external URI (${msg}): ${current.url}`,
          explanation:
            'Network request failed or was blocked by CORS/timeout. Verify manually if running in a browser environment.',
        });
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const workers = Array.from({ length: Math.min(maxConcurrency, targets.length) }, () => worker());
  await Promise.all(workers);

  return issues;
}
