import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  validateLinkedArt,
  validateLinkedArtAsync,
  parseJsonWithLocations,
} from '../src/index.js';

const gettyRaw = readFileSync(resolve(__dirname, 'fixtures/getty-irises.json'), 'utf-8');
const brokenRaw = readFileSync(resolve(__dirname, 'fixtures/broken-antipatterns.json'), 'utf-8');

describe('JSON-LD AST path-tracking parser', () => {
  it('maps RFC 6901 JSON Pointers to 1-based line and column numbers', () => {
    const parsed = parseJsonWithLocations(gettyRaw);
    expect(parsed.error).toBeUndefined();
    expect(parsed.sourceMap['/']).toBeDefined();
    expect(parsed.sourceMap['/@context']?.line).toBe(2);
    expect(parsed.sourceMap['/produced_by/timespan/begin_of_the_begin']?.line).toBeGreaterThan(80);
  });

  it('reports exact line/column on JSON syntax errors', () => {
    const badJson = '{\n  "id": "https://example.org/1",\n  "type": \n}';
    const result = validateLinkedArt(badJson);
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.ruleId).toBe('LA-PARSE-001');
    expect(result.issues[0]?.location?.line).toBe(4);
  });
});

describe('Valid Linked Art v1.0 fixture (Getty Irises)', () => {
  it('passes with 0 errors and marks all 4 @micropasts widgets Ready', () => {
    const result = validateLinkedArt(gettyRaw);
    expect(result.valid).toBe(true);
    expect(result.conformance).toBe('Valid');
    expect(result.summary.errors).toBe(0);
    expect(result.summary.warnings).toBe(0);

    expect(result.readiness.viewer.status).toBe('Ready');
    expect(result.readiness.timeline.status).toBe('Ready');
    expect(result.readiness.geotrail.status).toBe('Ready');
    expect(result.readiness.analytics.status).toBe('Ready');
  });
});

describe('Anti-pattern fixture (broken-antipatterns.json)', () => {
  it('catches all structural, vocabulary, timespan, reference, and IIIF issues with paths & locations', () => {
    const result = validateLinkedArt(brokenRaw);
    expect(result.valid).toBe(false);
    expect(result.conformance).toBe('Invalid');

    const ruleIds = new Set(result.issues.map((i) => i.ruleId));

    // Legacy @context
    expect(ruleIds.has('LA-STRUCT-002')).toBe(true);
    // Dimension.value as string
    expect(ruleIds.has('LA-STRUCT-008')).toBe(true);
    // Name uses `value` instead of `content`
    expect(ruleIds.has('LA-STRUCT-009')).toBe(true);
    // classified_as contains LinguisticObject
    expect(ruleIds.has('LA-STRUCT-011')).toBe(true);
    // Multiple Name entries without aat:300404670 primary qualifier
    expect(ruleIds.has('LA-STRUCT-014')).toBe(true);
    // Inverted TimeSpan
    expect(ruleIds.has('LA-TIME-004')).toBe(true);
    // Non-URI string in id ("oil on canvas")
    expect(ruleIds.has('LA-VOCAB-002')).toBe(true);
    // Missing _label on vocabulary reference
    expect(ruleIds.has('LA-VOCAB-004')).toBe(true);
    // Mixed HTTP and HTTPS Getty schemes
    expect(ruleIds.has('LA-VOCAB-007')).toBe(true);
    // Self-referential part loop
    expect(ruleIds.has('LA-REF-001')).toBe(true);
    // Unresolved blank node reference
    expect(ruleIds.has('LA-REF-002')).toBe(true);
    // DigitalService missing access_point
    expect(ruleIds.has('LA-IIIF-004')).toBe(true);

    // Every issue should have a source location from the raw JSON text
    for (const issue of result.issues) {
      expect(issue.location).toBeDefined();
      expect(issue.location!.line).toBeGreaterThan(0);
    }
  });
});

describe('Async external link verification', () => {
  it('flags non-2xx external access points when resolveExternal is enabled', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(null, { status: 404, statusText: 'Not Found' });

    const result = await validateLinkedArtAsync(gettyRaw, {
      resolveExternal: true,
      fetchFn: mockFetch,
    });

    const refWarnings = result.issues.filter((i) => i.ruleId === 'LA-REF-004');
    expect(refWarnings.length).toBeGreaterThan(0);
  });
});
