export type ExtensionSource = 'marketplace' | 'openvsx';

export interface ExtensionMeta {
  id: string;
  displayName: string;
  publisher: string;
  version: string;
  shortDescription: string;
  readme: string;
  iconUrl?: string;
  installs?: number;
  source: ExtensionSource;
}

export interface Block {
  type: 'markdown' | 'code';
  en: string;
  zh?: string;
  model?: string;
}

export interface TranslatedResult {
  meta: ExtensionMeta;
  shortDescriptionZh: string;
  blocks: Block[];
  truncated: boolean;
  usedModels: string[];
}

export interface TranslatorConfig {
  baseUrl: string;
  models: string[];
  apiKey: string;
  targetLanguage: string;
  maxBlocks: number;
}

export interface CachedResult {
  ts: number;
  result: TranslatedResult;
}
