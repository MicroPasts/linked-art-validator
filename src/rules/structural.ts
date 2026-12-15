import type { JsonObject, ValidationIssue } from '../core/types.js';
import { joinPointer } from '../core/parser.js';
import {
  asArray,
  hasAatClassification,
  isPlainObject,
  parseIsoDateToMs,
  walkJsonObjects,
} from '../core/utils.js';

export const LINKED_ART_V1_CONTEXT = 'https://linked.art/ns/v1/linked-art.json';
export const AAT_PRIMARY_NAME = '300404670';

export const VALID_LINKED_ART_TYPES = new Set<string>([
  'HumanMadeObject',
  'Person',
  'Group',
  'Place',
  'VisualItem',
  'DigitalObject',
  'LinguisticObject',
  'Activity',
  'Acquisition',
  'Production',
  'Type',
  'Material',
  'MeasurementUnit',
  'Dimension',
  'TimeSpan',
  'Name',
  'Identifier',
  'Set',
  'InformationObject',
  'PropositionalObject',
  'Right',
  'Language',
  'Currency',
  'MonetaryAmount',
  'Move',
  'TransferOfCustody',
  'Creation',
  'Destruction',
  'Modification',
  'AttributeAssignment',
  'Birth',
  'Death',
  'Formation',
  'Dissolution',
  'Encounter',
  'Event',
  'Period',
  'Phase',
  'Payment',
  'DigitalService',
  'PhysicalThing',
  'Actor',
]);

export function runStructuralRules(doc: JsonObject): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // 1. @context verification
  const context = doc['@context'];
  if (context === undefined || context === null) {
    issues.push({
      ruleId: 'LA-STRUCT-001',
      severity: 'error',
      category: 'Structure',
      path: '/',
      message: 'Missing required "@context" declaration.',
      explanation:
        'Linked Art v1.0 JSON-LD documents must declare "@context": "https://linked.art/ns/v1/linked-art.json" so JSON-LD processors and downstream widgets can interpret CIDOC-CRM terms.',
      fix: `"@context": "${LINKED_ART_V1_CONTEXT}"`,
    });
  } else {
    const contexts = asArray(context);
    const hasCanonical = contexts.some(
      (c) => typeof c === 'string' && c.trim() === LINKED_ART_V1_CONTEXT,
    );
    const hasLegacy = contexts.some(
      (c) =>
        typeof c === 'string' &&
        c.includes('linked.art') &&
        c.trim() !== LINKED_ART_V1_CONTEXT,
    );

    if (!hasCanonical) {
      issues.push({
        ruleId: 'LA-STRUCT-002',
        severity: 'warning',
        category: 'Structure',
        path: '/@context',
        message: hasLegacy
          ? 'Legacy or non-canonical Linked Art "@context" URI detected.'
          : 'Unrecognized "@context" URI; expected Linked Art v1.0 context.',
        explanation: `Standard Linked Art v1.0 records should reference "${LINKED_ART_V1_CONTEXT}". Legacy or custom contexts may cause property mapping mismatches in downstream viewers.`,
        fix: `"@context": "${LINKED_ART_V1_CONTEXT}"`,
      });
    }
  }

  // 2. Top-level id and type
  if (typeof doc['id'] !== 'string' || doc['id'].trim() === '') {
    issues.push({
      ruleId: 'LA-STRUCT-003',
      severity: 'error',
      category: 'Structure',
      path: '/',
      message: 'Top-level resource is missing a valid string "id" URI.',
      explanation:
        'Every Linked Art top-level entity must have a persistent HTTP(S) URI in its "id" property to enable dereferencing, provenance linking, and analytics aggregation.',
      fix: `"id": "https://example.org/object/12345"`,
    });
  }

  if (typeof doc['type'] !== 'string' || doc['type'].trim() === '') {
    issues.push({
      ruleId: 'LA-STRUCT-004',
      severity: 'error',
      category: 'Structure',
      path: '/',
      message: 'Top-level resource is missing a valid "type" property.',
      explanation:
        'Linked Art entities require a CIDOC-CRM class name in "type" (e.g., "HumanMadeObject", "Person", "Group", "VisualItem").',
      fix: `"type": "HumanMadeObject"`,
    });
  }

  // 3. Walk all nodes for structural & anti-pattern checks
  walkJsonObjects(doc, ({ node, path, parentKey }) => {
    const nodeType = node['type'];

    // Validate type value if present
    if (nodeType !== undefined) {
      if (typeof nodeType !== 'string') {
        issues.push({
          ruleId: 'LA-STRUCT-005',
          severity: 'error',
          category: 'Structure',
          path: joinPointer(path, 'type'),
          message: `Node "type" must be a string, found ${typeof nodeType}.`,
          explanation: 'Linked Art v1.0 expects a single CIDOC-CRM class string for "type".',
        });
      } else if (!VALID_LINKED_ART_TYPES.has(nodeType)) {
        issues.push({
          ruleId: 'LA-STRUCT-006',
          severity: 'warning',
          category: 'Structure',
          path: joinPointer(path, 'type'),
          message: `Unrecognized Linked Art / CIDOC-CRM type "${nodeType}".`,
          explanation: `The class "${nodeType}" is not in the standard Linked Art v1.0 profile vocabulary. Check for typos or non-standard CRM extensions.`,
        });
      }
    } else if (path !== '/' && parentKey !== '@context' && parentKey !== 'geometry') {
      // Nested Linked Art nodes with id or _label or content should have a type
      if ('id' in node || 'content' in node || 'value' in node || '_label' in node) {
        issues.push({
          ruleId: 'LA-STRUCT-007',
          severity: 'warning',
          category: 'Structure',
          path,
          message: 'Nested Linked Art node is missing a "type" property.',
          explanation:
            'In Linked Art v1.0, nested entities (such as Type, Name, Place, Person, or Dimension) should declare an explicit "type" so consumers can dispatch rendering accurately.',
        });
      }
    }

    // 4. Dimension.value must be numeric
    if (nodeType === 'Dimension') {
      const val = node['value'];
      if (val === undefined || val === null) {
        issues.push({
          ruleId: 'LA-STRUCT-008',
          severity: 'error',
          category: 'Structure',
          path,
          message: 'Dimension node is missing numeric "value".',
          explanation: 'A Linked Art Dimension requires a numeric "value" and a "unit" (MeasurementUnit).',
          fix: `{ "type": "Dimension", "value": 45.5, "unit": { "id": "https://vocab.getty.edu/aat/300379098", "type": "MeasurementUnit", "_label": "centimeters" } }`,
        });
      } else if (typeof val !== 'number' || Number.isNaN(val)) {
        issues.push({
          ruleId: 'LA-STRUCT-008',
          severity: 'error',
          category: 'Structure',
          path: joinPointer(path, 'value'),
          message: `Dimension "value" must be a number, found ${typeof val} (${JSON.stringify(val)}).`,
          explanation:
            'Storing numeric measurements as strings (e.g., "45.5") violates Linked Art v1.0 and breaks numeric formatting/unit conversion in @micropasts/linked-art-viewer.',
          fix: `"value": ${typeof val === 'string' && !Number.isNaN(Number(val)) ? Number(val) : 0}`,
        });
      }
    }

    // 5. Name / LinguisticObject / Identifier: must use `content` (string), not `value`
    if (nodeType === 'Name' || nodeType === 'LinguisticObject' || nodeType === 'Identifier') {
      if ('value' in node && !('content' in node)) {
        issues.push({
          ruleId: 'LA-STRUCT-009',
          severity: 'error',
          category: 'Structure',
          path: joinPointer(path, 'value'),
          message: `${nodeType} uses "value" instead of "content".`,
          explanation:
            'In Linked Art v1.0, "value" is reserved for numeric quantities (Dimension, MonetaryAmount). Textual nodes (Name, Identifier, LinguisticObject) must use "content".',
          fix: `"content": ${JSON.stringify(String(node['value']))}`,
        });
      } else if ('content' in node && typeof node['content'] !== 'string') {
        issues.push({
          ruleId: 'LA-STRUCT-010',
          severity: 'error',
          category: 'Structure',
          path: joinPointer(path, 'content'),
          message: `${nodeType} "content" must be a string, found ${typeof node['content']}.`,
          explanation: 'Textual "content" properties must be plain strings.',
        });
      }
    }

    // 6. Conflating classified_as, referred_to_by, and identified_by
    if ('classified_as' in node) {
      const items = asArray(node['classified_as']);
      items.forEach((item, idx) => {
        const itemPath = Array.isArray(node['classified_as'])
          ? joinPointer(joinPointer(path, 'classified_as'), idx)
          : joinPointer(path, 'classified_as');
        if (isPlainObject(item) && typeof item['type'] === 'string' && item['type'] !== 'Type') {
          issues.push({
            ruleId: 'LA-STRUCT-011',
            severity: 'error',
            category: 'Structure',
            path: itemPath,
            message: `"classified_as" contains a "${item['type']}" node instead of a "Type" concept.`,
            explanation:
              'In CIDOC-CRM / Linked Art, "classified_as" is strictly for conceptual "Type" terms (e.g., Getty AAT). Use "referred_to_by" for LinguisticObject statements and "identified_by" for Name/Identifier nodes.',
            fix:
              item['type'] === 'LinguisticObject'
                ? 'Move this node to "referred_to_by".'
                : item['type'] === 'Name' || item['type'] === 'Identifier'
                  ? 'Move this node to "identified_by".'
                  : 'Ensure the target node has "type": "Type".',
          });
        }
      });
    }

    if ('referred_to_by' in node) {
      const items = asArray(node['referred_to_by']);
      items.forEach((item, idx) => {
        const itemPath = Array.isArray(node['referred_to_by'])
          ? joinPointer(joinPointer(path, 'referred_to_by'), idx)
          : joinPointer(path, 'referred_to_by');
        if (
          isPlainObject(item) &&
          typeof item['type'] === 'string' &&
          item['type'] !== 'LinguisticObject' &&
          item['type'] !== 'InformationObject'
        ) {
          issues.push({
            ruleId: 'LA-STRUCT-012',
            severity: 'error',
            category: 'Structure',
            path: itemPath,
            message: `"referred_to_by" contains a "${item['type']}" node instead of "LinguisticObject".`,
            explanation:
              '"referred_to_by" should link to LinguisticObject statements/descriptions. Move Type concepts to "classified_as" and Names/Identifiers to "identified_by".',
          });
        }
      });
    }

    if ('identified_by' in node) {
      const items = asArray(node['identified_by']);
      const nameNodes: Array<{ node: JsonObject; path: string }> = [];

      items.forEach((item, idx) => {
        const itemPath = Array.isArray(node['identified_by'])
          ? joinPointer(joinPointer(path, 'identified_by'), idx)
          : joinPointer(path, 'identified_by');
        if (!isPlainObject(item)) return;

        if (
          typeof item['type'] === 'string' &&
          item['type'] !== 'Name' &&
          item['type'] !== 'Identifier'
        ) {
          issues.push({
            ruleId: 'LA-STRUCT-013',
            severity: 'error',
            category: 'Structure',
            path: itemPath,
            message: `"identified_by" contains a "${item['type']}" node instead of "Name" or "Identifier".`,
            explanation:
              '"identified_by" is reserved for Name and Identifier nodes. Move descriptions to "referred_to_by" and classifications to "classified_as".',
          });
        }

        if (item['type'] === 'Name') {
          nameNodes.push({ node: item, path: itemPath });
        }
      });

      // 7. Multiple Name entries without primary-name AAT qualifier (aat:300404670)
      if (nameNodes.length > 1) {
        const hasPrimary = nameNodes.some((entry) =>
          hasAatClassification(entry.node, AAT_PRIMARY_NAME),
        );
        if (!hasPrimary) {
          issues.push({
            ruleId: 'LA-STRUCT-014',
            severity: 'warning',
            category: 'Structure',
            path: joinPointer(path, 'identified_by'),
            message: `Multiple Name entries (${nameNodes.length}) found without a primary name qualifier (aat:${AAT_PRIMARY_NAME}).`,
            explanation:
              'When an entity has multiple Name entries, Linked Art recommends marking the preferred display title with Getty AAT 300404670 ("primary name"). Without it, @micropasts/linked-art-viewer falls back to the first Name entry.',
            fix: `"classified_as": [{ "id": "https://vocab.getty.edu/aat/${AAT_PRIMARY_NAME}", "type": "Type", "_label": "Primary Name" }]`,
          });
        }
      }
    }

    // 8. TimeSpan validation
    if (nodeType === 'TimeSpan') {
      const begin = node['begin_of_the_begin'];
      const end = node['end_of_the_end'];

      if (begin === undefined && end === undefined) {
        issues.push({
          ruleId: 'LA-TIME-001',
          severity: 'warning',
          category: 'TimeSpan',
          path,
          message: 'TimeSpan is missing both "begin_of_the_begin" and "end_of_the_end" bounds.',
          explanation:
            'Without ISO-8601 date bounds, chronological widgets (@micropasts/provenance-timeline and @micropasts/provenance-analytics) cannot position this event on a timeline.',
          fix: `{ "type": "TimeSpan", "begin_of_the_begin": "1889-01-01T00:00:00Z", "end_of_the_end": "1889-12-31T23:59:59Z" }`,
        });
      }

      let beginMs: number | null = null;
      let endMs: number | null = null;

      if (begin !== undefined) {
        if (typeof begin !== 'string' || (beginMs = parseIsoDateToMs(begin)) === null) {
          issues.push({
            ruleId: 'LA-TIME-002',
            severity: 'error',
            category: 'TimeSpan',
            path: joinPointer(path, 'begin_of_the_begin'),
            message: `Malformed ISO-8601 date in "begin_of_the_begin": ${JSON.stringify(begin)}.`,
            explanation:
              'Linked Art TimeSpan bounds must be valid ISO-8601 date or datetime strings (e.g., "1889-06-01T00:00:00Z" or "1889-06-01").',
            fix: `"begin_of_the_begin": "1889-06-01T00:00:00Z"`,
          });
        }
      }

      if (end !== undefined) {
        if (typeof end !== 'string' || (endMs = parseIsoDateToMs(end)) === null) {
          issues.push({
            ruleId: 'LA-TIME-003',
            severity: 'error',
            category: 'TimeSpan',
            path: joinPointer(path, 'end_of_the_end'),
            message: `Malformed ISO-8601 date in "end_of_the_end": ${JSON.stringify(end)}.`,
            explanation:
              'Linked Art TimeSpan bounds must be valid ISO-8601 date or datetime strings (e.g., "1889-12-31T23:59:59Z").',
            fix: `"end_of_the_end": "1889-12-31T23:59:59Z"`,
          });
        }
      }

      if (beginMs !== null && endMs !== null && beginMs > endMs) {
        issues.push({
          ruleId: 'LA-TIME-004',
          severity: 'error',
          category: 'TimeSpan',
          path,
          message: `Inverted TimeSpan interval: begin_of_the_begin (${String(begin)}) is after end_of_the_end (${String(end)}).`,
          explanation:
            'A TimeSpan cannot end before it begins. Inverted intervals break timeline rendering and duration calculations.',
          fix: 'Swap or correct "begin_of_the_begin" and "end_of_the_end" so begin <= end.',
        });
      }
    }
  });

  return issues;
}
