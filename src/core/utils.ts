import type { JsonObject } from './types.js';
import { joinPointer } from './parser.js';

export function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

export function isValidHttpUri(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidUriOrUrn(value: string): boolean {
  if (value.startsWith('_:')) return true; // blank node
  if (value.startsWith('urn:')) return value.length > 4;
  return isValidHttpUri(value);
}

export interface WalkNode {
  node: JsonObject;
  path: string;
  parentKey?: string;
}

/**
 * Depth-first traversal of all JSON objects in a Linked Art payload,
 * yielding each object with its RFC 6901 JSON Pointer.
 */
export function walkJsonObjects(
  root: unknown,
  visitor: (entry: WalkNode) => void,
  path = '',
  parentKey?: string,
  visited = new Set<object>(),
): void {
  if (Array.isArray(root)) {
    if (visited.has(root)) return;
    visited.add(root);
    for (let i = 0; i < root.length; i++) {
      walkJsonObjects(root[i], visitor, joinPointer(path, i), parentKey, visited);
    }
    return;
  }

  if (!isPlainObject(root)) return;
  if (visited.has(root)) return;
  visited.add(root);

  visitor({ node: root, path: path === '' ? '/' : path, parentKey });

  for (const [key, val] of Object.entries(root)) {
    walkJsonObjects(val, visitor, joinPointer(path, key), key, visited);
  }
}

/**
 * Parses an ISO-8601 date or datetime string (including negative BCE years)
 * into a comparable timestamp in milliseconds, or returns null if malformed.
 */
export function parseIsoDateToMs(value: string): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  // Support standard ISO-8601: YYYY, YYYY-MM, YYYY-MM-DD, full datetime with Z or offset, and BCE (-YYYY)
  const isoRegex =
    /^(-?\d{4,6})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?)?)?$/;
  const match = isoRegex.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : 1;
  const day = match[3] ? Number(match[3]) : 1;
  const hour = match[4] ? Number(match[4]) : 0;
  const minute = match[5] ? Number(match[5]) : 0;
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute, second, 0);
  const ms = d.getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Normalizes a Getty AAT URI (http or https) to its canonical numeric ID, e.g. "300404670".
 */
export function extractAatId(uri: string): string | null {
  const match = /^https?:\/\/vocab\.getty\.edu\/aat\/(\d+)\/?$/i.exec(uri.trim());
  return match ? match[1]! : null;
}

/**
 * Checks whether a node's `classified_as` array includes a specific Getty AAT concept ID.
 */
export function hasAatClassification(node: JsonObject, aatId: string): boolean {
  const classifications = asArray(node['classified_as']);
  return classifications.some((item) => {
    if (!isPlainObject(item)) return false;
    const id = item['id'];
    if (typeof id !== 'string') return false;
    return extractAatId(id) === aatId || id === `aat:${aatId}`;
  });
}
