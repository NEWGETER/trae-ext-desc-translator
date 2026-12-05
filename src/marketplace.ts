import { ExtensionMeta } from './types';
import { errorMessage, fetchWithTimeout } from './http';

const MARKETPLACE_ENDPOINT =
  'https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery';
const OPEN_VSX_API = 'https://open-vsx.org/api';

export function parseExtensionId(input: string): string | undefined {
  if (!input) {
    return undefined;
  }
  const text = input.trim();
  const itemName = text.match(/[?&]itemName=([^&#]+)/i);
  if (itemName) {
    return decodeURIComponent(itemName[1]);
  }
  const openVsx = text.match(/open-vsx\.org\/extension\/([^/?#]+)\/([^/?#]+)/i);
  if (openVsx) {
    return `${openVsx[1]}.${openVsx[2]}`;
  }
  if (/^[a-zA-Z0-9][\w-]*\.[a-zA-Z0-9][\w-]*$/.test(text)) {
    return text;
  }
  return undefined;
}

export async function fetchExtension(id: string): Promise<ExtensionMeta> {
  const normalized = parseExtensionId(id) ?? id.trim();
  const [publisher, name] = normalized.split('.');
  if (!publisher || !name) {
    throw new Error('扩展 ID 格式应为 publisher.name，例如 ms-python.python');
  }

  let marketplaceError: unknown;
  try {
    return await queryMarketplace(normalized);
  } catch (error) {
    marketplaceError = error;
  }

  try {
    return await queryOpenVsx(normalized);
  } catch (openVsxError) {
    throw new Error(
      `未能获取 ${normalized} 的描述。Marketplace：${errorMessage(marketplaceError)}；Open VSX：${errorMessage(openVsxError)}`
    );
  }
}

async function queryMarketplace(id: string): Promise<ExtensionMeta> {
  const [publisher, name] = id.split('.');
  const body = {
    filters: [
      {
        criteria: [{ filterType: 7, value: id }],
        pageNumber: 1,
        pageSize: 1,
        sortBy: 0,
        sortOrder: 0
      }
    ],
    assetTypes: [],
    flags: 914
  };

  const response = await fetchWithTimeout(
    MARKETPLACE_ENDPOINT,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json;api-version=7.2-preview.1',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    },
    20000
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data: any = await response.json();
  const extension = data?.results?.[0]?.extensions?.[0];
  if (!extension) {
    throw new Error(`未找到扩展 ${id}`);
  }

  const version = extension.versions?.[0] ?? {};
  const files: any[] = version.files ?? [];
  const details = files.find(
    (file) => file.assetType === 'Microsoft.VisualStudio.Services.Content.Details'
  );
  const icon = files.find(
    (file) => file.assetType === 'Microsoft.VisualStudio.Services.Icons.Default'
  );
  const installStat = (extension.statistics ?? []).find(
    (stat: any) => stat.statisticName === 'install'
  );

  const readme = details?.source ? await fetchText(details.source) : '';

  return {
    id: `${extension.publisher?.publisherName ?? publisher}.${extension.extensionName ?? name}`,
    displayName: extension.displayName ?? name,
    publisher: extension.publisher?.publisherName ?? publisher,
    version: version.version ?? '',
    shortDescription: extension.shortDescription ?? '',
    readme: readme || extension.shortDescription || '',
    iconUrl: icon?.source,
    installs: typeof installStat?.value === 'number' ? installStat.value : undefined,
    source: 'marketplace'
  };
}

async function queryOpenVsx(id: string): Promise<ExtensionMeta> {
  const [publisher, name] = id.split('.');
  const response = await fetchWithTimeout(
    `${OPEN_VSX_API}/${encodeURIComponent(publisher)}/${encodeURIComponent(name)}/latest`,
    { headers: { Accept: 'application/json' } },
    20000
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data: any = await response.json();
  const readme = data?.files?.readme ? await fetchText(data.files.readme) : '';

  return {
    id: `${data.namespace ?? publisher}.${data.name ?? name}`,
    displayName: data.displayName ?? data.name ?? name,
    publisher: data.namespace ?? publisher,
    version: data.version ?? '',
    shortDescription: data.description ?? '',
    readme: readme || data.description || '',
    iconUrl: data?.files?.icon,
    source: 'openvsx'
  };
}

async function fetchText(url: string): Promise<string> {
  const response = await fetchWithTimeout(
    url,
    { headers: { 'User-Agent': 'trae-ext-desc-translator/0.0.1' } },
    30000
  );
  if (!response.ok) {
    return '';
  }
  return response.text();
}
