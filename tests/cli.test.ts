import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { runCli } from '../src/cli.js';

const gettyPath = resolve(__dirname, 'fixtures/getty-irises.json');
const brokenPath = resolve(__dirname, 'fixtures/broken-antipatterns.json');

describe('CLI runner', () => {
  it('exits 0 on valid fixture with stylish output', async () => {
    const { exitCode, output } = await runCli([gettyPath]);
    expect(exitCode).toBe(0);
    expect(output).toContain('Valid Linked Art v1.0 record');
    expect(output).toContain('viewer:Ready');
  });

  it('exits 1 on broken fixture and outputs valid JSON with --format json', async () => {
    const { exitCode, output } = await runCli([brokenPath, '--format', 'json']);
    expect(exitCode).toBe(1);
    const parsed = JSON.parse(output) as { valid: boolean; summary: { errors: number } };
    expect(parsed.valid).toBe(false);
    expect(parsed.summary.errors).toBeGreaterThan(0);
  });

  it('outputs valid SARIF 2.1.0 with --format sarif', async () => {
    const { exitCode, output } = await runCli([brokenPath, '--format', 'sarif']);
    expect(exitCode).toBe(1);
    const sarif = JSON.parse(output) as { version: string; runs: Array<{ results: unknown[] }> };
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs[0]?.results.length).toBeGreaterThan(0);
  });

  it('enforces --widget readiness requirement', async () => {
    const ok = await runCli([gettyPath, '--widget', 'geotrail']);
    expect(ok.exitCode).toBe(0);

    const fail = await runCli([brokenPath, '--widget', 'geotrail']);
    expect(fail.exitCode).toBe(1);
  });
});
