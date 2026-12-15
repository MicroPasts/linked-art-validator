import {
  validateLinkedArt,
  type ValidationIssue,
  type ValidationResult,
  type WidgetId,
} from '@micropasts/linked-art-validator';
import { PRESETS } from './presets.js';

const jsonInput = document.getElementById('json-input') as HTMLTextAreaElement;
const presetSelect = document.getElementById('preset-select') as HTMLSelectElement;
const fetchForm = document.getElementById('fetch-form') as HTMLFormElement;
const remoteUriInput = document.getElementById('remote-uri') as HTMLInputElement;
const batchUpload = document.getElementById('batch-upload') as HTMLInputElement;
const batchPanel = document.getElementById('batch-panel') as HTMLElement;
const batchTableWrap = document.getElementById('batch-table-wrap') as HTMLElement;
const closeBatchBtn = document.getElementById('close-batch-btn') as HTMLButtonElement;
const statusBanner = document.getElementById('status-banner') as HTMLElement;
const scorecardGrid = document.getElementById('scorecard-grid') as HTMLElement;
const issuesList = document.getElementById('issues-list') as HTMLElement;
const issueCountBadge = document.getElementById('issue-count-badge') as HTMLElement;
const filterSeverity = document.getElementById('filter-severity') as HTMLSelectElement;
const filterCategory = document.getElementById('filter-category') as HTMLSelectElement;
const readinessDetails = document.getElementById('readiness-details') as HTMLElement;
const livePreviewContainer = document.getElementById('live-preview-container') as HTMLElement;
const highlightPreview = document.getElementById('highlight-preview') as HTMLElement;
const validateBtn = document.getElementById('validate-btn') as HTMLButtonElement;
const formatJsonBtn = document.getElementById('format-json-btn') as HTMLButtonElement;
const exportMdBtn = document.getElementById('export-md-btn') as HTMLButtonElement;
const exportJsonBtn = document.getElementById('export-json-btn') as HTMLButtonElement;
const shareLinkBtn = document.getElementById('share-link-btn') as HTMLButtonElement;
const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;

async function compressToBase64Url(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (let i = 0; i < compressed.length; i++) {
    binary += String.fromCharCode(compressed[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function decompressFromBase64Url(encoded: string): Promise<string> {
  const cleaned = decodeURIComponent(encoded).trim().replace(/\s+/g, '');
  const base64 = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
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

let currentResult: ValidationResult | null = null;

function showBanner(msg: string): void {
  statusBanner.textContent = msg;
  statusBanner.hidden = false;
}

function hideBanner(): void {
  statusBanner.hidden = true;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderScorecards(result: ValidationResult): void {
  const confBadgeClass = `badge-${result.conformance.toLowerCase()}`;
  const cards: string[] = [
    `
    <article class="scorecard">
      <div class="scorecard-top">
        <span class="scorecard-title">Linked Art v1.0 Core</span>
        <span class="badge ${confBadgeClass}">${result.conformance}</span>
      </div>
      <div class="scorecard-sub">
        ${result.summary.errors} error(s) &middot; ${result.summary.warnings} warning(s) &middot; ${result.summary.infos} info
      </div>
    </article>
  `,
  ];

  const widgetOrder: WidgetId[] = ['viewer', 'timeline', 'geotrail', 'analytics'];
  for (const w of widgetOrder) {
    const r = result.readiness[w];
    const statusClass = `badge-${r.status.toLowerCase()}`;
    cards.push(`
      <article class="scorecard">
        <div class="scorecard-top">
          <span class="scorecard-title">${escapeHtml(r.packageName.replace('@micropasts/', ''))}</span>
          <span class="badge ${statusClass}">${r.status} (${r.score}%)</span>
        </div>
        <div class="scorecard-sub">${escapeHtml(r.summary)}</div>
      </article>
    `);
  }

  scorecardGrid.innerHTML = cards.join('');
}

function focusLineInEditor(issue: ValidationIssue): void {
  if (!issue.location) return;
  const lines = jsonInput.value.split('\n');
  const lineIdx = Math.max(0, issue.location.line - 1);
  const targetLine = lines[lineIdx] ?? '';

  // Compute character offset to select the line in textarea
  let offset = 0;
  for (let i = 0; i < lineIdx; i++) {
    offset += (lines[i]?.length ?? 0) + 1;
  }
  jsonInput.focus();
  jsonInput.setSelectionRange(offset, offset + targetLine.length);

  highlightPreview.hidden = false;
  highlightPreview.textContent = `Line ${issue.location.line}, Col ${issue.location.column} (${issue.path}):\n${targetLine.trim()}`;
}

function renderIssues(result: ValidationResult): void {
  const sev = filterSeverity.value;
  const cat = filterCategory.value;

  const filtered = result.issues.filter((i) => {
    if (sev !== 'all' && i.severity !== sev) return false;
    if (cat !== 'all' && i.category !== cat) return false;
    return true;
  });

  issueCountBadge.textContent = String(result.issues.length);

  if (filtered.length === 0) {
    issuesList.innerHTML = `<p class="scorecard-sub">No issues match the current filter.</p>`;
    return;
  }

  issuesList.innerHTML = '';
  for (const issue of filtered) {
    const card = document.createElement('article');
    card.className = 'issue-card';
    card.tabIndex = 0;
    const locText = issue.location ? `L${issue.location.line}:${issue.location.column}` : '';
    card.innerHTML = `
      <div class="issue-header">
        <span class="badge badge-${issue.severity}">${issue.severity}</span>
        <strong>${escapeHtml(issue.ruleId)}</strong>
        <span class="issue-path">${escapeHtml(issue.path)}</span>
        <span class="scorecard-sub">${locText}</span>
      </div>
      <div class="issue-message">${escapeHtml(issue.message)}</div>
      <p class="issue-explanation">${escapeHtml(issue.explanation)}</p>
      ${issue.fix ? `<div class="issue-fix"><strong>How to fix:</strong> ${escapeHtml(issue.fix)}</div>` : ''}
    `;
    card.addEventListener('click', () => focusLineInEditor(issue));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        focusLineInEditor(issue);
      }
    });
    issuesList.appendChild(card);
  }
}

function renderReadinessDetails(result: ValidationResult): void {
  const widgetOrder: WidgetId[] = ['viewer', 'timeline', 'geotrail', 'analytics'];
  readinessDetails.innerHTML = widgetOrder
    .map((w) => {
      const r = result.readiness[w];
      const items = r.checks
        .map(
          (c) =>
            `<li>${c.passed ? '&#10003;' : '&#10007;'} <strong>${escapeHtml(c.label)}</strong>${c.required ? ' (required)' : ''}: ${escapeHtml(c.detail)}</li>`,
        )
        .join('');
      return `
        <div class="widget-block">
          <h3>
            <span>${escapeHtml(r.packageName)}</span>
            <span class="badge badge-${r.status.toLowerCase()}">${r.status} (${r.score}%)</span>
          </h3>
          <p class="scorecard-sub">${escapeHtml(r.summary)}</p>
          <ul class="check-list">${items}</ul>
        </div>
      `;
    })
    .join('');
}

function renderLivePreview(rawText: string): void {
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    livePreviewContainer.innerHTML = `<p class="scorecard-sub">Fix JSON syntax errors to render the live preview.</p>`;
    return;
  }

  // Extract display fields matching @micropasts/linked-art-viewer conventions
  const identifiedBy = Array.isArray(doc['identified_by']) ? doc['identified_by'] : [];
  const names = identifiedBy.filter(
    (n): n is Record<string, unknown> =>
      typeof n === 'object' && n !== null && (n as Record<string, unknown>)['type'] === 'Name',
  );
  const primaryName =
    names.find((n) =>
      Array.isArray(n['classified_as']) &&
      n['classified_as'].some(
        (c) => typeof c === 'object' && c !== null && String((c as Record<string, unknown>)['id']).includes('300404670'),
      ),
    )?.['content'] ??
    names[0]?.['content'] ??
    doc['_label'] ??
    'Untitled Object';

  const chips = (Array.isArray(doc['classified_as']) ? doc['classified_as'] : [])
    .map((c) => (typeof c === 'object' && c !== null ? String((c as Record<string, unknown>)['_label'] ?? (c as Record<string, unknown>)['id'] ?? '') : ''))
    .filter(Boolean);

  const materials = (Array.isArray(doc['made_of']) ? doc['made_of'] : [])
    .map((m) => (typeof m === 'object' && m !== null ? String((m as Record<string, unknown>)['_label'] ?? '') : ''))
    .filter(Boolean);

  const dims = (Array.isArray(doc['dimension']) ? doc['dimension'] : [])
    .map((d) => {
      if (typeof d !== 'object' || d === null) return '';
      const obj = d as Record<string, unknown>;
      const unit = typeof obj['unit'] === 'object' && obj['unit'] !== null ? String((obj['unit'] as Record<string, unknown>)['_label'] ?? '') : '';
      return `${String(obj['value'] ?? '')} ${unit}`.trim();
    })
    .filter(Boolean);

  // Extract first image access_point if available
  let imageUrl = '';
  const reps = Array.isArray(doc['representation']) ? doc['representation'] : [];
  for (const rep of reps) {
    if (typeof rep !== 'object' || rep === null) continue;
    const shownBy = Array.isArray((rep as Record<string, unknown>)['digitally_shown_by'])
      ? ((rep as Record<string, unknown>)['digitally_shown_by'] as unknown[])
      : [];
    for (const dig of shownBy) {
      if (typeof dig !== 'object' || dig === null) continue;
      const aps = Array.isArray((dig as Record<string, unknown>)['access_point'])
        ? ((dig as Record<string, unknown>)['access_point'] as unknown[])
        : [];
      for (const ap of aps) {
        if (typeof ap === 'object' && ap !== null && typeof (ap as Record<string, unknown>)['id'] === 'string') {
          imageUrl = String((ap as Record<string, unknown>)['id']);
          break;
        }
      }
    }
  }

  livePreviewContainer.innerHTML = `
    <div class="preview-card">
      ${imageUrl ? `<img class="preview-img" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(String(primaryName))}" loading="lazy" />` : ''}
      <h3 style="margin:0 0 0.25rem;">${escapeHtml(String(primaryName))}</h3>
      <div class="scorecard-sub">${escapeHtml(String(doc['type'] ?? 'Unknown Type'))} &middot; ${escapeHtml(String(doc['id'] ?? 'No URI'))}</div>
      <div class="preview-chips">
        ${chips.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join('')}
      </div>
      <dl class="preview-meta">
        <dt>Materials</dt>
        <dd>${materials.length > 0 ? escapeHtml(materials.join(', ')) : '—'}</dd>
        <dt>Dimensions</dt>
        <dd>${dims.length > 0 ? escapeHtml(dims.join(' × ')) : '—'}</dd>
      </dl>
    </div>
  `;
}

function runValidation(): void {
  const raw = jsonInput.value;
  currentResult = validateLinkedArt(raw);
  renderScorecards(currentResult);
  renderIssues(currentResult);
  renderReadinessDetails(currentResult);
  renderLivePreview(raw);
}

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function generateMarkdownReport(result: ValidationResult): string {
  const lines = [
    `# Linked Art Validation Report`,
    '',
    `- **Entity ID:** ${result.metadata.id ?? 'N/A'}`,
    `- **Type:** ${result.metadata.type ?? 'N/A'}`,
    `- **Conformance:** ${result.conformance} (${result.summary.errors} errors, ${result.summary.warnings} warnings, ${result.summary.infos} info)`,
    '',
    `## @micropasts Widget Readiness`,
    '',
    '| Widget | Status | Score | Summary |',
    '| --- | --- | --- | --- |',
  ];

  const widgetOrder: WidgetId[] = ['viewer', 'timeline', 'geotrail', 'analytics'];
  for (const w of widgetOrder) {
    const r = result.readiness[w];
    lines.push(`| \`${r.packageName}\` | **${r.status}** | ${r.score}% | ${r.summary} |`);
  }

  lines.push('', `## Issues (${result.issues.length})`, '');
  if (result.issues.length === 0) {
    lines.push('No issues found.');
  } else {
    for (const issue of result.issues) {
      const loc = issue.location ? ` (Line ${issue.location.line}, Col ${issue.location.column})` : '';
      lines.push(`- **[${issue.severity.toUpperCase()}] \`${issue.ruleId}\`** at \`${issue.path}\`${loc}: ${issue.message}`);
      lines.push(`  - *Why:* ${issue.explanation}`);
      if (issue.fix) lines.push(`  - *Fix:* \`${issue.fix}\``);
    }
  }
  return lines.join('\n');
}

// Event listeners
presetSelect.addEventListener('change', () => {
  const key = presetSelect.value;
  if (PRESETS[key]) {
    jsonInput.value = PRESETS[key];
    highlightPreview.hidden = true;
    hideBanner();
    runValidation();
  }
});

validateBtn.addEventListener('click', runValidation);

formatJsonBtn.addEventListener('click', () => {
  try {
    const parsed = JSON.parse(jsonInput.value) as unknown;
    jsonInput.value = JSON.stringify(parsed, null, 2);
    runValidation();
  } catch {
    showBanner('Cannot format invalid JSON. Fix syntax errors first.');
  }
});

filterSeverity.addEventListener('change', () => {
  if (currentResult) renderIssues(currentResult);
});
filterCategory.addEventListener('change', () => {
  if (currentResult) renderIssues(currentResult);
});

async function fetchAndValidateUrl(url: string): Promise<void> {
  const trimmed = url.trim();
  if (!trimmed) return;
  remoteUriInput.value = trimmed;
  showBanner(`Fetching ${trimmed}...`);
  try {
    const res = await fetch(trimmed, { headers: { Accept: 'application/ld+json, application/json' } });
    if (!res.ok) {
      showBanner(`HTTP ${res.status} ${res.statusText} while fetching ${trimmed}.`);
      return;
    }
    const text = await res.text();
    try {
      jsonInput.value = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      jsonInput.value = text;
    }
    hideBanner();
    runValidation();
  } catch (err) {
    showBanner(
      `Could not fetch URI (${err instanceof Error ? err.message : String(err)}). Many museum endpoints restrict browser CORS; try downloading the JSON-LD file or using the CLI.`,
    );
  }
}

fetchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = remoteUriInput.value.trim();
  if (!url) return;
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.delete('preset');
  nextUrl.searchParams.delete('json');
  nextUrl.searchParams.set('url', url);
  window.history.replaceState(null, '', nextUrl.toString());
  await fetchAndValidateUrl(url);
});

batchUpload.addEventListener('change', async () => {
  const files = Array.from(batchUpload.files ?? []);
  if (files.length === 0) return;

  const rows: string[] = [];
  for (const file of files) {
    const text = await file.text();
    const res = validateLinkedArt(text);
    rows.push(`
      <tr>
        <td>${escapeHtml(file.name)}</td>
        <td><span class="badge badge-${res.conformance.toLowerCase()}">${res.conformance}</span></td>
        <td>${res.summary.errors} / ${res.summary.warnings}</td>
        <td>${res.readiness.viewer.status}</td>
        <td>${res.readiness.timeline.status}</td>
        <td>${res.readiness.geotrail.status}</td>
        <td>${res.readiness.analytics.status}</td>
      </tr>
    `);
  }

  batchTableWrap.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>File</th>
          <th>Core</th>
          <th>Err / Warn</th>
          <th>Viewer</th>
          <th>Timeline</th>
          <th>GeoTrail</th>
          <th>Analytics</th>
        </tr>
      </thead>
      <tbody>${rows.join('')}</tbody>
    </table>
  `;
  batchPanel.hidden = false;

  // Load first file into editor
  const firstFile = files[0];
  if (firstFile) {
    jsonInput.value = await firstFile.text();
    runValidation();
  }
});

closeBatchBtn.addEventListener('click', () => {
  batchPanel.hidden = true;
});

exportMdBtn.addEventListener('click', () => {
  if (!currentResult) return;
  downloadFile('linked-art-audit.md', generateMarkdownReport(currentResult), 'text/markdown');
});

exportJsonBtn.addEventListener('click', () => {
  if (!currentResult) return;
  downloadFile('linked-art-audit.json', JSON.stringify(currentResult, null, 2), 'application/json');
});

shareLinkBtn.addEventListener('click', async () => {
  const raw = jsonInput.value.trim();
  if (!raw) return;
  try {
    // Minify valid JSON before compressing for shortest possible hash
    let payload = raw;
    try {
      payload = JSON.stringify(JSON.parse(raw));
    } catch {
      // keep raw text if invalid JSON
    }
    const encoded = await compressToBase64Url(payload);
    const shareUrl = new URL(window.location.href);
    shareUrl.search = '';
    shareUrl.hash = `z=${encoded}`;
    window.history.replaceState(null, '', shareUrl.toString());
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl.toString());
      showBanner(`Copied compressed share link (${shareUrl.toString().length} chars) to clipboard.`);
    } else {
      showBanner(`Updated URL hash with compressed payload (${shareUrl.toString().length} chars).`);
    }
  } catch (err) {
    showBanner(`Could not create share link: ${err instanceof Error ? err.message : String(err)}`);
  }
});

themeToggle.addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
});

// Accessible WAI-ARIA tab switching
const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
const tabPanels = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('aria-controls');
    tabButtons.forEach((b) => {
      const selected = b === btn;
      b.setAttribute('aria-selected', String(selected));
      b.classList.toggle('active', selected);
    });
    tabPanels.forEach((p) => {
      p.hidden = p.id !== targetId;
    });
  });
});

async function loadFromCompressedHash(): Promise<boolean> {
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash) return false;

  const hashParams = new URLSearchParams(rawHash);
  const encoded = hashParams.get('z') ?? (rawHash.startsWith('z=') ? rawHash.slice(2) : null);
  if (!encoded || !encoded.trim()) return false;

  try {
    const text = await decompressFromBase64Url(encoded);
    try {
      jsonInput.value = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      jsonInput.value = text;
    }
    jsonInput.dispatchEvent(new Event('input', { bubbles: true }));
    showBanner('Loaded and validated Linked Art JSON-LD from compressed URL hash.');
    runValidation();
    return true;
  } catch (err) {
    showBanner(`Could not decode compressed #z= URL hash: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

window.addEventListener('hashchange', () => {
  void loadFromCompressedHash();
});

// Initialize from #z=, ?json=, ?url= / ?uri=, or ?preset= (default: Getty preset)
async function initWorkbench(): Promise<void> {
  if (await loadFromCompressedHash()) return;

  const initialParams = new URLSearchParams(window.location.search);
  const inlineJsonParam = initialParams.get('json');
  const remoteUrlParam = initialParams.get('url') ?? initialParams.get('uri');
  const requestedPreset = initialParams.get('preset');

  if (inlineJsonParam !== null && inlineJsonParam.trim() !== '') {
    try {
      jsonInput.value = JSON.stringify(JSON.parse(inlineJsonParam), null, 2);
    } catch {
      jsonInput.value = inlineJsonParam;
    }
    runValidation();
  } else if (remoteUrlParam !== null && remoteUrlParam.trim() !== '') {
    await fetchAndValidateUrl(remoteUrlParam);
  } else {
    const activePreset = requestedPreset && PRESETS[requestedPreset] ? requestedPreset : 'getty';
    presetSelect.value = activePreset;
    jsonInput.value = PRESETS[activePreset] ?? '{}';
    runValidation();
  }
}

void initWorkbench();
