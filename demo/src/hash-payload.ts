export async function decodeHashPayload(hash: string): Promise<string | null> {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const generatorPayload = params.get('json-gz');
  const encoded = params.get('z') ?? generatorPayload;
  if (encoded === null) return null;
  if (!encoded.trim()) throw new Error('Empty payload');

  const base64 = encoded.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // The generator falls back to uncompressed UTF-8 when CompressionStream is unavailable.
  if (!params.has('z') && (bytes[0] !== 0x1f || bytes[1] !== 0x8b)) {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    JSON.parse(text);
    return text;
  }

  const formats: CompressionFormat[] = ['gzip', 'deflate', 'deflate-raw'];
  let lastErr: unknown;
  for (const format of formats) {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
      return await new Response(stream).text();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Unsupported compressed payload');
}
