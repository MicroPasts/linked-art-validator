import { readFileSync, statSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validateLinkedArtAsync } from './core/validator.js';
import type { WidgetId } from './core/types.js';
import { formatJson, formatSarif, formatStylish, type FileReport } from './formatters.js';

export interface CliOptions {
  targets: string[];
  format: 'stylish' | 'json' | 'sarif';
  strict: boolean;
  widget?: WidgetId;
  resolveExternal: boolean;
  help: boolean;
}

const VALID_WIDGETS = new Set<WidgetId>(['viewer', 'timeline', 'geotrail', 'analytics']);

export function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    targets: [],
    format: 'stylish',
    strict: false,
    resolveExternal: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--strict') {
      options.strict = true;
    } else if (arg === '--resolve-external') {
      options.resolveExternal = true;
    } else if (arg === '--format' || arg === '-f') {
      const next = argv[++i];
      if (next === 'stylish' || next === 'json' || next === 'sarif') {
        options.format = next;
      } else {
        throw new Error(`Invalid --format value "${next ?? ''}". Expected stylish, json, or sarif.`);
      }
    } else if (arg.startsWith('--format=')) {
      const val = arg.slice('--format='.length);
      if (val === 'stylish' || val === 'json' || val === 'sarif') {
        options.format = val;
      } else {
        throw new Error(`Invalid --format value "${val}". Expected stylish, json, or sarif.`);
      }
    } else if (arg === '--widget' || arg === '-w') {
      const next = argv[++i] as WidgetId | undefined;
      if (next && VALID_WIDGETS.has(next)) {
        options.widget = next;
      } else {
        throw new Error(
          `Invalid --widget value "${next ?? ''}". Expected viewer, timeline, geotrail, or analytics.`,
        );
      }
    } else if (arg.startsWith('--widget=')) {
      const val = arg.slice('--widget='.length) as WidgetId;
      if (VALID_WIDGETS.has(val)) {
        options.widget = val;
      } else {
        throw new Error(
          `Invalid --widget value "${val}". Expected viewer, timeline, geotrail, or analytics.`,
        );
      }
    } else if (!arg.startsWith('-')) {
      options.targets.push(arg);
    } else {
      throw new Error(`Unknown option "${arg}". Use --help for usage.`);
    }
  }

  return options;
}

function expandTarget(target: string): string[] {
  if (/^https?:\/\//i.test(target)) {
    return [target];
  }
  const abs = resolve(target);
  const st = statSync(abs);
  if (st.isDirectory()) {
    const files: string[] = [];
    for (const entry of readdirSync(abs)) {
      if (entry.endsWith('.json') || entry.endsWith('.jsonld')) {
        files.push(join(abs, entry));
      }
    }
    return files;
  }
  return [target];
}

async function loadTargetContent(target: string): Promise<string> {
  if (/^https?:\/\//i.test(target)) {
    const res = await fetch(target, {
      headers: { Accept: 'application/ld+json, application/json' },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${target}: HTTP ${res.status} ${res.statusText}`);
    }
    return await res.text();
  }
  return readFileSync(resolve(target), 'utf-8');
}

export function printHelp(): string {
  return [
    '@micropasts/linked-art-validator — Linked Art v1.0 Linter & Widget-Readiness Diagnostic',
    '',
    'Usage:',
    '  npx @micropasts/linked-art-validator <file-or-dir-or-url...> [options]',
    '',
    'Options:',
    '  -f, --format <stylish|json|sarif>   Output format (default: stylish)',
    '  --strict                            Treat warnings as non-zero exit codes',
    '  -w, --widget <widget>               Require Ready status for target widget:',
    '                                      viewer | timeline | geotrail | analytics',
    '  --resolve-external                  Opt-in HTTP HEAD check for external URIs & IIIF',
    '  -h, --help                          Show this help message',
  ].join('\n');
}

export async function runCli(argv: string[]): Promise<{ exitCode: number; output: string }> {
  let options: CliOptions;
  try {
    options = parseCliArgs(argv);
  } catch (err) {
    return { exitCode: 2, output: `Error: ${(err as Error).message}\n` };
  }

  if (options.help || options.targets.length === 0) {
    return { exitCode: options.help ? 0 : 2, output: `${printHelp()}\n` };
  }

  const expandedTargets: string[] = [];
  for (const t of options.targets) {
    try {
      expandedTargets.push(...expandTarget(t));
    } catch (err) {
      return { exitCode: 2, output: `Error reading "${t}": ${(err as Error).message}\n` };
    }
  }

  const reports: FileReport[] = [];
  for (const target of expandedTargets) {
    try {
      const content = await loadTargetContent(target);
      const result = await validateLinkedArtAsync(content, {
        resolveExternal: options.resolveExternal,
      });
      reports.push({ target, result });
    } catch (err) {
      return { exitCode: 2, output: `Error loading "${target}": ${(err as Error).message}\n` };
    }
  }

  let output: string;
  if (options.format === 'json') {
    output = `${formatJson(reports)}\n`;
  } else if (options.format === 'sarif') {
    output = `${formatSarif(reports)}\n`;
  } else {
    output = `${formatStylish(reports, Boolean(process.stdout.isTTY))}\n`;
  }

  let exitCode = 0;
  for (const { result } of reports) {
    if (result.summary.errors > 0) {
      exitCode = 1;
    }
    if (options.strict && result.summary.warnings > 0) {
      exitCode = 1;
    }
    if (options.widget && result.readiness[options.widget].status !== 'Ready') {
      exitCode = 1;
    }
  }

  return { exitCode, output };
}

// Execute when invoked directly as a CLI binary
const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('cli.js') || process.argv[1].endsWith('cli.ts'));

if (isMain) {
  runCli(process.argv.slice(2)).then(({ exitCode, output }) => {
    process.stdout.write(output);
    process.exit(exitCode);
  });
}
