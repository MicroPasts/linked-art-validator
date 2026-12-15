# @micropasts/linked-art-validator

[![CI](https://github.com/MicroPasts/linked-art-validator/actions/workflows/ci.yml/badge.svg)](https://github.com/MicroPasts/linked-art-validator/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@micropasts/linked-art-validator.svg)](https://www.npmjs.com/package/@micropasts/linked-art-validator)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Zero-runtime-dependency TypeScript library, CLI tool, and interactive GitHub Pages diagnostic workbench for validating **Linked Art v1.0 / CIDOC-CRM** JSON-LD payloads and scoring downstream widget readiness across the `@micropasts` cultural heritage component ecosystem:

- **`@micropasts/linked-art-viewer`** — core object metadata, classification chips, primary title (`aat:300404670`), measurements, materials, and IIIF media.
- **`@micropasts/provenance-timeline`** — `changed_ownership_through`, `Acquisition`, `Move`, `TransferOfCustody`, actors, and ISO-8601 `timespan` bounds.
- **`@micropasts/linked-art-geotrail`** — `Place` nodes with valid WKT/GeoJSON `defined_by` coordinates and multi-step spatial trajectories.
- **`@micropasts/provenance-analytics`** — structured `Person`/`Group` URIs, normalized `TimeSpan` ranges, and classified event/acquisition types.

---

## Installation

```bash
npm install @micropasts/linked-art-validator
```

Or run directly via `npx`:

```bash
npx @micropasts/linked-art-validator record.jsonld
```

---

## Programmatic API

```ts
import { validateLinkedArt, validateLinkedArtAsync } from '@micropasts/linked-art-validator';

// Synchronous validation (pass raw JSON string for exact line/column source locations)
const result = validateLinkedArt(rawJsonString);

console.log(result.conformance); // "Valid" | "Warnings" | "Invalid"
console.log(result.readiness.viewer.status); // "Ready" | "Partial" | "Incompatible"

for (const issue of result.issues) {
  console.log(
    `[${issue.severity}] ${issue.ruleId} at ${issue.path} (L${issue.location?.line}): ${issue.message}`
  );
}

// Optional async mode with external URI / IIIF manifest HEAD checks
const asyncResult = await validateLinkedArtAsync(rawJsonString, {
  resolveExternal: true,
  maxConcurrency: 4,
  timeoutMs: 5000,
});
```

---

## CLI & CI Usage

```bash
# Validate a local file, directory, or remote Linked Art URI
npx @micropasts/linked-art-validator tests/fixtures/getty-irises.json

# Output SARIF 2.1.0 for GitHub Actions Code Scanning annotations
npx @micropasts/linked-art-validator ./records --format sarif > results.sarif

# Strict mode (warnings exit 1) + enforce readiness for a specific widget
npx @micropasts/linked-art-validator ./records --strict --widget geotrail

# Opt-in external URI / IIIF access_point resolution
npx @micropasts/linked-art-validator record.json --resolve-external
```

### CLI Flags

| Flag | Description |
| --- | --- |
| `-f, --format <stylish\|json\|sarif>` | Output format (default: `stylish`) |
| `--strict` | Exit with code `1` if any warnings are present |
| `-w, --widget <viewer\|timeline\|geotrail\|analytics>` | Exit with code `1` if target widget readiness is not `Ready` |
| `--resolve-external` | Perform opt-in HTTP `HEAD` checks on external URIs and IIIF endpoints |
| `-h, --help` | Print CLI help |

---

## Validation Rules

See [RULES.md](./RULES.md) for the complete rule reference table (`LA-STRUCT-*`, `LA-TIME-*`, `LA-VOCAB-*`, `LA-IIIF-*`, `LA-REF-*`).

---

## Interactive Workbench

The [workbench](https://micropasts.github.io/linked-art-validator/workbench.html) accepts generator links with a `#json-gz=` Base64URL-encoded gzip JSON payload and loads and validates the record automatically. It also accepts the generator's uncompressed Base64URL fallback and its own `#z=` compressed share links. URL fragments stay in the browser rather than being sent to the server.

---

## Development

```bash
npm install
npm test          # Run Vitest unit & CLI test suite
npm run typecheck # Strict TypeScript check
npm run build     # Build ES/UMD library, CLI binary, and .d.ts types
npm run dev       # Launch interactive diagnostic workbench locally
npm run build:demo # Build static GitHub Pages bundle into docs
```

---

## License

MIT © MicroPasts
