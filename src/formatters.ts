import type { ValidationIssue, ValidationResult, WidgetId } from './core/types.js';

export interface FileReport {
  target: string;
  result: ValidationResult;
}

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function colorize(text: string, code: string, useColor: boolean): string {
  return useColor ? `${code}${text}${ANSI.reset}` : text;
}

export function formatStylish(reports: FileReport[], useColor = true): string {
  const lines: string[] = [];

  for (const { target, result } of reports) {
    lines.push('');
    lines.push(colorize(target, ANSI.bold, useColor));

    if (result.issues.length === 0) {
      lines.push(colorize('  ✓ Valid Linked Art v1.0 record (0 issues)', ANSI.green, useColor));
    } else {
      for (const issue of result.issues) {
        const loc = issue.location ? `${issue.location.line}:${issue.location.column}` : '-';
        const sevColor =
          issue.severity === 'error'
            ? ANSI.red
            : issue.severity === 'warning'
              ? ANSI.yellow
              : ANSI.cyan;
        const sevLabel = colorize(issue.severity.padEnd(7), sevColor, useColor);
        const ruleLabel = colorize(issue.ruleId, ANSI.dim, useColor);
        const pathLabel = colorize(issue.path, ANSI.blue, useColor);

        lines.push(`  ${loc.padEnd(8)} ${sevLabel} ${issue.message}  ${ruleLabel} (${pathLabel})`);
        if (issue.fix) {
          lines.push(colorize(`           Fix: ${issue.fix}`, ANSI.dim, useColor));
        }
      }
    }

    // Widget readiness summary bar
    const widgets: WidgetId[] = ['viewer', 'timeline', 'geotrail', 'analytics'];
    const badges = widgets.map((w) => {
      const r = result.readiness[w];
      const badgeColor =
        r.status === 'Ready' ? ANSI.green : r.status === 'Partial' ? ANSI.yellow : ANSI.red;
      return `${w}:${colorize(`${r.status}(${r.score}%)`, badgeColor, useColor)}`;
    });
    lines.push(`  Widgets: ${badges.join(' | ')}`);
  }

  const totalErrors = reports.reduce((acc, r) => acc + r.result.summary.errors, 0);
  const totalWarnings = reports.reduce((acc, r) => acc + r.result.summary.warnings, 0);
  const totalInfos = reports.reduce((acc, r) => acc + r.result.summary.infos, 0);

  lines.push('');
  const summaryLine = `Checked ${reports.length} file(s): ${totalErrors} error(s), ${totalWarnings} warning(s), ${totalInfos} info(s).`;
  lines.push(
    colorize(
      summaryLine,
      totalErrors > 0 ? ANSI.red : totalWarnings > 0 ? ANSI.yellow : ANSI.green,
      useColor,
    ),
  );

  return lines.join('\n');
}

export function formatJson(reports: FileReport[]): string {
  const payload = reports.map(({ target, result }) => ({
    target,
    valid: result.valid,
    conformance: result.conformance,
    summary: result.summary,
    metadata: result.metadata,
    readiness: result.readiness,
    issues: result.issues,
  }));
  return JSON.stringify(reports.length === 1 ? payload[0] : payload, null, 2);
}

function sarifLevel(issue: ValidationIssue): 'error' | 'warning' | 'note' {
  if (issue.severity === 'error') return 'error';
  if (issue.severity === 'warning') return 'warning';
  return 'note';
}

export function formatSarif(reports: FileReport[]): string {
  const ruleMap = new Map<string, { id: string; shortDescription: { text: string }; help: { text: string } }>();
  const results: Array<Record<string, unknown>> = [];

  for (const { target, result } of reports) {
    for (const issue of result.issues) {
      if (!ruleMap.has(issue.ruleId)) {
        ruleMap.set(issue.ruleId, {
          id: issue.ruleId,
          shortDescription: { text: issue.message },
          help: { text: issue.explanation },
        });
      }

      const physicalLocation: Record<string, unknown> = {
        artifactLocation: { uri: target },
      };

      if (issue.location) {
        physicalLocation['region'] = {
          startLine: issue.location.line,
          startColumn: issue.location.column,
          endLine: issue.location.endLine,
          endColumn: issue.location.endColumn,
        };
      }

      results.push({
        ruleId: issue.ruleId,
        level: sarifLevel(issue),
        message: {
          text: `${issue.message} (JSON Pointer: ${issue.path})${issue.fix ? ` — Fix: ${issue.fix}` : ''}`,
        },
        locations: [{ physicalLocation }],
      });
    }
  }

  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: '@micropasts/linked-art-validator',
            version: '1.0.0',
            informationUri: 'https://github.com/MicroPasts/linked-art-validator',
            rules: Array.from(ruleMap.values()),
          },
        },
        results,
      },
    ],
  };

  return JSON.stringify(sarif, null, 2);
}
