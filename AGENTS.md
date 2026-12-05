# AGENTS.md

给接手本项目的 AI Agent（或人类开发者）的上下文说明。目标是让你在不读完全部源码的情况下，快速定位改动点并安全地二次开发。

## 1. 项目是什么

一个 VS Code / Trae 扩展：读取扩展市场里的英文插件描述，调用用户自己配置的 OpenAI 兼容接口翻译成中英对照，在编辑器右侧标签页展示。

- 扩展 ID：`NEWGETER.trae-ext-desc-translator`
- 入口：编辑器右上角地球按钮、命令面板、扩展右键菜单、剪贴板
- 不采集数据，API Key 存在 VS Code SecretStorage

## 2. 技术栈

- TypeScript + esbuild 打包成 CommonJS，入口 `src/extension.ts`，产物 `dist/extension.js`
- 运行时仅依赖 `marked`（渲染 Markdown）
- 目标引擎 `vscode ^1.90.0`，Node 18+
- 打包工具 `@vscode/vsce`，发布目标 Open VSX

## 3. 目录与职责

| 路径 | 作用 |
|---|---|
| `src/extension.ts` | 激活入口、命令注册、主流程编排、缓存、设置读写 |
| `src/marketplace.ts` | 解析扩展 ID / 链接；查 VS Code Marketplace，失败回退 Open VSX |
| `src/translator.ts` | Markdown 分块、代码/URL 占位保护、模型降级、调用 OpenAI 兼容接口 |
| `src/render.ts` | 把翻译结果渲染成中英对照 HTML |
| `src/webview.ts` | 输入面板与结果页的 HTML、CSS、内联脚本（含 CSP nonce） |
| `src/types.ts` | 共享类型 |
| `src/http.ts` | 带超时的 fetch 与错误信息工具 |
| `media/icon.svg` | 编辑器按钮图标 |
| `package.json` | 贡献点、命令、菜单、配置项、发布元数据 |

## 4. 运行时数据流

```mermaid
flowchart LR
    A[地球按钮/命令/右键] --> B[解析扩展 ID]
    B --> C{缓存命中?}
    C -->|是| D[渲染结果页]
    C -->|否| E[Marketplace API]
    E -->|失败| F[Open VSX API]
    E --> G[英文元数据 + README]
    F --> G
    G --> H[按 Markdown 块拆分]
    H --> I[占位保护代码/URL]
    I --> J[按模型优先级调用 chat/completions]
    J -->|失败且非 401| K[切换下一个模型]
    J --> L[还原占位符]
    K --> J
    L --> M[写缓存]
    M --> D
```

## 5. 核心流程要点

### 扩展激活

`activate()` 只注册 5 个命令，没有常驻视图。`activationEvents` 与 `package.json` 中的命令必须保持一致，新增命令时要同步补上。

### 扩展 ID 解析

`parseExtensionId()` 支持三种输入：`publisher.name`、Marketplace 链接里的 `itemName`、Open VSX 链接 `open-vsx.org/extension/{publisher}/{name}`。扩展右键菜单参数由 `extractIdFromArg()` 容错提取。

### 数据获取

- Marketplace：`POST https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery`，`flags: 914` 获取详情，README 来自 `Content.Details`。
- Open VSX：`GET https://open-vsx.org/api/{publisher}/{name}/latest`，README 取 `files.readme`。
- Marketplace 抛错后才回退 Open VSX，两者都失败会把两边的错误一起抛出。

### 翻译

- `splitBlocks()` 按空行和代码围栏切块；`groupBlocks()` 把相邻小块合并到约 1200 字符，减少请求数。
- 代码块不翻译，原样展示。
- `protectInline()` 把行内代码和 URL 替换成 `[[KEEP_n]]`，翻译后 `restoreInline()` 还原。
- `TranslationRunner` 维护模型游标：HTTP 非 401 错误或网络错误时切下一个模型；401 直接失败（Key 无效，换模型没意义）。
- 模型名以 `qwen-mt` 开头时走专用请求体（`translation_options`），其余走 system + user 的 chat 请求。
- `buildChatUrl()` 兼容 Base URL 是否已包含 `/chat/completions`。
- 单块文本超过 6000 字符会被截断后再发送。

### 缓存

缓存在 `context.globalState`，key 为 `cache:v2:{扩展ID}:{模型列表哈希}`，TTL 7 天。存在失败块时不写缓存。修改翻译逻辑或提示词后，如需强制失效旧缓存，升级 key 前缀（如 `cache:v3:`）。

### 配置

| key | 说明 |
|---|---|
| `pluginDescTranslator.apiBaseUrl` | OpenAI 兼容接口地址 |
| `pluginDescTranslator.models` | 模型优先级数组 |
| `pluginDescTranslator.targetLanguage` | 目标语言 |
| `pluginDescTranslator.maxBlocks` | 单次最多翻译块数 |

API Key 读取顺序：SecretStorage → 环境变量 `DASHSCOPE_API_KEY` → 弹窗输入。

## 6. 常见二次开发任务

| 想做的事 | 改哪里 |
|---|---|
| 换翻译服务（OpenAI、DeepSeek、Kimi、本地 Ollama） | 改配置默认值即可；请求结构不同则改 `translator.ts` 的 `callChat()` |
| 支持本地 Ollama | 默认 `apiBaseUrl` 设为 `http://localhost:11434/v1`，模型名改为本地模型；Ollama 通常忽略 Authorization |
| 增加目标语言 | 改 `targetLanguage` 默认值；`mapTargetLanguage()` 补映射 |
| 调整中英对照样式 | `render.ts` 的结构与 `webview.ts` 的 `SHARED_CSS` |
| 增加数据源（如 Trae AI 插件市场） | 在 `marketplace.ts` 加查询函数，并在 `fetchExtension()` 里排优先级 |
| 支持更多输入方式 | `parseExtensionId()` 增加正则；`extension.ts` 增加命令并同步 `package.json` |
| 改成侧边栏常驻视图 | 在 `package.json` 增加 `viewsContainers`/`views`，新写 WebviewViewProvider；现有面板逻辑可复用 |
| 提升长文档翻译质量 | 调整 `groupBlocks()` 的合并阈值、`maxBlocks` 默认值，或改为并发请求 |

## 7. 构建、调试、发布

```bash
npm install
npm run compile        # esbuild 打包到 dist/extension.js
npm run package        # 生成 vsix
```

本地调试：在 VS Code 中按 F5 启动扩展宿主，或用 Trae 的“从 VSIX 安装”验证。

一键发布（GitHub 仓库、Release、Open VSX）：

```powershell
.\scripts\publish.cmd
```

脚本会依次编译打包、创建或复用 GitHub 仓库、推送源码、创建 Release 并上传 vsix、发布到 Open VSX。GitHub PAT 与 Open VSX Token 在运行时输入，不落盘、不写入仓库。

手动发布到 Open VSX：

```bash
npx ovsx create-namespace NEWGETER      # 首次
npx ovsx publish trae-ext-desc-translator-0.1.0.vsix -p $env:OVSX_PAT
```

Token 从 open-vsx.org 的 Settings → Access Tokens 创建，只放环境变量，不要写进仓库。

## 8. 约束与坑

- `package.json` 的 `publisher` 必须与 Open VSX namespace 一致，否则发布失败。
- 新增命令要同时更新 `activationEvents` 和 `contributes.commands`，否则命令面板找不到或扩展不激活。
- Webview 有 CSP nonce，新增脚本/样式必须带 nonce，外部资源只允许 `https:` 图片。
- `.vscodeignore` 已排除 `src/`、`node_modules/`、源码映射；新增开发文件时记得同步排除，避免包体膨胀。
- `media/icon.svg` 是编辑器按钮图标；市场列表图标需要 128×128 PNG，若要在市场展示图标，新增 `icon` 字段并放 PNG。
- 修改请求体或提示词后，考虑升级缓存 key 前缀，避免用户看到旧结果。
- `extension/context` 右键菜单在部分 Trae 版本可能拿不到扩展 ID，`extractIdFromArg()` 已做多字段兜底；仍失败时走剪贴板。
- 不要把任何真实 API Key、账号信息、本机绝对路径写进代码或文档。

## 9. 给 AI Agent 的起始提示词

```text
你在维护一个 VS Code/Trae 扩展 trae-ext-desc-translator。
先读 AGENTS.md 和 package.json，再按需读 src/ 下对应文件。
约束：
1. 不引入新依赖，除非必要；
2. 修改后运行 npm run compile 验证；
3. 新增命令时同步 activationEvents 和 contributes.commands；
4. 不写入任何密钥或本机路径；
5. 保持中英对照输出和代码块原样展示。
任务：<在这里写你的需求>
```
