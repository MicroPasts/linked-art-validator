# Getting Started

`@micropasts/linked-art-validator` is a zero-runtime-dependency TypeScript library, CLI tool, and interactive diagnostic workbench for validating **Linked Art v1.0 / CIDOC-CRM** JSON-LD records and evaluating readiness across the `@micropasts` component ecosystem.

## Installation

Install the package from npm:

```bash
npm install @micropasts/linked-art-validator
```

Or run the CLI directly without installing:

```bash
npx @micropasts/linked-art-validator record.jsonld
```

## Quickstart (TypeScript / JavaScript)

```ts
import { validateLinkedArt } from '@micropasts/linked-art-validator';

const rawJson = `{
  "@context": "https://linked.art/ns/v1/linked-art.json",
  "id": "https://example.org/object/1",
  "type": "HumanMadeObject",
  "identified_by": [{ "type": "Name", "content": "Bronze Axe Head" }],
  "classified_as": [{ "id": "https://vocab.getty.edu/aat/300024664", "type": "Type", "_label": "axes (tools)" }]
}`;

const result = validateLinkedArt(rawJson);

console.log(result.conformance); // "Valid"
console.log(result.readiness.viewer.status); // "Partial" or "Ready"
```

Passing the **raw JSON string** (rather than a pre-parsed object) enables exact 1-based `line` and `column` source locations for every reported issue via the built-in RFC 6901 JSON Pointer AST parser.

## Next Steps

- [Programmatic API](./api.md)
- [CLI & GitHub Actions SARIF Guide](./cli.md)
- [Widget Readiness Scoring](./widget-readiness.md)
- [Complete Rule Reference](../RULES.md)
