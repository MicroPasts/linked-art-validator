import type {
  JsonObject,
  ReadinessCheckItem,
  ReadinessStatus,
  WidgetId,
  WidgetReadiness,
} from '../core/types.js';
import {
  asArray,
  hasAatClassification,
  isPlainObject,
  isValidHttpUri,
  parseIsoDateToMs,
  walkJsonObjects,
} from '../core/utils.js';
import { AAT_PRIMARY_NAME } from './structural.js';

const WKT_REGEX =
  /^\s*(POINT|LINESTRING|POLYGON|MULTIPOINT|MULTILINESTRING|MULTIPOLYGON|GEOMETRYCOLLECTION)\s*(Z|M|ZM)?\s*\(.+\)\s*$/i;

export function hasValidSpatialDefinition(place: JsonObject): boolean {
  const definedBy = place['defined_by'];
  if (typeof definedBy === 'string') {
    if (WKT_REGEX.test(definedBy)) return true;
    // Also check if defined_by is a JSON-encoded GeoJSON string
    try {
      const parsed = JSON.parse(definedBy) as unknown;
      if (isPlainObject(parsed) && typeof parsed['type'] === 'string' && 'coordinates' in parsed) {
        return true;
      }
    } catch {
      // not JSON
    }
  }
  if (isPlainObject(definedBy)) {
    if (typeof definedBy['type'] === 'string' && 'coordinates' in definedBy) {
      return true;
    }
    if (typeof definedBy['content'] === 'string' && WKT_REGEX.test(definedBy['content'])) {
      return true;
    }
  }
  return false;
}

function computeStatusAndScore(checks: ReadinessCheckItem[]): {
  status: ReadinessStatus;
  score: number;
} {
  if (checks.length === 0) return { status: 'Incompatible', score: 0 };
  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  const requiredChecks = checks.filter((c) => c.required);
  const allRequiredPassed = requiredChecks.every((c) => c.passed);
  const anyRequiredPassed = requiredChecks.some((c) => c.passed);

  if (allRequiredPassed && score >= 75) {
    return { status: 'Ready', score };
  }
  if (allRequiredPassed || (anyRequiredPassed && score >= 40)) {
    return { status: 'Partial', score };
  }
  return { status: 'Incompatible', score };
}

function evaluateViewer(doc: JsonObject): WidgetReadiness {
  const checks: ReadinessCheckItem[] = [];

  // 1. Primary title
  const names = asArray(doc['identified_by']).filter(
    (n): n is JsonObject => isPlainObject(n) && n['type'] === 'Name' && typeof n['content'] === 'string',
  );
  const hasPrimaryName = names.some((n) => hasAatClassification(n, AAT_PRIMARY_NAME));
  const hasAnyTitle = names.length > 0 || (typeof doc['_label'] === 'string' && doc['_label'].trim() !== '');
  checks.push({
    id: 'viewer-title',
    label: 'Primary Title',
    passed: hasAnyTitle,
    required: true,
    detail: hasPrimaryName
      ? 'Primary Name (aat:300404670) present.'
      : names.length > 0
        ? 'Name present (consider adding aat:300404670 for explicit primary title).'
        : hasAnyTitle
          ? 'Fallback "_label" present, but structured Name in "identified_by" is recommended.'
          : 'Missing title ("identified_by" Name or "_label").',
    path: '/identified_by',
  });

  // 2. Object type classification
  const classifications = asArray(doc['classified_as']).filter(
    (c): c is JsonObject => isPlainObject(c) && (c['type'] === 'Type' || typeof c['id'] === 'string'),
  );
  checks.push({
    id: 'viewer-classification',
    label: 'Object Type Classification',
    passed: classifications.length > 0,
    required: true,
    detail:
      classifications.length > 0
        ? `${classifications.length} classification chip(s) found.`
        : 'Missing "classified_as" Type entries for object classification chips.',
    path: '/classified_as',
  });

  // 3. Production (actor or timespan)
  const prod = doc['produced_by'];
  const prodList = asArray(prod).filter(isPlainObject);
  const hasProductionInfo = prodList.some(
    (p) =>
      asArray(p['carried_out_by']).length > 0 ||
      isPlainObject(p['timespan']) ||
      asArray(p['part']).length > 0,
  );
  checks.push({
    id: 'viewer-production',
    label: 'Production Metadata',
    passed: hasProductionInfo,
    required: false,
    detail: hasProductionInfo
      ? 'Production event with actor/timespan present.'
      : 'No "produced_by" actor or timespan metadata found.',
    path: '/produced_by',
  });

  // 4. Medium / Materials
  const madeOf = asArray(doc['made_of']).filter(isPlainObject);
  checks.push({
    id: 'viewer-medium',
    label: 'Medium / Materials',
    passed: madeOf.length > 0,
    required: false,
    detail:
      madeOf.length > 0
        ? `${madeOf.length} material(s) declared in "made_of".`
        : 'No "made_of" materials declared.',
    path: '/made_of',
  });

  // 5. Dimensions
  const dims = asArray(doc['dimension']).filter(
    (d): d is JsonObject => isPlainObject(d) && typeof d['value'] === 'number',
  );
  checks.push({
    id: 'viewer-dimensions',
    label: 'Numeric Dimensions',
    passed: dims.length > 0,
    required: false,
    detail:
      dims.length > 0
        ? `${dims.length} valid numeric Dimension(s) found.`
        : 'No valid numeric "dimension" entries found.',
    path: '/dimension',
  });

  // 6. IIIF / Media Representation
  let hasMedia = false;
  for (const rep of asArray(doc['representation'])) {
    if (!isPlainObject(rep)) continue;
    for (const dig of asArray(rep['digitally_shown_by'])) {
      if (!isPlainObject(dig)) continue;
      if (asArray(dig['access_point']).length > 0 || asArray(dig['digitally_available_via']).length > 0) {
        hasMedia = true;
      }
    }
  }
  checks.push({
    id: 'viewer-iiif',
    label: 'IIIF / Visual Representation',
    passed: hasMedia,
    required: false,
    detail: hasMedia
      ? 'VisualItem with DigitalObject access_point or IIIF service found.'
      : 'No "representation" -> "digitally_shown_by" media chain found.',
    path: '/representation',
  });

  const { status, score } = computeStatusAndScore(checks);
  return {
    widget: 'viewer',
    packageName: '@micropasts/linked-art-viewer',
    status,
    score,
    summary:
      status === 'Ready'
        ? 'Ready for full rich card & IIIF rendering.'
        : status === 'Partial'
          ? 'Renders core metadata; some optional facets (IIIF, dimensions, or materials) are missing.'
          : 'Missing essential title or classification metadata required for viewer display.',
    checks,
  };
}

function evaluateTimeline(doc: JsonObject): WidgetReadiness {
  const provenanceEvents: Array<{ node: JsonObject; path: string }> = [];

  walkJsonObjects(doc, ({ node, path, parentKey }) => {
    const t = node['type'];
    if (
      parentKey === 'changed_ownership_through' ||
      t === 'Acquisition' ||
      t === 'Move' ||
      t === 'TransferOfCustody'
    ) {
      provenanceEvents.push({ node, path });
    }
  });

  const hasEvents = provenanceEvents.length > 0;
  const hasValidTimespans = provenanceEvents.some(({ node }) => {
    const ts = node['timespan'];
    if (!isPlainObject(ts)) return false;
    const b = typeof ts['begin_of_the_begin'] === 'string' ? parseIsoDateToMs(ts['begin_of_the_begin']) : null;
    const e = typeof ts['end_of_the_end'] === 'string' ? parseIsoDateToMs(ts['end_of_the_end']) : null;
    return b !== null || e !== null;
  });

  const hasActors = provenanceEvents.some(
    ({ node }) =>
      asArray(node['transferred_title_from']).length > 0 ||
      asArray(node['transferred_title_to']).length > 0 ||
      asArray(node['carried_out_by']).length > 0,
  );

  const hasCustodyOrLocation = provenanceEvents.some(
    ({ node }) =>
      asArray(node['moved_from']).length > 0 ||
      asArray(node['moved_to']).length > 0 ||
      asArray(node['transferred_custody_from']).length > 0 ||
      asArray(node['transferred_custody_to']).length > 0 ||
      asArray(node['took_place_at']).length > 0,
  );

  const checks: ReadinessCheckItem[] = [
    {
      id: 'timeline-events',
      label: 'Provenance Events',
      passed: hasEvents,
      required: true,
      detail: hasEvents
        ? `${provenanceEvents.length} provenance event(s) (Acquisition/Move/TransferOfCustody) found.`
        : 'No "changed_ownership_through", Acquisition, Move, or TransferOfCustody events found.',
      path: '/changed_ownership_through',
    },
    {
      id: 'timeline-timespans',
      label: 'Chronological TimeSpan Bounds',
      passed: hasValidTimespans,
      required: true,
      detail: hasValidTimespans
        ? 'ISO-8601 TimeSpan bounds present on provenance events.'
        : 'Provenance events lack valid ISO-8601 "timespan" bounds.',
    },
    {
      id: 'timeline-actors',
      label: 'Ownership / Transfer Actors',
      passed: hasActors,
      required: false,
      detail: hasActors
        ? 'Structured transferred_title_from/to or carried_out_by actors found.'
        : 'No transfer actors declared on provenance events.',
    },
    {
      id: 'timeline-custody',
      label: 'Custody / Location Steps',
      passed: hasCustodyOrLocation,
      required: false,
      detail: hasCustodyOrLocation
        ? 'Location or custody transitions present.'
        : 'No moved_from/moved_to or took_place_at steps found.',
    },
  ];

  const { status, score } = computeStatusAndScore(checks);
  return {
    widget: 'timeline',
    packageName: '@micropasts/provenance-timeline',
    status,
    score,
    summary:
      status === 'Ready'
        ? 'Ready for chronological provenance timeline visualization.'
        : status === 'Partial'
          ? 'Has provenance events, but missing dates, actors, or location context.'
          : 'No structured provenance events with chronological bounds found.',
    checks,
  };
}

function evaluateGeoTrail(doc: JsonObject): WidgetReadiness {
  const places: Array<{ node: JsonObject; path: string }> = [];
  const geolocatedPlaces: Array<{ node: JsonObject; path: string }> = [];

  walkJsonObjects(doc, ({ node, path }) => {
    if (node['type'] === 'Place') {
      places.push({ node, path });
      if (hasValidSpatialDefinition(node)) {
        geolocatedPlaces.push({ node, path });
      }
    }
  });

  const checks: ReadinessCheckItem[] = [
    {
      id: 'geotrail-places',
      label: 'Place Entities',
      passed: places.length > 0,
      required: true,
      detail:
        places.length > 0
          ? `${places.length} Place node(s) found in record.`
          : 'No Place entities found (e.g., in produced_by.took_place_at, current_location, or provenance).',
    },
    {
      id: 'geotrail-coords',
      label: 'WKT / GeoJSON Coordinates',
      passed: geolocatedPlaces.length > 0,
      required: true,
      detail:
        geolocatedPlaces.length > 0
          ? `${geolocatedPlaces.length} Place node(s) include valid WKT/GeoJSON "defined_by" geometry.`
          : 'Place nodes are missing WKT (e.g., "POINT(lon lat)") or GeoJSON in "defined_by".',
    },
    {
      id: 'geotrail-multi-step',
      label: 'Multi-Point Spatial Trail',
      passed: geolocatedPlaces.length >= 2,
      required: false,
      detail:
        geolocatedPlaces.length >= 2
          ? `${geolocatedPlaces.length} geolocated stops enable movement trail arcs.`
          : 'At least 2 geolocated Places are needed to render a movement trajectory (1 point renders a single pin).',
    },
  ];

  const { status, score } = computeStatusAndScore(checks);
  return {
    widget: 'geotrail',
    packageName: '@micropasts/linked-art-geotrail',
    status,
    score,
    summary:
      status === 'Ready'
        ? 'Ready for interactive spatial trail mapping.'
        : status === 'Partial'
          ? 'Contains Place references, but needs WKT/GeoJSON coordinates or additional stops.'
          : 'No geolocated Place nodes with WKT/GeoJSON "defined_by" coordinates found.',
    checks,
  };
}

function evaluateAnalytics(doc: JsonObject): WidgetReadiness {
  let actorCount = 0;
  let actorWithUriCount = 0;
  let validTimespanCount = 0;
  let classifiedEventCount = 0;

  walkJsonObjects(doc, ({ node }) => {
    const t = node['type'];
    if (t === 'Person' || t === 'Group') {
      actorCount++;
      if (typeof node['id'] === 'string' && isValidHttpUri(node['id'].trim())) {
        actorWithUriCount++;
      }
    }
    if (t === 'TimeSpan') {
      const b = typeof node['begin_of_the_begin'] === 'string' ? parseIsoDateToMs(node['begin_of_the_begin']) : null;
      const e = typeof node['end_of_the_end'] === 'string' ? parseIsoDateToMs(node['end_of_the_end']) : null;
      if (b !== null || e !== null) {
        validTimespanCount++;
      }
    }
    if (t === 'Acquisition' || t === 'Activity' || t === 'Production' || t === 'Move' || t === 'TransferOfCustody') {
      if (asArray(node['classified_as']).length > 0) {
        classifiedEventCount++;
      }
    }
  });

  const checks: ReadinessCheckItem[] = [
    {
      id: 'analytics-actors',
      label: 'Structured Actor URIs',
      passed: actorWithUriCount > 0,
      required: true,
      detail:
        actorWithUriCount > 0
          ? `${actorWithUriCount}/${actorCount} Person/Group actor(s) have resolvable HTTP(S) URIs.`
          : actorCount > 0
            ? `${actorCount} actor(s) found, but none have persistent HTTP(S) URIs for cross-record deduplication.`
            : 'No Person or Group actors found.',
    },
    {
      id: 'analytics-timespans',
      label: 'Normalized TimeSpan Ranges',
      passed: validTimespanCount > 0,
      required: true,
      detail:
        validTimespanCount > 0
          ? `${validTimespanCount} valid ISO-8601 TimeSpan(s) available for temporal aggregation.`
          : 'No valid ISO-8601 TimeSpan bounds found.',
    },
    {
      id: 'analytics-event-types',
      label: 'Classified Acquisition / Event Types',
      passed: classifiedEventCount > 0,
      required: false,
      detail:
        classifiedEventCount > 0
          ? `${classifiedEventCount} event(s) carry "classified_as" method/type vocabularies.`
          : 'Events lack "classified_as" terms (e.g., purchase, gift, bequest) for acquisition-method charts.',
    },
  ];

  const { status, score } = computeStatusAndScore(checks);
  return {
    widget: 'analytics',
    packageName: '@micropasts/provenance-analytics',
    status,
    score,
    summary:
      status === 'Ready'
        ? 'Ready for actor-network and temporal provenance analytics.'
        : status === 'Partial'
          ? 'Usable for partial analytics; add persistent actor URIs or classified event types.'
          : 'Lacks structured actor URIs and normalized TimeSpans required for analytics.',
    checks,
  };
}

export function evaluateWidgetReadiness(doc: JsonObject): Record<WidgetId, WidgetReadiness> {
  return {
    viewer: evaluateViewer(doc),
    timeline: evaluateTimeline(doc),
    geotrail: evaluateGeoTrail(doc),
    analytics: evaluateAnalytics(doc),
  };
}
