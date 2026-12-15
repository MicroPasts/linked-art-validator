import type { JsonObject, ValidationIssue } from '../core/types.js';
import { joinPointer } from '../core/parser.js';
import { asArray, isPlainObject, isValidUriOrUrn, walkJsonObjects } from '../core/utils.js';

const VOCAB_PROPERTIES = new Set(['classified_as', 'technique', 'made_of', 'unit']);

const KNOWN_AUTHORITY_PATTERNS: Array<{ name: string; regex: RegExp; canonicalScheme?: 'http:' | 'https:' }> = [
  { name: 'Getty AAT', regex: /^https?:\/\/vocab\.getty\.edu\/aat\/\d+\/?$/i, canonicalScheme: 'https:' },
  { name: 'Getty ULAN', regex: /^https?:\/\/vocab\.getty\.edu\/ulan\/\d+\/?$/i, canonicalScheme: 'https:' },
  { name: 'Getty TGN', regex: /^https?:\/\/vocab\.getty\.edu\/tgn\/\d+\/?$/i, canonicalScheme: 'https:' },
  { name: 'Wikidata', regex: /^https?:\/\/(www\.)?wikidata\.org\/(entity|wiki)\/Q\d+\/?$/i, canonicalScheme: 'https:' },
  { name: 'RightsStatements.org', regex: /^https?:\/\/rightsstatements\.org\/vocab\/[A-Za-z0-9-]+\/\d+\.\d+\/?$/i, canonicalScheme: 'http:' },
  { name: 'Creative Commons', regex: /^https?:\/\/creativecommons\.org\/(licenses|publicdomain)\/.+/i, canonicalScheme: 'https:' },
  { name: 'IIIF API', regex: /^https?:\/\/iiif\.io\/api\/(image|presentation)\/[23]\/.*/i, canonicalScheme: 'http:' },
];

export function runVocabularyRules(doc: JsonObject): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const gettySchemes = new Set<string>();

  walkJsonObjects(doc, ({ node, path }) => {
    // 1. Flag non-URI string labels masquerading as `id` values anywhere
    if ('id' in node) {
      const id = node['id'];
      if (typeof id !== 'string' || id.trim() === '') {
        issues.push({
          ruleId: 'LA-VOCAB-001',
          severity: 'error',
          category: 'Vocabulary',
          path: joinPointer(path, 'id'),
          message: `Node "id" must be a non-empty URI string.`,
          explanation: 'JSON-LD identifiers must be valid URIs, URNs, or blank-node identifiers.',
        });
      } else if (!isValidUriOrUrn(id.trim())) {
        issues.push({
          ruleId: 'LA-VOCAB-002',
          severity: 'error',
          category: 'Vocabulary',
          path: joinPointer(path, 'id'),
          message: `Non-URI string "${id}" used as "id".`,
          explanation:
            'Human-readable labels (e.g., "oil on canvas" or "centimeters") must not be placed in "id". Use a controlled vocabulary URI (such as Getty AAT) in "id" and put the human-readable string in "_label".',
          fix: `{ "id": "https://vocab.getty.edu/aat/...", "type": "${String(node['type'] ?? 'Type')}", "_label": ${JSON.stringify(id)} }`,
        });
      } else {
        // Track Getty HTTP vs HTTPS scheme consistency
        const trimmed = id.trim();
        if (/^https?:\/\/vocab\.getty\.edu\//i.test(trimmed)) {
          const scheme = trimmed.toLowerCase().startsWith('https://') ? 'https' : 'http';
          gettySchemes.add(scheme);
        }
      }
    }

    // 2. Inspect vocabulary properties (classified_as, technique, made_of, unit)
    for (const prop of VOCAB_PROPERTIES) {
      if (!(prop in node)) continue;
      const items = asArray(node[prop]);
      items.forEach((item, idx) => {
        const itemPath = Array.isArray(node[prop])
          ? joinPointer(joinPointer(path, prop), idx)
          : joinPointer(path, prop);

        if (!isPlainObject(item)) {
          issues.push({
            ruleId: 'LA-VOCAB-003',
            severity: 'error',
            category: 'Vocabulary',
            path: itemPath,
            message: `Property "${prop}" expects an object reference, found ${typeof item}.`,
            explanation: `Linked Art "${prop}" entries must be JSON objects with "id", "type", and "_label".`,
          });
          return;
        }

        const id = item['id'];
        const label = item['_label'];

        // Missing human-readable _label fallback
        if (typeof label !== 'string' || label.trim() === '') {
          issues.push({
            ruleId: 'LA-VOCAB-004',
            severity: 'warning',
            category: 'Vocabulary',
            path: itemPath,
            message: `Vocabulary reference in "${prop}" is missing a human-readable "_label" fallback.`,
            explanation:
              'External vocabulary URIs (like Getty AAT) often fail to dereference in browsers due to CORS or offline environments. Including "_label" ensures @micropasts widgets always render readable chips and metadata.',
            fix: `"_label": "Descriptive Label"`,
          });
        }

        // Check if Getty AAT URI is malformed (e.g., missing numeric ID)
        if (typeof id === 'string' && /vocab\.getty\.edu\/aat\//i.test(id)) {
          const isValidAat = /^https?:\/\/vocab\.getty\.edu\/aat\/\d+\/?$/i.test(id.trim());
          if (!isValidAat) {
            issues.push({
              ruleId: 'LA-VOCAB-005',
              severity: 'warning',
              category: 'Vocabulary',
              path: joinPointer(itemPath, 'id'),
              message: `Malformed Getty AAT URI "${id}".`,
              explanation:
                'Getty AAT URIs should follow the pattern "https://vocab.getty.edu/aat/<numeric-id>" without file extensions like .json or .html.',
              fix: `"id": "${id.replace(/\.(json|html|rdf|xml)$/i, '')}"`,
            });
          }
        }

        // Info note if URI is not from a recognized standard authority
        if (typeof id === 'string' && isValidUriOrUrn(id.trim()) && !id.startsWith('_:')) {
          const matchesKnown = KNOWN_AUTHORITY_PATTERNS.some((p) => p.regex.test(id.trim()));
          if (!matchesKnown && prop === 'unit') {
            issues.push({
              ruleId: 'LA-VOCAB-006',
              severity: 'info',
              category: 'Vocabulary',
              path: joinPointer(itemPath, 'id'),
              message: `MeasurementUnit "${id}" is not a standard Getty AAT or Wikidata URI.`,
              explanation:
                'Using Getty AAT measurement units (e.g., https://vocab.getty.edu/aat/300379098 for centimeters) improves interoperability across Linked Art viewers.',
            });
          }
        }
      });
    }
  });

  // 3. HTTP vs HTTPS authority inconsistency for Getty vocabularies
  if (gettySchemes.size > 1) {
    issues.push({
      ruleId: 'LA-VOCAB-007',
      severity: 'warning',
      category: 'Vocabulary',
      path: '/',
      message: 'Mixed HTTP and HTTPS schemes detected for Getty Vocabulary URIs (vocab.getty.edu).',
      explanation:
        'Getty Vocabulary canonical Linked Data URIs use "https://vocab.getty.edu/...". Mixing http:// and https:// breaks exact URI matching in analytics and SPARQL/graph deduplication.',
      fix: 'Normalize all Getty Vocabulary URIs to "https://vocab.getty.edu/..." consistently.',
    });
  }

  return issues;
}
