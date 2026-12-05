import { Block, TranslatorConfig } from './types';
import { errorMessage, fetchWithTimeout, truncate } from './http';

const SYSTEM_PROMPT = `你是资深技术文档翻译。把用户提供的英文 Markdown 翻译成{lang}。
要求：
1. 保留 Markdown 结构、标题层级、列表、表格、链接和图片。
2. 代码、命令、配置键、扩展 ID、URL，以及形如 [[KEEP_0]] 的占位符必须原样保留。
3. 不要添加任何解释，不要用代码围栏包裹整段结果。
4. 只输出译文。`;

export class TranslationHttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'TranslationHttpError';
  }
}

export class TranslationRunner {
  private activeIndex = 0;
  private lastError = '';
  readonly usedModels = new Set<string>();

  constructor(private readonly config: TranslatorConfig) {}

  get currentModel(): string {
    return this.config.models[this.activeIndex] ?? '';
  }

  async translate(text: string): Promise<{ text: string; model: string }> {
    if (!this.config.models.length) {
      throw new Error('未配置翻译模型');
    }
    if (this.activeIndex >= this.config.models.length) {
      throw new Error(this.lastError || '所有翻译模型均不可用');
    }

    const errors: string[] = [];
    while (this.activeIndex < this.config.models.length) {
      const model = this.config.models[this.activeIndex];
      try {
        const translated = await translateText(text, model, this.config);
        this.usedModels.add(model);
        return { text: translated, model };
      } catch (error) {
        errors.push(`${model}: ${errorMessage(error)}`);
        if (!shouldSwitchModel(error)) {
          throw new Error(errors[errors.length - 1]);
        }
        this.activeIndex += 1;
      }
    }
    this.lastError = `所有翻译模型均不可用：${errors.join('；')}`;
    throw new Error(this.lastError);
  }
}

export function splitBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let buffer: string[] = [];
  let inCode = false;

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) {
      blocks.push({ type: 'markdown', en: content });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      if (!inCode) {
        flush();
        inCode = true;
        buffer.push(line);
      } else {
        buffer.push(line);
        inCode = false;
        blocks.push({ type: 'code', en: buffer.join('\n') });
        buffer = [];
      }
      continue;
    }
    if (inCode) {
      buffer.push(line);
      continue;
    }
    if (trimmed === '') {
      flush();
      continue;
    }
    buffer.push(line);
  }

  if (buffer.length) {
    blocks.push({ type: inCode ? 'code' : 'markdown', en: buffer.join('\n') });
  }
  return blocks;
}

function groupBlocks(blocks: Block[], maxChars: number): Block[] {
  const grouped: Block[] = [];
  let buffer: string[] = [];
  let length = 0;

  const flush = () => {
    if (buffer.length) {
      grouped.push({ type: 'markdown', en: buffer.join('\n\n') });
      buffer = [];
      length = 0;
    }
  };

  for (const block of blocks) {
    if (block.type === 'code') {
      flush();
      grouped.push(block);
      continue;
    }
    if (length > 0 && length + block.en.length > maxChars) {
      flush();
    }
    buffer.push(block.en);
    length += block.en.length;
  }
  flush();
  return grouped;
}

export async function translateBlocks(
  markdown: string,
  runner: TranslationRunner,
  maxBlocks: number,
  onProgress?: (done: number, total: number, model: string) => void
): Promise<{ blocks: Block[]; truncated: boolean }> {
  const grouped = groupBlocks(splitBlocks(markdown), 1200);
  const limit = Math.max(1, maxBlocks);
  const limited = grouped.slice(0, limit);
  const truncated = grouped.length > limited.length;
  const result: Block[] = [];

  for (let index = 0; index < limited.length; index += 1) {
    const block = limited[index];
    if (block.type === 'code') {
      result.push(block);
    } else {
      try {
        const translated = await runner.translate(block.en);
        result.push({ ...block, zh: translated.text, model: translated.model });
      } catch (error) {
        result.push({ ...block, zh: `⚠ 翻译失败：${errorMessage(error)}` });
      }
    }
    onProgress?.(index + 1, limited.length, runner.currentModel);
  }

  return { blocks: result, truncated };
}

async function translateText(
  text: string,
  model: string,
  config: TranslatorConfig
): Promise<string> {
  const { text: protectedText, tokens } = protectInline(text.slice(0, 6000));
  const translated = await callChat(protectedText, model, config);
  return restoreInline(translated.trim(), tokens);
}

function protectInline(text: string): { text: string; tokens: string[] } {
  const tokens: string[] = [];
  const protectedText = text.replace(
    /`[^`\n]+`|https?:\/\/[^\s)>\]]+/g,
    (match) => `[[KEEP_${tokens.push(match) - 1}]]`
  );
  return { text: protectedText, tokens };
}

function restoreInline(text: string, tokens: string[]): string {
  return text.replace(
    /\[\[KEEP_(\d+)\]\]/g,
    (_match, index: string) => tokens[Number(index)] ?? ''
  );
}

function buildChatUrl(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (base.endsWith('/chat/completions')) {
    return base;
  }
  if (base.includes('/compatible-mode/')) {
    return `${base}/chat/completions`;
  }
  if (base.includes('maas.aliyuncs.com') && !/\/v\d+$/.test(base)) {
    return `${base}/compatible-mode/v1/chat/completions`;
  }
  return `${base}/chat/completions`;
}

async function callChat(
  text: string,
  model: string,
  config: TranslatorConfig
): Promise<string> {
  const url = buildChatUrl(config.baseUrl);

  const body = model.startsWith('qwen-mt')
    ? {
        model,
        messages: [{ role: 'user', content: text }],
        translation_options: {
          source_lang: 'auto',
          target_lang: mapTargetLanguage(config.targetLanguage)
        }
      }
    : {
        model,
        messages: [
          {
            role: 'system',
            content: SYSTEM_PROMPT.replace('{lang}', config.targetLanguage)
          },
          { role: 'user', content: text }
        ]
      };

  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify(body)
    },
    60000
  );

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new TranslationHttpError(
      response.status,
      `HTTP ${response.status}${errorBody ? `：${truncate(errorBody, 200)}` : ''}`
    );
  }

  const data: any = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('翻译接口返回为空');
  }
  return content;
}

function shouldSwitchModel(error: unknown): boolean {
  if (error instanceof TranslationHttpError) {
    return error.status !== 401;
  }
  return true;
}

function mapTargetLanguage(language: string): string {
  const normalized = language.trim().toLowerCase();
  if (normalized.includes('繁体') || normalized === 'zh-tw') {
    return 'zh';
  }
  if (
    normalized.includes('简体') ||
    normalized === 'zh' ||
    normalized === 'zh-cn' ||
    normalized.includes('中文')
  ) {
    return 'zh';
  }
  if (normalized.includes('英') || normalized === 'en') {
    return 'en';
  }
  if (normalized.includes('日') || normalized === 'ja') {
    return 'ja';
  }
  if (normalized.includes('韩') || normalized === 'ko') {
    return 'ko';
  }
  return 'zh';
}
