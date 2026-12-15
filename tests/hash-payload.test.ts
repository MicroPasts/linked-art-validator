import { gzipSync, deflateSync, deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeHashPayload } from '../demo/src/hash-payload.js';

const json = JSON.stringify({ type: 'HumanMadeObject', _label: 'Café 🏺' });
const encode = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

describe('workbench URL payloads', () => {
  it('decodes the gzip link produced by the generator', async () => {
    expect(await decodeHashPayload(`#json-gz=${encode(gzipSync(json))}`)).toBe(json);
  });

  it('decodes the generator fallback when compression is unavailable', async () => {
    expect(await decodeHashPayload(`#json-gz=${encode(Buffer.from(json))}`)).toBe(json);
  });

  it.each([gzipSync, deflateSync, deflateRawSync])('preserves existing compressed share links', async (compress) => {
    expect(await decodeHashPayload(`#z=${encode(compress(json))}`)).toBe(json);
  });

  it('ignores unrelated fragments and reports invalid payloads', async () => {
    expect(await decodeHashPayload('#other=value')).toBeNull();
    await expect(decodeHashPayload('#json-gz=')).rejects.toThrow();
    await expect(decodeHashPayload(`#json-gz=${encode(Buffer.from('not JSON'))}`)).rejects.toThrow();
    await expect(decodeHashPayload('#z=invalid')).rejects.toThrow();
  });
});
