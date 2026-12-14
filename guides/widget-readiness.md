# @micropasts Widget Readiness Scoring

Beyond structural CIDOC-CRM linting, `@micropasts/linked-art-validator` evaluates whether a Linked Art record contains the specific properties needed by each downstream `@micropasts` web component.

Each widget receives a status (**`Ready`**, **`Partial`**, or **`Incompatible`**), a percentage score (`0–100%`), and an actionable checklist:

## 1. `@micropasts/linked-art-viewer`
- **Primary Title** *(required)*: `identified_by` `Name` with `content` (ideally classified with Getty `aat:300404670`) or `_label`.
- **Object Type Classification** *(required)*: `classified_as` `Type` entries for classification chips.
- **Production Metadata**: `produced_by` with `carried_out_by` actor or `timespan`.
- **Medium / Materials**: `made_of` material references.
- **Numeric Dimensions**: `dimension` entries with numeric `value` and `unit`.
- **IIIF / Visual Representation**: `representation` -> `digitally_shown_by` -> `access_point` or `digitally_available_via`.

## 2. `@micropasts/provenance-timeline`
- **Provenance Events** *(required)*: `changed_ownership_through`, `Acquisition`, `Move`, or `TransferOfCustody`.
- **Chronological TimeSpan Bounds** *(required)*: Valid ISO-8601 `begin_of_the_begin` / `end_of_the_end` on provenance events.
- **Ownership / Transfer Actors**: `transferred_title_from`, `transferred_title_to`, or `carried_out_by`.
- **Custody / Location Steps**: `moved_from`, `moved_to`, `transferred_custody_from/to`, or `took_place_at`.

## 3. `@micropasts/linked-art-geotrail`
- **Place Entities** *(required)*: `Place` nodes in production, discovery, current location, or provenance events.
- **WKT / GeoJSON Coordinates** *(required)*: Valid WKT (e.g., `POINT(4.8317 43.7893)`) or GeoJSON in `Place.defined_by`.
- **Multi-Point Spatial Trail**: 2+ geolocated `Place` nodes to render movement arcs.

## 4. `@micropasts/provenance-analytics`
- **Structured Actor URIs** *(required)*: `Person` / `Group` actors with persistent HTTP(S) `id` URIs.
- **Normalized TimeSpan Ranges** *(required)*: Valid ISO-8601 `TimeSpan` bounds.
- **Classified Acquisition / Event Types**: `classified_as` vocabularies on events (e.g., purchase, gift, bequest, loan).
