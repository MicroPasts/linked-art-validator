# Validation Rule Reference

Every issue emitted by `@micropasts/linked-art-validator` includes a deterministic `ruleId`, `severity`, `category`, RFC 6901 JSON Pointer `path`, human-readable `explanation`, optional `fix` snippet, and 1-based `location` (when raw JSON text is provided).

## Structural & Profile Rules (`src/rules/structural.ts`)

| Rule ID | Severity | Category | Description |
| --- | --- | --- | --- |
| `LA-PARSE-001` | Error | Structure | Invalid JSON syntax with exact line/column reporting. |
| `LA-STRUCT-000` | Error | Structure | Document root must be a JSON object. |
| `LA-STRUCT-001` | Error | Structure | Missing required `@context` declaration. |
| `LA-STRUCT-002` | Warning | Structure | Legacy or non-canonical `@context` URI (expected `https://linked.art/ns/v1/linked-art.json`). |
| `LA-STRUCT-003` | Error | Structure | Top-level resource is missing a valid string `id` URI. |
| `LA-STRUCT-004` | Error | Structure | Top-level resource is missing a valid `type` property. |
| `LA-STRUCT-005` | Error | Structure | Node `type` must be a string. |
| `LA-STRUCT-006` | Warning | Structure | Unrecognized Linked Art / CIDOC-CRM class name in `type`. |
| `LA-STRUCT-007` | Warning | Structure | Nested Linked Art entity node is missing an explicit `type`. |
| `LA-STRUCT-008` | Error | Structure | `Dimension.value` is missing or non-numeric (e.g., string `"45.5"`). |
| `LA-STRUCT-009` | Error | Structure | `Name`, `Identifier`, or `LinguisticObject` uses `value` instead of `content`. |
| `LA-STRUCT-010` | Error | Structure | `Name`, `Identifier`, or `LinguisticObject` `content` is not a string. |
| `LA-STRUCT-011` | Error | Structure | `classified_as` contains a non-`Type` node (e.g., `LinguisticObject` or `Name`). |
| `LA-STRUCT-012` | Error | Structure | `referred_to_by` contains a non-`LinguisticObject` node. |
| `LA-STRUCT-013` | Error | Structure | `identified_by` contains a node other than `Name` or `Identifier`. |
| `LA-STRUCT-014` | Warning | Structure | Multiple `Name` entries without a primary-name qualifier (`aat:300404670`). |

## TimeSpan Rules (`src/rules/structural.ts`)

| Rule ID | Severity | Category | Description |
| --- | --- | --- | --- |
| `LA-TIME-001` | Warning | TimeSpan | `TimeSpan` is missing both `begin_of_the_begin` and `end_of_the_end`. |
| `LA-TIME-002` | Error | TimeSpan | Malformed ISO-8601 date in `begin_of_the_begin`. |
| `LA-TIME-003` | Error | TimeSpan | Malformed ISO-8601 date in `end_of_the_end`. |
| `LA-TIME-004` | Error | TimeSpan | Inverted `TimeSpan` interval (`begin_of_the_begin` > `end_of_the_end`). |

## Vocabulary & Authority Rules (`src/rules/vocabularies.ts`)

| Rule ID | Severity | Category | Description |
| --- | --- | --- | --- |
| `LA-VOCAB-001` | Error | Vocabulary | Node `id` is empty or non-string. |
| `LA-VOCAB-002` | Error | Vocabulary | Non-URI string label (e.g., `"oil on canvas"`) masquerading as an `id`. |
| `LA-VOCAB-003` | Error | Vocabulary | Vocabulary property (`classified_as`, `technique`, `made_of`, `unit`) contains a primitive instead of an object. |
| `LA-VOCAB-004` | Warning | Vocabulary | Vocabulary reference is missing a human-readable `_label` fallback. |
| `LA-VOCAB-005` | Warning | Vocabulary | Malformed Getty AAT URI (e.g., trailing `.json` or non-numeric ID). |
| `LA-VOCAB-006` | Info | Vocabulary | `MeasurementUnit` URI is not a standard Getty AAT or Wikidata URI. |
| `LA-VOCAB-007` | Warning | Vocabulary | Mixed `http://` and `https://` schemes for Getty Vocabulary (`vocab.getty.edu`) URIs. |

## Reference & IIIF Media Integrity Rules (`src/rules/references.ts`)

| Rule ID | Severity | Category | Description |
| --- | --- | --- | --- |
| `LA-IIIF-001` | Warning | IIIF | `representation` entry is not typed as `VisualItem`. |
| `LA-IIIF-002` | Warning | IIIF | `VisualItem` representation is missing `digitally_shown_by`. |
| `LA-IIIF-003` | Warning | IIIF | `DigitalObject` has neither `access_point` nor `digitally_available_via`. |
| `LA-IIIF-004` | Error | IIIF | `DigitalService` in `digitally_available_via` is missing `access_point`. |
| `LA-IIIF-005` | Info | IIIF | `DigitalService` is missing a standard IIIF Image/Presentation API 2.0 or 3.0 `conforms_to` URI. |
| `LA-REF-001` | Error | Reference | Self-referential `part`, `part_of`, or `member_of` loop. |
| `LA-REF-002` | Error | Reference | Unresolved internal blank-node (`_:...`) reference. |
| `LA-REF-003` | Error | Reference | Multi-hop circular cycle in `part` / `member_of` hierarchy. |
| `LA-REF-004` | Warning | Reference | External URI returned non-2xx HTTP status (when `resolveExternal: true`). |
| `LA-REF-005` | Info | Reference | External URI could not be verified due to network/CORS/timeout error (when `resolveExternal: true`). |
