import gettingStartedMd from '../../guides/getting-started.md?raw';
import apiMd from '../../guides/api.md?raw';
import cliMd from '../../guides/cli.md?raw';
import widgetReadinessMd from '../../guides/widget-readiness.md?raw';
import rulesMd from '../../RULES.md?raw';

const DOCS: Record<string, string> = {
  'getting-started': gettingStartedMd,
  api: apiMd,
  cli: cliMd,
  'widget-readiness': widgetReadinessMd,
  rules: rulesMd,
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderInline(line: string): string {
  return escapeHtml(line)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
}

/**
 * Lightweight zero-dependency Markdown-to-HTML renderer for project docs.
 */
function markdownToHtml(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let inList = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };
  const closeTable = () => {
    if (inTable) {
      out.push('</tbody></table></div>');
      inTable = false;
      tableHeaderDone = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (line.startsWith('```')) {
      closeList();
      closeTable();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre class="docs-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    if (line.trim() === '') {
      closeList();
      closeTable();
      continue;
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      closeList();
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^[-:]+$/.test(c))) {
        tableHeaderDone = true;
        continue;
      }
      if (!inTable) {
        inTable = true;
        tableHeaderDone = false;
        out.push('<div class="table-wrap"><table><thead><tr>');
        out.push(cells.map((c) => `<th>${renderInline(c)}</th>`).join(''));
        out.push('</tr></thead><tbody>');
      } else if (tableHeaderDone) {
        out.push(`<tr>${cells.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`);
      }
      continue;
    }

    closeTable();

    if (line.startsWith('# ')) {
      closeList();
      out.push(`<h1>${renderInline(line.slice(2))}</h1>`);
    } else if (line.startsWith('## ')) {
      closeList();
      out.push(`<h2>${renderInline(line.slice(3))}</h2>`);
    } else if (line.startsWith('### ')) {
      closeList();
      out.push(`<h3>${renderInline(line.slice(4))}</h3>`);
    } else if (line.startsWith('- ')) {
      if (!inList) {
        inList = true;
        out.push('<ul>');
      }
      out.push(`<li>${renderInline(line.slice(2))}</li>`);
    } else {
      closeList();
      out.push(`<p>${renderInline(line)}</p>`);
    }
  }

  closeList();
  closeTable();
  return out.join('\n');
}

const articleEl = document.getElementById('docs-article') as HTMLElement;
const navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.docs-nav-btn'));
const themeToggle = document.getElementById('theme-toggle');

function showDoc(key: string): void {
  const md = DOCS[key] ?? DOCS['getting-started']!;
  articleEl.innerHTML = markdownToHtml(md);
  navButtons.forEach((b) => b.classList.toggle('active', b.dataset['doc'] === key));
}

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset['doc'] ?? 'getting-started';
    history.replaceState(null, '', `?doc=${key}`);
    showDoc(key);
  });
});

themeToggle?.addEventListener('click', () => {
  const root = document.documentElement;
  root.setAttribute('data-theme', root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

const params = new URLSearchParams(window.location.search);
showDoc(params.get('doc') ?? 'getting-started');
