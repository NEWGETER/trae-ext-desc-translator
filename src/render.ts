import { marked } from 'marked';
import { TranslatedResult } from './types';

marked.use({
  gfm: true,
  breaks: false,
  renderer: {
    html: () => ''
  }
});

export function renderResult(result: TranslatedResult): string {
  const { meta, shortDescriptionZh, blocks, truncated } = result;
  const usedModels = result.usedModels?.filter(Boolean) ?? [];
  const parts: string[] = [];

  const icon = meta.iconUrl
    ? `<img class="icon" src="${escapeAttribute(meta.iconUrl)}" alt="" />`
    : '';
  const installs =
    typeof meta.installs === 'number'
      ? ` · ${new Intl.NumberFormat('zh-CN').format(meta.installs)} 次安装`
      : '';
  const sourceLabel =
    meta.source === 'marketplace' ? 'VS Code Marketplace' : 'Open VSX';

  parts.push(
    `<div class="meta">${icon}<div class="meta-text"><div class="title">${escapeHtml(
      meta.displayName
    )}</div><div class="sub">${escapeHtml(meta.publisher)} · v${escapeHtml(
      meta.version
    )}${installs} · ${sourceLabel}</div>${
      usedModels.length
        ? `<div class="models">翻译模型：${usedModels
            .map(escapeHtml)
            .join(' → ')}</div>`
        : ''
    }</div></div>`
  );

  if (meta.shortDescription) {
    parts.push(
      `<div class="block short"><div class="en markdown">${renderMarkdown(
        meta.shortDescription
      )}</div>${
        shortDescriptionZh
          ? `<div class="zh markdown">${renderMarkdown(shortDescriptionZh)}</div>`
          : ''
      }</div>`
    );
  }

  for (const block of blocks) {
    if (block.type === 'code') {
      parts.push(
        `<div class="block code"><pre><code>${escapeHtml(block.en)}</code></pre></div>`
      );
    } else {
      parts.push(
        `<div class="block"><div class="en markdown">${renderMarkdown(
          block.en
        )}</div>${
          block.zh
            ? `<div class="zh markdown">${renderMarkdown(block.zh)}</div>`
            : ''
        }</div>`
      );
    }
  }

  if (truncated) {
    parts.push(
      '<div class="notice">README 较长，仅翻译了前面的部分，其余内容保留英文。</div>'
    );
  }

  return parts.join('\n');
}

function renderMarkdown(source: string): string {
  return marked.parse(source) as string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value);
}
