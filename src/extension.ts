import * as vscode from 'vscode';
import { fetchExtension, parseExtensionId } from './marketplace';
import { translateBlocks, TranslationRunner } from './translator';
import { renderResult } from './render';
import { getProgressHtml, getResultHtml, getWebviewHtml } from './webview';
import { CachedResult, TranslatedResult, TranslatorConfig } from './types';
import { errorMessage } from './http';

const SECRET_KEY = 'pluginDescTranslator.apiKey';
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const DASHSCOPE_BASE_URL =
  'https://dashscope.aliyuncs.com/compatible-mode/v1';
const DEFAULT_MODELS = [
  'glm-5.4',
  'qwen4-max',
  'kimi-k3.1-pro',
  'deepseek-v4.1-flash',
  'qwen-mt-lite'
];

class TranslatorController {
  private panel?: vscode.WebviewPanel;
  private resultPanel?: vscode.WebviewPanel;
  private resultReady?: () => void;
  private busy = false;

  constructor(private readonly context: vscode.ExtensionContext) {}

  async openPanel(prefill?: string, showSettings = false): Promise<void> {
    if (!this.panel) {
      const panel = vscode.window.createWebviewPanel(
        'pluginDescTranslator.panel',
        '插件描述翻译',
        vscode.ViewColumn.Beside,
        { enableScripts: true, retainContextWhenHidden: true }
      );
      panel.webview.html = getWebviewHtml(panel.webview);
      panel.webview.onDidReceiveMessage((message) => {
        void this.onMessage(message);
      });
      panel.onDidDispose(() => {
        if (this.panel === panel) {
          this.panel = undefined;
        }
      });
      this.panel = panel;
    } else {
      this.panel.reveal(vscode.ViewColumn.Beside, true);
    }

    await this.sendInit();
    if (prefill) {
      this.post({ type: 'prefill', input: prefill });
    }
    if (showSettings) {
      this.post({ type: 'showSettings' });
    }
  }

  async translateCurrent(): Promise<void> {
    const text = await vscode.env.clipboard.readText();
    const id = parseExtensionId(text);
    if (id) {
      await this.startTranslation(id);
      return;
    }
    await this.openPanel();
  }

  async translateFromArg(arg?: unknown): Promise<void> {
    const fromArg = extractIdFromArg(arg);
    if (fromArg) {
      await this.startTranslation(fromArg);
      return;
    }

    const text = await vscode.env.clipboard.readText();
    const fromClipboard = parseExtensionId(text);
    if (fromClipboard) {
      await this.startTranslation(fromClipboard);
      return;
    }

    await this.openPanel();
  }

  async translateFromClipboard(): Promise<void> {
    await this.translateCurrent();
  }

  async setApiKey(): Promise<void> {
    await this.openPanel(undefined, true);
  }

  private async startTranslation(id: string): Promise<void> {
    await this.translate(id);
  }

  private async translate(input: string): Promise<void> {
    const id = parseExtensionId(input) ?? input.trim();
    if (this.busy) {
      this.resultPanel?.reveal(vscode.ViewColumn.Beside, true);
      return;
    }

    this.busy = true;
    this.post({ type: 'loading', id });
    const statusBar = vscode.window.setStatusBarMessage(`正在翻译 ${id}…`);

    try {
      await this.showProgress(id);
      const settings = this.readSettings();
      const cacheKey = `cache:v2:${id.toLowerCase()}:${hashString(
        settings.models.join('|')
      )}`;
      const cached = this.context.globalState.get<CachedResult>(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL) {
        this.showResult(cached.result);
        return;
      }

      const meta = await fetchExtension(id);
      const config = { ...settings, apiKey: await this.ensureApiKey() };
      const metaRunner = new TranslationRunner(config);
      let shortDescriptionZh = '';
      let runner = metaRunner;
      try {
        shortDescriptionZh = (await metaRunner.translate(meta.shortDescription))
          .text;
      } catch {
        shortDescriptionZh = '';
        runner = new TranslationRunner(config);
      }
      const { blocks, truncated } = await translateBlocks(
        meta.readme || meta.shortDescription,
        runner,
        config.maxBlocks,
        (done, total, model) => {
          this.post({ type: 'progress', done, total, model });
          this.postResult({ type: 'progress', done, total, model });
        }
      );
      const result: TranslatedResult = {
        meta,
        shortDescriptionZh,
        blocks,
        truncated,
        usedModels: [...runner.usedModels]
      };
      const hasFailure = blocks.some((block) =>
        block.zh?.startsWith('⚠ 翻译失败')
      );
      if (!hasFailure) {
        await this.context.globalState.update(cacheKey, {
          ts: Date.now(),
          result
        });
      }
      this.showResult(result);
    } catch (error) {
      const message = errorMessage(error);
      this.notifyError(message);
      this.postResult({ type: 'error', message });
    } finally {
      statusBar.dispose();
      this.busy = false;
    }
  }

  private ensureResultPanel(title: string): vscode.WebviewPanel {
    if (!this.resultPanel) {
      const panel = vscode.window.createWebviewPanel(
        'pluginDescTranslator.result',
        title,
        vscode.ViewColumn.Beside,
        { enableScripts: true, retainContextWhenHidden: true }
      );
      panel.webview.onDidReceiveMessage((message) => {
        if (message?.type === 'ready') {
          this.resultReady?.();
          this.resultReady = undefined;
          return;
        }
        if (
          message?.type === 'openLink' &&
          typeof message.url === 'string' &&
          /^https?:\/\//i.test(message.url)
        ) {
          void vscode.env.openExternal(vscode.Uri.parse(message.url));
          return;
        }
        if (message?.type === 'settings') {
          void this.openPanel(undefined, true);
          return;
        }
        if (message?.type === 'translateClipboard') {
          void this.translateCurrent();
        }
      });
      panel.onDidDispose(() => {
        if (this.resultPanel === panel) {
          this.resultPanel = undefined;
        }
      });
      this.resultPanel = panel;
    }

    this.resultPanel.title = title;
    return this.resultPanel;
  }

  private postResult(message: unknown): void {
    void this.resultPanel?.webview.postMessage(message);
  }

  private async showProgress(id: string): Promise<void> {
    const panel = this.ensureResultPanel(`翻译：${id}`);
    const ready = new Promise<void>((resolve) => {
      this.resultReady = () => resolve();
    });
    panel.webview.html = getProgressHtml(panel.webview, id);
    panel.reveal(vscode.ViewColumn.Beside, true);
    await Promise.race([
      ready,
      new Promise<void>((resolve) => setTimeout(resolve, 600))
    ]);
    this.resultReady = undefined;
  }

  private showResult(result: TranslatedResult): void {
    const panel = this.ensureResultPanel(
      `翻译：${result.meta.displayName || result.meta.id}`
    );
    panel.webview.html = getResultHtml(panel.webview, renderResult(result));
    panel.reveal(vscode.ViewColumn.Beside, true);
    this.post({ type: 'done' });
  }

  private notifyError(message: string): void {
    if (this.panel) {
      this.post({ type: 'error', message });
    } else {
      void vscode.window.showErrorMessage(message);
    }
  }

  private readSettings(): Omit<TranslatorConfig, 'apiKey'> {
    const config = vscode.workspace.getConfiguration('pluginDescTranslator');
    const models = (
      config.get<string[]>('models', DEFAULT_MODELS) ?? DEFAULT_MODELS
    )
      .map((item) => item.trim())
      .filter(Boolean);
    const configuredBaseUrl = config
      .inspect<string>('apiBaseUrl')
      ?.globalValue?.trim();

    return {
      baseUrl: configuredBaseUrl || DASHSCOPE_BASE_URL,
      models: models.length ? models : DEFAULT_MODELS,
      targetLanguage: config.get<string>('targetLanguage', '简体中文'),
      maxBlocks: config.get<number>('maxBlocks', 40)
    };
  }

  private async ensureApiKey(): Promise<string> {
    let apiKey =
      (await this.context.secrets.get(SECRET_KEY)) ||
      process.env.DASHSCOPE_API_KEY?.trim();

    if (!apiKey) {
      apiKey = await vscode.window.showInputBox({
        prompt: '输入翻译服务的 API Key（保存在 VS Code 安全存储中）',
        password: true,
        ignoreFocusOut: true
      });
      if (!apiKey) {
        throw new Error('未设置翻译 API Key，无法翻译。');
      }
      await this.context.secrets.store(SECRET_KEY, apiKey);
    }
    return apiKey;
  }

  private async onMessage(message: any): Promise<void> {
    if (!message || typeof message.type !== 'string') {
      return;
    }
    switch (message.type) {
      case 'ready':
        await this.sendInit();
        break;
      case 'translate':
        if (typeof message.input === 'string') {
          await this.translate(message.input);
        }
        break;
      case 'clipboard':
        await this.translateFromClipboard();
        break;
      case 'saveSettings':
        await this.saveSettings(message);
        break;
      case 'settings':
        await this.openPanel(undefined, true);
        break;
      case 'translateClipboard':
        await this.translateCurrent();
        break;
      case 'openLink':
        if (
          typeof message.url === 'string' &&
          /^https?:\/\//i.test(message.url)
        ) {
          await vscode.env.openExternal(vscode.Uri.parse(message.url));
        }
        break;
      default:
        break;
    }
  }

  private async saveSettings(message: any): Promise<void> {
    const config = vscode.workspace.getConfiguration('pluginDescTranslator');
    if (typeof message.baseUrl === 'string' && message.baseUrl.trim()) {
      await config.update(
        'apiBaseUrl',
        message.baseUrl.trim(),
        vscode.ConfigurationTarget.Global
      );
    }
    if (typeof message.models === 'string') {
      const models = message.models
        .split(',')
        .map((item: string) => item.trim())
        .filter(Boolean);
      if (models.length) {
        await config.update(
          'models',
          models,
          vscode.ConfigurationTarget.Global
        );
      }
    }
    if (typeof message.apiKey === 'string' && message.apiKey.trim()) {
      await this.context.secrets.store(SECRET_KEY, message.apiKey.trim());
    }
    this.post({ type: 'saved' });
    await this.sendInit();
  }

  private async sendInit(): Promise<void> {
    if (!this.panel) {
      return;
    }
    const settings = this.readSettings();
    const hasKey = Boolean(
      (await this.context.secrets.get(SECRET_KEY)) ||
        process.env.DASHSCOPE_API_KEY?.trim()
    );
    this.post({
      type: 'init',
      baseUrl: settings.baseUrl,
      models: settings.models.join(', '),
      hasKey
    });
  }

  private post(message: unknown): void {
    void this.panel?.webview.postMessage(message);
  }
}

function hashString(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function extractIdFromArg(arg: unknown): string | undefined {
  if (!arg) {
    return undefined;
  }
  if (typeof arg === 'string') {
    return parseExtensionId(arg);
  }

  const value = arg as Record<string, any>;
  const candidates = [
    value.identifier?.id,
    value.identifier?.value,
    value.extensionId,
    value.id,
    value.extension?.identifier?.id,
    value.extension?.identifier?.value,
    value.extension?.id
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const id = parseExtensionId(candidate);
      if (id) {
        return id;
      }
    }
  }
  return undefined;
}

export function activate(context: vscode.ExtensionContext): void {
  const controller = new TranslatorController(context);

  context.subscriptions.push(
    vscode.commands.registerCommand(
      'pluginDescTranslator.translateCurrent',
      () => controller.translateCurrent()
    ),
    vscode.commands.registerCommand(
      'pluginDescTranslator.openPanel',
      () => controller.openPanel()
    ),
    vscode.commands.registerCommand(
      'pluginDescTranslator.translateExtension',
      (arg?: unknown) => controller.translateFromArg(arg)
    ),
    vscode.commands.registerCommand(
      'pluginDescTranslator.translateFromClipboard',
      () => controller.translateFromClipboard()
    ),
    vscode.commands.registerCommand(
      'pluginDescTranslator.setApiKey',
      () => controller.setApiKey()
    )
  );
}

export function deactivate(): void {
  // no-op
}
