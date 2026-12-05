# 插件描述翻译

把 Trae / VS Code 扩展市场里的英文插件描述翻译成中英对照，入口常驻编辑器右上角。

## 功能

- 编辑器右上角一个地球按钮：左键优先翻译剪贴板中的扩展，剪贴板没有扩展 ID 时打开输入面板。
- 翻译结果在右侧编辑区新标签页中展示，中英对照，可保留、对比。
- 翻译面板和结果页右上角的地球按钮支持右键菜单：翻译设置 / 翻译剪贴板。
- 在扩展列表/详情页右键“翻译此扩展描述”（依赖 Trae 对 `extension/context` 菜单的支持）。
- 读取剪贴板中的扩展 ID 或 Marketplace 链接。
- 自动获取 VS Code Marketplace 的英文描述和 README，失败时回退 Open VSX。
- 通过任意 OpenAI 兼容接口翻译，按 Markdown 块级展示中英对照。
- 模型按优先级依次尝试，额度用完或请求失败时自动切换到下一个。
- 代码块、行内代码、URL 原样保留。
- 本地缓存 7 天，避免重复调用翻译接口。

## 安装

### 从扩展市场安装

在 Trae 或 VS Code 的扩展面板中搜索 `插件描述翻译` 或扩展 ID `NEWGETER.trae-ext-desc-translator`。插件已发布到 Open VSX。

### 从 VSIX 安装

1. 在 [Releases](https://github.com/NEWGETER/trae-ext-desc-translator/releases) 下载最新的 `trae-ext-desc-translator-x.y.z.vsix`。
2. 在 Trae 左侧点击“扩展”图标。
3. 点击扩展面板右上角 `···` → “从 VSIX 安装”，选择下载的文件。
4. 安装后重载窗口（命令面板执行“开发者: 重新加载窗口”）。

也可以使用命令行安装（把命令中的路径替换为你本机的 Trae 可执行文件路径）：

```powershell
trae --install-extension ".\trae-ext-desc-translator-x.y.z.vsix" --force
```

## 配置

首次翻译时会提示输入 API Key，Key 保存在 VS Code SecretStorage 中，不会写入普通配置文件。

默认配置：

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `pluginDescTranslator.apiBaseUrl` | `https://dashscope.aliyuncs.com/compatible-mode/v1` | 任意 OpenAI 兼容接口地址，按需替换 |
| `pluginDescTranslator.models` | `glm-5.4, qwen4-max, kimi-k3.1-pro, deepseek-v4.1-flash, qwen-mt-lite` | 模型优先级，按所用服务的模型名修改 |
| `pluginDescTranslator.targetLanguage` | `简体中文` | 目标语言 |
| `pluginDescTranslator.maxBlocks` | `40` | 单次最多翻译的 Markdown 块数，超出部分保留英文 |

也可以点击翻译面板中的“设置”，修改 Base URL、模型优先级和 API Key。除了插件设置，还支持通过环境变量 `DASHSCOPE_API_KEY` 提供 Key。

> 如果使用阿里云百炼，需要自行在控制台开通服务并确认所选模型有可用额度；其他 OpenAI 兼容服务同理。

## 使用

- 复制扩展 ID / Marketplace 链接，点击编辑器右上角地球按钮；结果直接在右侧新标签页打开。
- 剪贴板没有扩展 ID 时，点击地球按钮会打开输入面板，输入 `publisher.name` 或链接后点击“翻译”。
- 在翻译面板或结果页右上角的地球按钮上右键，可打开翻译设置或翻译剪贴板。
- 右键扩展 → “翻译此扩展描述”。
- 也可以在命令面板执行“插件描述翻译: 翻译剪贴板中的扩展”。

## 隐私说明

- 插件不收集、不上传统计数据，不包含遥测。
- API Key 只保存在本机 VS Code SecretStorage 或环境变量中。
- 翻译时，插件的公开描述和 README 内容会发送到你自己配置的翻译服务，请自行确认该服务的隐私政策。
- 扩展元数据来自 VS Code Marketplace 与 Open VSX 的公开接口。

## 已知限制

- 无法自动读取“当前打开的扩展详情页”，必须通过右键菜单、剪贴板或手动输入提供扩展 ID。
- Trae 的 AI 插件市场（设置 → 插件市场）没有公开数据接口，本扩展暂不覆盖。
- 翻译质量取决于所选模型。
- Trae 是否透传右键菜单参数需要在目标版本中实测；不可用时请使用剪贴板方式。

## 用 AI Agent 继续开发

这个项目刻意保持小而清晰，方便你用自己的 AI Agent（Trae、Cursor、Claude Code 等）接手并改成适合自己的版本。

- 项目结构、数据流、扩展点和常见改法都写在 [AGENTS.md](AGENTS.md) 中，可直接作为 AI Agent 的上下文。
- 常见自定义方向：换翻译服务或本地 Ollama、增加语言、调整中英对照渲染、接入其他扩展数据源。
- 修改后执行 `npm run compile` 编译，执行 `npm run package` 打包。

## 开发

```bash
npm install
npm run compile
npm run package
```

打包产物为项目根目录下的 `.vsix` 文件。

## 许可证

[MIT](LICENSE)
