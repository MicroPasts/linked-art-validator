# Programmatic API Reference

## `validateLinkedArt(input)`

Synchronously validates a Linked Art JSON-LD string or parsed JavaScript object.

```ts
import { validateLinkedArt, type ValidationResult } from '@micropasts/linked-art-validator';

const result: ValidationResult = validateLinkedArt(rawJsonString);
```

### Return Value (`ValidationResult`)

| Property | Type | Description |
| --- | --- | --- |
| `valid` | `boolean` | `true` when `summary.errors === 0`. |
| `conformance` | `'Valid' \| 'Warnings' \| 'Invalid'` | High-level Linked Art v1.0 conformance status. |
| `issues` | `ValidationIssue[]` | Detailed lint issues with `ruleId`, `severity`, `category`, `path`, `message`, `explanation`, optional `fix`, and `location`. |
| `summary` | `{ errors, warnings, infos, total }` | Issue counts by severity. |
| `readiness` | `Record<WidgetId, WidgetReadiness>` | Readiness scorecards for `viewer`, `timeline`, `geotrail`, and `analytics`. |
| `metadata` | `{ id?, type?, label?, context? }` | Extracted top-level entity metadata. |
| `sourceMap` | `Record<string, SourceLocation>` | RFC 6901 JSON Pointer to source location map (when input is a string). |

## `validateLinkedArtAsync(input, options)`

Asynchronously validates a record and optionally performs HTTP `HEAD` checks on external URIs and IIIF access points.

```ts
import { validateLinkedArtAsync } from '@micropasts/linked-art-validator';

const result = await validateLinkedArtAsync(rawJsonString, {
  resolveExternal: true,
  maxConcurrency: 4,
  timeoutMs: 5000,
});
```

## `parseJsonWithLocations(rawText)`

Exposes the underlying zero-dependency JSON AST parser for custom tooling:

```ts
import { parseJsonWithLocations } from '@micropasts/linked-art-validator';

const { data, sourceMap, error } = parseJsonWithLocations(rawJsonString);
console.log(sourceMap['/produced_by/timespan/begin_of_the_begin']);
// { line: 84, column: 7, offset: 2140, endLine: 84, endColumn: 52, endOffset: 2185 }
```
