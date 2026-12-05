import * as vscode from 'vscode';

const SHARED_CSS = `
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 10px 10px 28px;
    font-family: var(--vscode-font-family);
    font-size: 13px;
    line-height: 1.55;
    color: var(--vscode-foreground);
  }
  .toolbar { display: flex; gap: 6px; align-items: center; }
  .toolbar input { flex: 1; min-width: 0; }
  input[type="text"], input[type="password"] {
    padding: 5px 7px;
    color: var(--vscode-input-foreground);
    background: var(--vscode-input-background);
    border: 1px solid var(--vscode-input-border, transparent);
    border-radius: 3px;
    outline: none;
    font: inherit;
  }
  input:focus { border-color: var(--vscode-focusBorder); }
  button {
    padding: 5px 10px;
    color: var(--vscode-button-foreground);
    background: var(--vscode-button-background);
    border: none;
    border-radius: 3px;
    cursor: pointer;
    font: inherit;
    white-space: nowrap;
  }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button.secondary {
    color: var(--vscode-button-secondaryForeground);
    background: var(--vscode-button-secondaryBackground);
  }
  button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
  .row { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
  .settings {
    margin-top: 8px;
    padding: 8px;
    border: 1px solid var(--vscode-widget-border, rgba(128,128,128,.35));
    border-radius: 4px;
  }
  .settings label { display: block; margin-bottom: 7px; font-size: 12px; }
  .settings input { display: block; width: 100%; margin-top: 3px; }
  .hidden { display: none !important; }
  .hint { color: var(--vscode-descriptionForeground); font-size: 12px; margin-top: 4px; }
  .status { min-height: 18px; margin-top: 8px; font-size: 12px; color: var(--vscode-descriptionForeground); }
  .status.error { color: var(--vscode-errorForeground); }
  .result { margin-top: 6px; }
  .meta { display: flex; gap: 10px; align-items: center; padding-bottom: 8px; border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,.25)); }
  .meta .icon { width: 36px; height: 36px; border-radius: 6px; flex: none; }
  .meta .title { font-size: 15px; font-weight: 600; }
  .meta .sub { color: var(--vscode-descriptionForeground); font-size: 11.5px; margin-top: 2px; }
  .meta .models { color: var(--vscode-descriptionForeground); font-size: 11px; margin-top: 3px; opacity: .85; }
  .block { padding: 8px 0; border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,.18)); }
  .block:last-child { border-bottom: none; }
  .block .en { color: var(--vscode-descriptionForeground); }
  .block .zh {
    margin-top: 4px;
    padding-left: 8px;
    border-left: 2px solid var(--vscode-focusBorder);
  }
  .block.code pre {
    margin: 0;
    padding: 8px;
    overflow-x: auto;
    background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12));
    border-radius: 3px;
  }
  .block.code code { font-family: var(--vscode-editor-font-family, monospace); font-size: 12px; }
  .markdown { overflow-wrap: anywhere; }
  .markdown h1, .markdown h2, .markdown h3, .markdown h4 { margin: 8px 0 4px; line-height: 1.3; }
  .markdown h1 { font-size: 1.3em; }
  .markdown h2 { font-size: 1.18em; }
  .markdown h3 { font-size: 1.08em; }
  .markdown p { margin: 4px 0; }
  .markdown ul, .markdown ol { margin: 4px 0; padding-left: 20px; }
  .markdown table { border-collapse: collapse; width: 100%; display: block; overflow-x: auto; }
  .markdown th, .markdown td { border: 1px solid var(--vscode-widget-border, rgba(128,128,128,.35)); padding: 3px 6px; }
  .markdown img { max-width: 100%; }
  .markdown a { color: var(--vscode-textLink-foreground); }
  .markdown code {
    font-family: var(--vscode-editor-font-family, monospace);
    font-size: 0.92em;
    padding: 1px 3px;
    background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12));
    border-radius: 2px;
  }
  .markdown pre { overflow-x: auto; padding: 8px; background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12)); border-radius: 3px; }
  .markdown pre code { padding: 0; background: none; }
  .notice { margin-top: 10px; padding: 6px 8px; font-size: 12px; color: var(--vscode-editorWarning-foreground, #cca700); }
  .toolbar { padding-right: 40px; }
  .corner-button {
    position: fixed; top: 8px; right: 10px; z-index: 20;
    width: 30px; height: 30px; padding: 0;
    display: inline-flex; align-items: center; justify-content: center;
    border-radius: 50%; background: transparent;
    color: var(--vscode-foreground);
  }
  .corner-button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.2)); }
  .corner-menu {
    position: fixed; top: 42px; right: 10px; z-index: 30;
    min-width: 150px; padding: 4px;
    background: var(--vscode-menu-background);
    color: var(--vscode-menu-foreground);
    border: 1px solid var(--vscode-menu-border, rgba(128,128,128,.35));
    border-radius: 4px;
    box-shadow: 0 2px 8px rgba(0,0,0,.25);
  }
  .corner-menu button {
    display: block; width: 100%; padding: 5px 8px;
    text-align: left; background: transparent; color: inherit;
  }
  .corner-menu button:hover {
    background: var(--vscode-menu-selectionBackground);
    color: var(--vscode-menu-selectionForeground);
  }
`;

export function getWebviewHtml(_webview: vscode.Webview): string {
  const nonce = getNonce();
  const csp = [
    "default-src 'none'",
    'img-src https: data:',
    `style-src 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>插件描述翻译</title>
<style nonce="${nonce}">${SHARED_CSS}</style>
</head>
<body>
  <button id="cornerButton" class="corner-button" title="翻译设置（右键更多）">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/></svg>
  </button>
  <div id="cornerMenu" class="corner-menu hidden">
    <button data-action="settings">翻译设置</button>
    <button data-action="clipboard">翻译剪贴板</button>
  </div>
  <div class="toolbar">
    <input id="input" type="text" placeholder="扩展 ID，如 ms-python.python" />
    <button id="translate">翻译</button>
  </div>
  <div class="row">
    <button id="clip" class="secondary">读剪贴板</button>
    <button id="settingsToggle" class="secondary">设置</button>
  </div>
  <div id="settings" class="settings hidden">
    <label>API Base URL
      <input id="baseUrl" type="text" placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1" />
    </label>
    <label>模型优先级（逗号分隔）
      <input id="models" type="text" placeholder="glm-5.4,qwen4-max,kimi-k3.1-pro,deepseek-v4.1-flash,qwen-mt-lite" />
    </label>
    <label>API Key
      <input id="apiKey" type="password" placeholder="留空则不修改" />
    </label>
    <div id="keyStatus" class="hint"></div>
    <div class="row">
      <button id="save">保存设置</button>
    </div>
  </div>
  <div id="status" class="status"></div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const input = document.getElementById('input');
  const translateButton = document.getElementById('translate');
  const clipButton = document.getElementById('clip');
  const settingsToggle = document.getElementById('settingsToggle');
  const settings = document.getElementById('settings');
  const baseUrl = document.getElementById('baseUrl');
  const models = document.getElementById('models');
  const apiKey = document.getElementById('apiKey');
  const keyStatus = document.getElementById('keyStatus');
  const saveButton = document.getElementById('save');
  const status = document.getElementById('status');
  const cornerButton = document.getElementById('cornerButton');
  const cornerMenu = document.getElementById('cornerMenu');

  function closeCornerMenu() {
    cornerMenu.classList.add('hidden');
  }

  function setStatus(text, isError) {
    status.textContent = text || '';
    status.className = 'status' + (isError ? ' error' : '');
  }

  function toggleSettings() {
    settings.classList.toggle('hidden');
  }

  function requestTranslate() {
    const value = input.value.trim();
    if (!value) {
      setStatus('请输入扩展 ID 或 Marketplace 链接', true);
      return;
    }
    setStatus('正在获取扩展信息…');
    vscode.postMessage({ type: 'translate', input: value });
  }

  translateButton.addEventListener('click', requestTranslate);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      requestTranslate();
    }
  });
  clipButton.addEventListener('click', () => {
    setStatus('正在读取剪贴板…');
    vscode.postMessage({ type: 'clipboard' });
  });
  cornerButton.addEventListener('click', () => {
    closeCornerMenu();
    vscode.postMessage({ type: 'settings' });
  });
  cornerButton.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    cornerMenu.classList.toggle('hidden');
  });
  cornerMenu.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    if (!target) {
      return;
    }
    if (target.dataset.action === 'settings') {
      vscode.postMessage({ type: 'settings' });
    } else if (target.dataset.action === 'clipboard') {
      vscode.postMessage({ type: 'translateClipboard' });
    }
    closeCornerMenu();
  });
  document.addEventListener('click', (event) => {
    if (
      !cornerMenu.classList.contains('hidden') &&
      event.target !== cornerButton &&
      !cornerMenu.contains(event.target)
    ) {
      closeCornerMenu();
    }
  });
  settingsToggle.addEventListener('click', toggleSettings);
  saveButton.addEventListener('click', () => {
    vscode.postMessage({
      type: 'saveSettings',
      baseUrl: baseUrl.value.trim(),
      models: models.value.trim(),
      apiKey: apiKey.value
    });
    apiKey.value = '';
  });

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || !message.type) {
      return;
    }
    switch (message.type) {
      case 'init':
        baseUrl.value = message.baseUrl || '';
        models.value = message.models || '';
        keyStatus.textContent = message.hasKey ? 'API Key 已配置' : 'API Key 未配置，翻译时会提示输入';
        break;
      case 'prefill':
        input.value = message.input || '';
        input.focus();
        break;
      case 'showSettings':
        settings.classList.remove('hidden');
        break;
      case 'loading':
        setStatus('正在获取 ' + message.id + ' …');
        break;
      case 'progress':
        setStatus(
          '翻译中 ' + message.done + ' / ' + message.total +
            (message.model ? '（' + message.model + '）' : '')
        );
        break;
      case 'done':
        setStatus('翻译完成，结果已在新标签页打开');
        break;
      case 'error':
        setStatus(message.message || '发生未知错误', true);
        break;
      case 'saved':
        setStatus('设置已保存');
        break;
      default:
        break;
    }
  });

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

export function getResultHtml(
  _webview: vscode.Webview,
  bodyHtml: string
): string {
  const nonce = getNonce();
  const csp = [
    "default-src 'none'",
    'img-src https: data:',
    `style-src 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>插件描述翻译</title>
<style nonce="${nonce}">${SHARED_CSS}
  body { padding: 0; }
  .result-page { max-width: 1100px; margin: 0 auto; padding: 16px 20px 40px; }
</style>
</head>
<body>
  <button id="cornerButton" class="corner-button" title="翻译设置（右键更多）">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/></svg>
  </button>
  <div id="cornerMenu" class="corner-menu hidden">
    <button data-action="settings">翻译设置</button>
    <button data-action="clipboard">翻译剪贴板</button>
  </div>
  <div class="result-page">${bodyHtml}</div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const cornerButton = document.getElementById('cornerButton');
  const cornerMenu = document.getElementById('cornerMenu');

  function closeCornerMenu() {
    cornerMenu.classList.add('hidden');
  }

  cornerButton.addEventListener('click', () => {
    closeCornerMenu();
    vscode.postMessage({ type: 'settings' });
  });
  cornerButton.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    cornerMenu.classList.toggle('hidden');
  });
  cornerMenu.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    if (!target) {
      return;
    }
    if (target.dataset.action === 'settings') {
      vscode.postMessage({ type: 'settings' });
    } else if (target.dataset.action === 'clipboard') {
      vscode.postMessage({ type: 'translateClipboard' });
    }
    closeCornerMenu();
  });
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('a') : null;
    if (target && target.href) {
      event.preventDefault();
      vscode.postMessage({ type: 'openLink', url: target.href });
    }
    if (
      !cornerMenu.classList.contains('hidden') &&
      event.target !== cornerButton &&
      !cornerMenu.contains(event.target)
    ) {
      closeCornerMenu();
    }
  });
</script>
</body>
</html>`;
}

export function getProgressHtml(
  _webview: vscode.Webview,
  id: string
): string {
  const nonce = getNonce();
  const csp = [
    "default-src 'none'",
    'img-src https: data:',
    `style-src 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>正在翻译</title>
<style nonce="${nonce}">${SHARED_CSS}
  body { padding: 0; }
  .progress-page { max-width: 720px; margin: 0 auto; padding: 48px 24px; }
  .progress-card {
    padding: 20px;
    border: 1px solid var(--vscode-widget-border, rgba(128,128,128,.35));
    border-radius: 8px;
    background: var(--vscode-editorWidget-background, transparent);
  }
  .progress-title { font-size: 16px; font-weight: 600; margin-bottom: 6px; }
  .progress-id {
    margin-bottom: 14px;
    font-family: var(--vscode-editor-font-family, monospace);
    font-size: 12px;
    color: var(--vscode-descriptionForeground);
  }
  .progress-status { font-size: 13px; margin-bottom: 12px; }
  .progress-status.error { color: var(--vscode-errorForeground); }
  .progress-track {
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: var(--vscode-progressBar-background, rgba(128,128,128,.25));
    opacity: .5;
  }
  .progress-bar {
    height: 100%;
    width: 0;
    background: var(--vscode-focusBorder, #0e70c0);
    transition: width .2s ease;
  }
</style>
</head>
<body>
  <div class="progress-page">
    <div class="progress-card">
      <div class="progress-title">正在翻译扩展描述</div>
      <div class="progress-id">${escapeHtml(id)}</div>
      <div id="progressStatus" class="progress-status">正在获取扩展信息…</div>
      <div class="progress-track"><div id="progressBar" class="progress-bar"></div></div>
    </div>
  </div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const status = document.getElementById('progressStatus');
  const bar = document.getElementById('progressBar');

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || !message.type) {
      return;
    }
    if (message.type === 'progress') {
      const suffix = message.model ? '（' + message.model + '）' : '';
      status.textContent = '翻译中 ' + message.done + ' / ' + message.total + suffix;
      status.classList.remove('error');
      if (message.total > 0) {
        bar.style.width = Math.round((message.done / message.total) * 100) + '%';
      }
    } else if (message.type === 'error') {
      status.textContent = message.message || '翻译失败';
      status.classList.add('error');
    }
  });

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function getNonce(): string {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let index = 0; index < 32; index += 1) {
    value += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return value;
}
